use carddemo_migrate::*;
use std::path::PathBuf;

fn data(file: &str) -> String {
    let p = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../../app/data/ASCII")
        .join(file);
    std::fs::read_to_string(p).unwrap()
}

#[test]
fn parses_every_sample_file() {
    let accts = parse_all(&data("acctdata.txt"), parse_account).unwrap();
    assert_eq!(accts.len(), 50);
    assert_eq!(accts[0].acct_id, 1);
    assert_eq!(accts[0].curr_bal.to_string(), "194.00");
    assert_eq!(accts[0].credit_limit.to_string(), "2020.00");
    assert_eq!(accts[0].open_date, "2014-11-20");
    // The sample data carries "A000000000" in ACCT-ADDR-ZIP and leaves
    // ACCT-GROUP-ID blank (CBACT04C then falls back to DEFAULT).
    assert_eq!(accts[0].addr_zip, "A000000000");
    assert_eq!(accts[0].group_id, "");

    let cards = parse_all(&data("carddata.txt"), parse_card).unwrap();
    assert_eq!(cards.len(), 50);
    assert_eq!(cards[0].card_num, "0500024453765740");
    assert_eq!(cards[0].embossed_name, "Aniya Von");

    let xref = parse_all(&data("cardxref.txt"), parse_xref).unwrap();
    assert_eq!(xref.len(), 50);
    assert_eq!(xref[0].acct_id, 50);

    let cust = parse_all(&data("custdata.txt"), parse_customer).unwrap();
    assert_eq!(cust.len(), 50);
    assert_eq!(cust[0].last_name, "Kessler");
    assert_eq!(cust[0].dob, "1961-06-08");
    assert_eq!(cust[0].fico_credit_score, 274);

    let tran = parse_all(&data("dailytran.txt"), parse_transaction).unwrap();
    assert_eq!(tran.len(), 300);
    assert_eq!(tran[0].amt.to_string(), "504.77");
    assert_eq!(tran[1].amt.to_string(), "-919.00");
    assert_eq!(tran[0].orig_ts, "2022-06-10 19:27:53.000000");

    let dg = parse_all(&data("discgrp.txt"), parse_disclosure_group).unwrap();
    assert_eq!(dg.len(), 51);
    assert_eq!(dg[0].int_rate.to_string(), "15.00");

    assert_eq!(
        parse_all(&data("tcatbal.txt"), parse_tran_cat_balance)
            .unwrap()
            .len(),
        50
    );
    assert_eq!(
        parse_all(&data("trantype.txt"), parse_transaction_type)
            .unwrap()
            .len(),
        7
    );
    assert_eq!(
        parse_all(&data("trancatg.txt"), parse_transaction_category)
            .unwrap()
            .len(),
        18
    );
}

#[test]
fn parses_users_from_jcl() {
    let p = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../app/jcl/DUSRSECJ.jcl");
    let users = users_from_jcl(&std::fs::read_to_string(p).unwrap()).unwrap();
    assert_eq!(users.len(), 10);
    assert_eq!(users[0].user_id, "ADMIN001");
    assert_eq!(users[0].user_type, "A");
    assert_eq!(users[5].user_id, "USER0001");
    assert_eq!(users[5].password, "PASSWORD");
    assert_eq!(users[5].user_type, "U");
}

#[test]
fn truncated_record_is_rejected() {
    let line = data("carddata.txt");
    let first = line.lines().next().unwrap().trim_end_matches('\r');
    assert!(carddemo_migrate::parse_card(first).is_ok());
    let err = carddemo_migrate::parse_card(&first[..60]).unwrap_err();
    assert!(err.to_string().contains("record too short"), "{err}");
}
