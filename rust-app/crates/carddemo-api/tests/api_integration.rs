//! API-level integration tests for `carddemo-api` against a real MongoDB instance.
//!
//! Uses `MONGODB_URI` when set (isolating data in a unique temporary database
//! that is dropped after the test), otherwise starts a MongoDB 7 container via
//! `testcontainers` using `mirror.gcr.io/library/mongo:7`.

use std::net::SocketAddr;
use std::str::FromStr;

use carddemo_api::{build_router, AppState};
use carddemo_core::auth::hash_password;
use carddemo_core::models::{
    Account, Card, CardXref, Customer, JobArtifact, TransactionCategory, TransactionType, User,
};
use carddemo_core::{Db, Money};
use mongodb::bson::doc;
use reqwest::{Client, StatusCode};
use rust_decimal::Decimal;
use serde_json::{json, Value};
use testcontainers::core::{ContainerPort, WaitFor};
use testcontainers::runners::AsyncRunner;
use testcontainers::{GenericImage, ImageExt};
use uuid::Uuid;

/// Transactions need a replica set: initiate a single-node one and wait for primary.
async fn init_replica_set(uri: &str) {
    let client = mongodb::Client::with_uri_str(uri)
        .await
        .expect("mongo client");
    let admin = client.database("admin");
    let _ = admin
        .run_command(mongodb::bson::doc! {
            "replSetInitiate": { "_id": "rs0", "members": [{ "_id": 0, "host": "localhost:27017" }] }
        })
        .await;
    for _ in 0..60 {
        if let Ok(hello) = admin.run_command(mongodb::bson::doc! { "hello": 1 }).await {
            if hello.get_bool("isWritablePrimary").unwrap_or(false) {
                return;
            }
        }
        tokio::time::sleep(std::time::Duration::from_millis(500)).await;
    }
    panic!("replica set did not elect a primary");
}

struct TestHarness {
    base_url: String,
    client: Client,
    db: Db,
    _container: Option<testcontainers::ContainerAsync<GenericImage>>,
}

impl TestHarness {
    async fn start() -> Self {
        let (uri, container) = if let Ok(uri) = std::env::var("MONGODB_URI") {
            (uri, None)
        } else {
            let image = GenericImage::new("mirror.gcr.io/library/mongo", "7")
                .with_exposed_port(ContainerPort::Tcp(27017))
                .with_wait_for(WaitFor::message_on_stdout("Waiting for connections"))
                .with_cmd(["--replSet", "rs0"]);
            let c = image
                .start()
                .await
                .expect("failed to start mongo testcontainer");
            let host = c.get_host().await.expect("container host");
            let port = c.get_host_port_ipv4(27017).await.expect("container port");
            let uri = format!("mongodb://{host}:{port}/?directConnection=true");
            init_replica_set(&uri).await;
            (uri, Some(c))
        };

        let db_name = format!("carddemo_api_test_{}", Uuid::new_v4().simple());
        let db = Db::connect(&uri, &db_name)
            .await
            .expect("connect to mongodb");
        db.ensure_indexes().await.expect("ensure indexes");

        seed_test_data(&db).await;

        let state = AppState::new(db.clone(), "test-jwt-secret".to_string());
        let app = build_router(state);

        let listener = tokio::net::TcpListener::bind(SocketAddr::from(([127, 0, 0, 1], 0)))
            .await
            .expect("bind ephemeral port");
        let addr = listener.local_addr().expect("local addr");
        tokio::spawn(async move {
            axum::serve(listener, app).await.expect("serve api");
        });

        Self {
            base_url: format!("http://{addr}"),
            client: Client::new(),
            db,
            _container: container,
        }
    }

    async fn cleanup(self) {
        let _ = self.db.db.drop().await;
    }

    async fn signon(&self, user_id: &str, password: &str) -> String {
        let res = self
            .client
            .post(format!("{}/api/auth/signon", self.base_url))
            .json(&json!({ "userId": user_id, "password": password }))
            .send()
            .await
            .expect("signon request");
        assert_eq!(res.status(), StatusCode::OK);
        let body: Value = res.json().await.expect("signon json");
        body["token"].as_str().expect("token").to_string()
    }
}

fn money(s: &str) -> Money {
    Money::new(Decimal::from_str(s).unwrap())
}

async fn seed_test_data(db: &Db) {
    let pwd_hash = hash_password("PASSWORD").expect("hash password");
    db.users()
        .insert_many([
            User {
                user_id: "ADMIN001".to_string(),
                first_name: "System".to_string(),
                last_name: "Admin".to_string(),
                password_hash: pwd_hash.clone(),
                user_type: "A".to_string(),
            },
            User {
                user_id: "USER0001".to_string(),
                first_name: "Regular".to_string(),
                last_name: "User".to_string(),
                password_hash: pwd_hash,
                user_type: "U".to_string(),
            },
        ])
        .await
        .expect("seed users");

    // Seed 10 accounts/customers/cards/xrefs so card pagination (7 per page) spans 2 pages.
    let mut accounts = Vec::new();
    let mut customers = Vec::new();
    let mut cards = Vec::new();
    let mut xrefs = Vec::new();

    for i in 1..=10_i64 {
        let acct_id = 10000000000 + i;
        let cust_id = 100000000 + i;
        let card_num = format!("400020003000{:04}", i);

        accounts.push(Account {
            acct_id,
            active_status: "Y".to_string(),
            curr_bal: money("250.50"),
            credit_limit: money("5000.00"),
            cash_credit_limit: money("1000.00"),
            open_date: "2020-01-15".to_string(),
            expiration_date: "2029-12-31".to_string(),
            reissue_date: "2025-01-15".to_string(),
            curr_cyc_credit: money("100.00"),
            curr_cyc_debit: money("50.00"),
            addr_zip: "10001".to_string(),
            group_id: "A000000001".to_string(),
        });

        customers.push(Customer {
            cust_id,
            first_name: "Alice".to_string(),
            middle_name: "M".to_string(),
            last_name: "Smith".to_string(),
            addr_line_1: "123 Main St".to_string(),
            addr_line_2: "".to_string(),
            addr_line_3: "New York".to_string(),
            addr_state_cd: "NY".to_string(),
            addr_country_cd: "USA".to_string(),
            addr_zip: "10001".to_string(),
            phone_num_1: "(212)555-1234".to_string(),
            phone_num_2: "(212)555-5678".to_string(),
            ssn: 123456789,
            govt_issued_id: "DL123456".to_string(),
            dob: "1985-06-15".to_string(),
            eft_account_id: "1234567890".to_string(),
            pri_card_holder_ind: "Y".to_string(),
            fico_credit_score: 750,
        });

        cards.push(Card {
            card_num: card_num.clone(),
            acct_id,
            cvv_cd: 123,
            embossed_name: "ALICE SMITH".to_string(),
            expiration_date: "2029-12-31".to_string(),
            active_status: "Y".to_string(),
        });

        xrefs.push(CardXref {
            card_num,
            cust_id,
            acct_id,
        });
    }

    db.accounts().insert_many(accounts).await.unwrap();
    db.customers().insert_many(customers).await.unwrap();
    db.cards().insert_many(cards).await.unwrap();
    db.card_xref().insert_many(xrefs).await.unwrap();

    db.transaction_types()
        .insert_many([
            TransactionType {
                type_cd: "01".to_string(),
                description: "Purchase".to_string(),
            },
            TransactionType {
                type_cd: "02".to_string(),
                description: "Payment".to_string(),
            },
        ])
        .await
        .unwrap();

    db.transaction_categories()
        .insert_many([
            TransactionCategory {
                type_cd: "01".to_string(),
                cat_cd: 1,
                description: "Regular Sales".to_string(),
            },
            TransactionCategory {
                type_cd: "02".to_string(),
                cat_cd: 2,
                description: "Bill Payment".to_string(),
            },
        ])
        .await
        .unwrap();
}

#[tokio::test]
async fn full_api_integration_flow() {
    let h = TestHarness::start().await;

    // 1. Health endpoint (unauthenticated)
    let health = h
        .client
        .get(format!("{}/api/health", h.base_url))
        .send()
        .await
        .unwrap();
    assert_eq!(health.status(), StatusCode::OK);

    // 2. Signon validation, bad password, success, signoff token revocation
    let bad_pwd = h
        .client
        .post(format!("{}/api/auth/signon", h.base_url))
        .json(&json!({ "userId": "USER0001", "password": "WRONG" }))
        .send()
        .await
        .unwrap();
    assert_eq!(bad_pwd.status(), StatusCode::UNAUTHORIZED);
    let body: Value = bad_pwd.json().await.unwrap();
    assert_eq!(body["error"], "Wrong Password. Try again ...");
    assert_eq!(body["field"], "PASSWD");

    let user_token = h.signon("user0001", "password").await;
    let admin_token = h.signon("ADMIN001", "PASSWORD").await;

    // 3. Admin-only 403 for regular user
    let res = h
        .client
        .get(format!("{}/api/users", h.base_url))
        .bearer_auth(&user_token)
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::FORBIDDEN);
    let res = h
        .client
        .post(format!("{}/api/batch/jobs", h.base_url))
        .bearer_auth(&user_token)
        .json(&json!({ "jobName": "POSTTRAN" }))
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::FORBIDDEN);

    // 4. Account view, update, no-change, and validation error
    let acct_id_str = "10000000001";
    let acct_res = h
        .client
        .get(format!("{}/api/accounts/{acct_id_str}", h.base_url))
        .bearer_auth(&user_token)
        .send()
        .await
        .unwrap();
    assert_eq!(acct_res.status(), StatusCode::OK);
    let mut acct_view: Value = acct_res.json().await.unwrap();
    let acct_orig = acct_view.clone();
    assert_eq!(acct_view["account"]["acctId"], 10000000001_i64);
    assert_eq!(acct_view["customer"]["firstName"], "Alice");

    // No-change update
    let no_change = h
        .client
        .put(format!("{}/api/accounts/{acct_id_str}", h.base_url))
        .bearer_auth(&user_token)
        .json(&json!({
            "account": acct_view["account"],
            "customer": acct_view["customer"],
            "originalAccount": acct_orig["account"],
            "originalCustomer": acct_orig["customer"],
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(no_change.status(), StatusCode::BAD_REQUEST);
    assert_eq!(
        no_change.json::<Value>().await.unwrap()["error"],
        "No change detected with respect to values fetched."
    );

    // Validation error (bad activeStatus -> ACSTTUS)
    let mut bad_acct = acct_view["account"].clone();
    bad_acct["activeStatus"] = json!("X");
    let val_err = h
        .client
        .put(format!("{}/api/accounts/{acct_id_str}", h.base_url))
        .bearer_auth(&user_token)
        .json(&json!({
            "account": bad_acct,
            "customer": acct_view["customer"],
            "originalAccount": acct_orig["account"],
            "originalCustomer": acct_orig["customer"],
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(val_err.status(), StatusCode::BAD_REQUEST);
    assert_eq!(val_err.json::<Value>().await.unwrap()["field"], "ACSTTUS");

    // Valid account update
    acct_view["account"]["creditLimit"] = json!("7500.00");
    let upd_ok = h
        .client
        .put(format!("{}/api/accounts/{acct_id_str}", h.base_url))
        .bearer_auth(&user_token)
        .json(&json!({
            "account": acct_view["account"],
            "customer": acct_view["customer"],
            "originalAccount": acct_orig["account"],
            "originalCustomer": acct_orig["customer"],
        }))
        .send()
        .await
        .unwrap();
    let status = upd_ok.status();
    let upd_body: Value = upd_ok.json().await.unwrap();
    assert_eq!(status, StatusCode::OK, "account update failed: {upd_body}");
    assert_eq!(upd_body["account"]["creditLimit"], "7500.00");

    // Stale snapshot -> 409, missing snapshot -> 400
    acct_view["account"]["creditLimit"] = json!("7600.00");
    let stale = h
        .client
        .put(format!("{}/api/accounts/{acct_id_str}", h.base_url))
        .bearer_auth(&user_token)
        .json(&json!({
            "account": acct_view["account"],
            "customer": acct_view["customer"],
            "originalAccount": acct_orig["account"],
            "originalCustomer": acct_orig["customer"],
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(stale.status(), StatusCode::CONFLICT);
    let missing = h
        .client
        .put(format!("{}/api/accounts/{acct_id_str}", h.base_url))
        .bearer_auth(&user_token)
        .json(&json!({
            "account": acct_view["account"],
            "customer": acct_view["customer"],
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(missing.status(), StatusCode::BAD_REQUEST);

    // 5. Card list paging (7 per page -> 7 on page 1, 3 on page 2) + update
    let page1: Value = h
        .client
        .get(format!("{}/api/cards?page=1", h.base_url))
        .bearer_auth(&user_token)
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(page1["items"].as_array().unwrap().len(), 7);
    assert_eq!(page1["hasNext"], true);
    assert_eq!(page1["hasPrev"], false);

    let page2: Value = h
        .client
        .get(format!("{}/api/cards?page=2", h.base_url))
        .bearer_auth(&user_token)
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(page2["items"].as_array().unwrap().len(), 3);
    assert_eq!(page2["hasNext"], false);
    assert_eq!(page2["hasPrev"], true);

    let card_num = "4000200030000001";
    let card_orig: Value = h
        .client
        .get(format!("{}/api/cards/{card_num}", h.base_url))
        .bearer_auth(&user_token)
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    let bad_card = h
        .client
        .put(format!("{}/api/cards/{card_num}", h.base_url))
        .bearer_auth(&user_token)
        .json(&json!({
            "acctId": 10000000001_i64,
            "embossedName": "BAD 123",
            "activeStatus": "Y",
            "expirationDate": "2030-12-31",
            "originalCard": card_orig
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(bad_card.status(), StatusCode::BAD_REQUEST);
    assert_eq!(bad_card.json::<Value>().await.unwrap()["field"], "CRDNAME");

    let good_card = h
        .client
        .put(format!("{}/api/cards/{card_num}", h.base_url))
        .bearer_auth(&user_token)
        .json(&json!({
            "acctId": 10000000001_i64,
            "embossedName": "ALICE M SMITH",
            "activeStatus": "Y",
            "expirationDate": "2030-12-31",
            "originalCard": card_orig
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(good_card.status(), StatusCode::OK);
    assert_eq!(
        good_card.json::<Value>().await.unwrap()["card"]["embossedName"],
        "ALICE M SMITH"
    );
    let stale_card = h
        .client
        .put(format!("{}/api/cards/{card_num}", h.base_url))
        .bearer_auth(&user_token)
        .json(&json!({
            "acctId": 10000000001_i64,
            "embossedName": "ALICE SMITH",
            "activeStatus": "Y",
            "expirationDate": "2030-12-31",
            "originalCard": card_orig
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(stale_card.status(), StatusCode::CONFLICT);

    // 6. Transaction add + view + list
    let add_tx = h
        .client
        .post(format!("{}/api/transactions", h.base_url))
        .bearer_auth(&user_token)
        .json(&json!({
            "cardNum": card_num,
            "typeCd": "01",
            "catCd": 1,
            "source": "ONLINE",
            "desc": "Test Purchase",
            "amt": "42.75",
            "origDate": "2026-01-10",
            "procDate": "2026-01-10",
            "merchantId": 12345,
            "merchantName": "ACME",
            "merchantCity": "New York",
            "merchantZip": "10001",
            "confirm": "Y"
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(add_tx.status(), StatusCode::CREATED);
    let tx_body: Value = add_tx.json().await.unwrap();
    let tran_id = tx_body["transaction"]["tranId"].as_str().unwrap();
    assert_eq!(tran_id, "0000000000000001");

    let get_tx = h
        .client
        .get(format!("{}/api/transactions/{tran_id}", h.base_url))
        .bearer_auth(&user_token)
        .send()
        .await
        .unwrap();
    assert_eq!(get_tx.status(), StatusCode::OK);
    assert_eq!(get_tx.json::<Value>().await.unwrap()["amt"], "42.75");

    // 7. Bill payment zeroes balance and creates payment transaction
    let bp = h
        .client
        .post(format!("{}/api/bill-payment", h.base_url))
        .bearer_auth(&user_token)
        .json(&json!({ "acctId": acct_id_str, "confirm": "Y" }))
        .send()
        .await
        .unwrap();
    assert_eq!(bp.status(), StatusCode::OK);
    let bp_body: Value = bp.json().await.unwrap();
    assert_eq!(bp_body["account"]["currBal"], "0.00");
    assert_eq!(bp_body["transaction"]["tranId"], "0000000000000002");
    assert_eq!(bp_body["transaction"]["amt"], "250.50");

    // Second bill payment has nothing left to pay
    let bp2 = h
        .client
        .post(format!("{}/api/bill-payment", h.base_url))
        .bearer_auth(&user_token)
        .json(&json!({ "acctId": acct_id_str, "confirm": "Y" }))
        .send()
        .await
        .unwrap();
    assert_eq!(bp2.status(), StatusCode::BAD_REQUEST);
    assert_eq!(
        bp2.json::<Value>().await.unwrap()["error"],
        "You have nothing to pay..."
    );

    // 8. User CRUD (admin only)
    let create_u = h
        .client
        .post(format!("{}/api/users", h.base_url))
        .bearer_auth(&admin_token)
        .json(&json!({
            "userId": "TESTUSR1",
            "firstName": "Test",
            "lastName": "User",
            "password": "SECRET1",
            "userType": "U"
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(create_u.status(), StatusCode::CREATED);
    let created_u: Value = create_u.json().await.unwrap();
    assert!(created_u["user"].get("passwordHash").is_none());

    let upd_u = h
        .client
        .put(format!("{}/api/users/TESTUSR1", h.base_url))
        .bearer_auth(&admin_token)
        .json(&json!({
            "firstName": "Updated",
            "lastName": "User",
            "password": "SECRET1",
            "userType": "U"
        }))
        .send()
        .await
        .unwrap();
    assert_eq!(upd_u.status(), StatusCode::OK);

    let del_u = h
        .client
        .delete(format!("{}/api/users/TESTUSR1", h.base_url))
        .bearer_auth(&admin_token)
        .send()
        .await
        .unwrap();
    assert_eq!(del_u.status(), StatusCode::OK);

    let get_deleted = h
        .client
        .get(format!("{}/api/users/TESTUSR1", h.base_url))
        .bearer_auth(&admin_token)
        .send()
        .await
        .unwrap();
    assert_eq!(get_deleted.status(), StatusCode::NOT_FOUND);

    // 9. Reports + Batch job submission & artifact download
    let rpt = h
        .client
        .post(format!("{}/api/reports", h.base_url))
        .bearer_auth(&user_token)
        .json(&json!({ "reportType": "monthly", "confirm": "Y" }))
        .send()
        .await
        .unwrap();
    assert_eq!(rpt.status(), StatusCode::ACCEPTED);
    let rpt_body: Value = rpt.json().await.unwrap();
    assert_eq!(rpt_body["job"]["jobName"], "TRANREPT");

    let bad_job = h
        .client
        .post(format!("{}/api/batch/jobs", h.base_url))
        .bearer_auth(&admin_token)
        .json(&json!({ "jobName": "UNKNOWN" }))
        .send()
        .await
        .unwrap();
    assert_eq!(bad_job.status(), StatusCode::BAD_REQUEST);

    let job_res = h
        .client
        .post(format!("{}/api/batch/jobs", h.base_url))
        .bearer_auth(&admin_token)
        .json(&json!({ "jobName": "POSTTRAN" }))
        .send()
        .await
        .unwrap();
    assert_eq!(job_res.status(), StatusCode::ACCEPTED);
    let job_id = job_res.json::<Value>().await.unwrap()["jobId"]
        .as_str()
        .unwrap()
        .to_string();

    // Attach a synthetic artifact to verify GET /api/batch/jobs/{jobId}/artifacts/{name}
    let artifact = JobArtifact {
        name: "report.txt".to_string(),
        content_type: "text/plain".to_string(),
        content: "START OF STATEMENT\nEND OF STATEMENT".to_string(),
    };
    h.db.batch_jobs()
        .update_one(
            doc! { "jobId": &job_id },
            doc! { "$push": { "artifacts": mongodb::bson::to_bson(&artifact).unwrap() } },
        )
        .await
        .unwrap();

    let art_res = h
        .client
        .get(format!(
            "{}/api/batch/jobs/{job_id}/artifacts/report.txt",
            h.base_url
        ))
        .bearer_auth(&admin_token)
        .send()
        .await
        .unwrap();
    assert_eq!(art_res.status(), StatusCode::OK);
    assert!(art_res.text().await.unwrap().contains("START OF STATEMENT"));

    // 10. Signoff revokes token
    let signoff = h
        .client
        .post(format!("{}/api/auth/signoff", h.base_url))
        .bearer_auth(&user_token)
        .send()
        .await
        .unwrap();
    assert_eq!(signoff.status(), StatusCode::NO_CONTENT);

    let after_signoff = h
        .client
        .get(format!("{}/api/auth/me", h.base_url))
        .bearer_auth(&user_token)
        .send()
        .await
        .unwrap();
    assert_eq!(after_signoff.status(), StatusCode::UNAUTHORIZED);

    h.cleanup().await;
}
