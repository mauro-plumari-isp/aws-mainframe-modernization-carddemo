# CardDemo React Frontend

React 18 + Vite + TypeScript web application replicating the CICS/BMS screens and PF-key workflows of CardDemo against the Spring Boot REST API (`java-app/docs/API.md`).

## Quick Start

```bash
npm install

# Run against live Spring Boot API (proxied to http://localhost:8080)
npm run dev

# Run standalone without backend using the built-in mock API
npm run dev:mock
# or: VITE_MOCK=1 npm run dev

# Unit tests (Vitest)
npm test

# Production build
npm run build
```

Mock credentials (when `VITE_MOCK=1`):
- Regular User: `USER0001` / `PASSWORD`
- Admin User: `ADMIN001` / `PASSWORD`

## Docker

```bash
docker build -t carddemo-frontend .
docker run -p 3000:80 carddemo-frontend
```

`nginx.conf` serves the SPA build (`try_files $uri $uri/ /index.html`) and proxies `/api/` to `http://api:8080/api/`.

## BMS Screen Mapping

| BMS Map | Tran ID | Program | Route | Description |
|---|---|---|---|---|
| `COSGN00` | `CC00` | `COSGN00C` | `/signon` | Sign-on with ASCII banner |
| `COMEN01` | `CM00` | `COMEN01C` | `/menu` | User Main Menu |
| `COADM01` | `CA00` | `COADM01C` | `/admin` | Admin Menu |
| `COACTVW` | `CAVW` | `COACTVWC` | `/accounts/view`, `/accounts/view/:acctId` | Account & Customer View |
| `COACTUP` | `CAUP` | `COACTUPC` | `/accounts/update`, `/accounts/update/:acctId` | Account & Customer Update |
| `COCRDLI` | `CCLI` | `COCRDLIC` | `/cards` | Paginated Credit Card List (size 7) |
| `COCRDSL` | `CCDL` | `COCRDSLC` | `/cards/view`, `/cards/view/:cardNum` | Credit Card Detail View |
| `COCRDUP` | `CCUP` | `COCRDUPC` | `/cards/update`, `/cards/update/:cardNum` | Credit Card Update |
| `COTRN00` | `CT00` | `COTRN00C` | `/transactions` | Paginated Transaction List (size 10) |
| `COTRN01` | `CT01` | `COTRN01C` | `/transactions/view`, `/transactions/view/:tranId` | Transaction View |
| `COTRN02` | `CT02` | `COTRN02C` | `/transactions/add` | Add Transaction |
| `COBIL00` | `CB00` | `COBIL00C` | `/bill-payment` (`/billpayment`) | Bill Payment |
| `CORPT00` | `CR00` | `CORPT00C` | `/reports` | Transaction Reports (`TRANREPT`) |
| `COUSR00` | `CU00` | `COUSR00C` | `/admin/users` (`/users`) | Paginated User List (Admin) |
| `COUSR01` | `CU01` | `COUSR01C` | `/admin/users/add` (`/users/add`) | Add User (Admin) |
| `COUSR02` | `CU02` | `COUSR02C` | `/admin/users/update` (`/users/update`) | Update User (Admin) |
| `COUSR03` | `CU03` | `COUSR03C` | `/admin/users/delete` (`/users/delete`) | Delete User (Admin) |
| *(Admin)* | `CBAT` | `BATCHMGR` | `/admin/batch` (`/batch`) | Batch Jobs (`POSTTRAN`, `INTCALC`, `CREASTMT`, `TRANREPT`), executions, rejects, statements |

## Keyboard Navigation (PF Keys)

- `Enter`: Submit / Continue / Fetch / Process
- `F3`: Back / Exit (or Save & Exit on `COUSR02`)
- `F4`: Clear form
- `F5`: Save / Confirm / Copy Last Transaction / Browse Transactions / Refresh
- `F7`: Page Backward on paginated lists
- `F8`: Page Forward on paginated lists
- `F12`: Cancel / Exit

Every PF key also has a visible button in the screen footer bar.

## Stable `data-testid` Reference (for Playwright E2E)

### Global Shell & Messages
- `bms-header`, `header-tranid`, `header-program`, `header-date`, `header-time`, `header-user`, `header-signout`
- `screen-title`, `page-indicator`
- `message-error`, `message-info`
- `bms-footer`, `pf-enter`, `pf3`, `pf4`, `pf5`, `pf7`, `pf8`, `pf12`

### Sign-on (`COSGN00`)
- `signon-userid`, `signon-password`, `signon-submit`

### Menus (`COMEN01` / `COADM01`)
- `menu-option-<n>` (e.g. `menu-option-1` .. `menu-option-10`)
- `menu-option-input`

### Accounts (`COACTVW` / `COACTUP`)
- `account-acctId`, `account-fetch`, `account-goto-update`
- `account-activeStatus`, `account-openDate`, `account-expirationDate`, `account-reissueDate`, `account-creditLimit`, `account-cashCreditLimit`, `account-currBal`, `account-currCycCredit`, `account-currCycDebit`, `account-groupId`
- `account-custId`, `account-firstName`, `account-middleName`, `account-lastName`, `account-ssn`, `account-dob`, `account-ficoCreditScore`, `account-addrLine1`, `account-addrLine2`, `account-addrLine3`, `account-addrStateCd`, `account-addrZip`, `account-addrCountryCd`, `account-phoneNum1`, `account-phoneNum2`, `account-govtIssuedId`, `account-eftAccountId`, `account-priCardHolderInd`

### Credit Cards (`COCRDLI` / `COCRDSL` / `COCRDUP`)
- List: `cards-filter-acctId`, `cards-filter-cardNum`, `card-row-<i>`, `card-sel-<i>`, `card-view-<i>`, `card-update-<i>`
- View/Update: `card-acctId`, `card-cardNum`, `card-fetch`, `card-embossedName`, `card-activeStatus`, `card-expiryMonth`, `card-expiryYear`, `card-detail-acctId`, `card-detail-cardNum`, `card-detail-embossedName`, `card-detail-activeStatus`, `card-detail-expiry`, `card-detail-cvv`

### Transactions (`COTRN00` / `COTRN01` / `COTRN02`)
- List: `transactions-search-tranId`, `transaction-row-<i>`, `transaction-sel-<i>`, `transaction-view-<i>`
- View: `transaction-tranId`, `transaction-detail-tranId`, `transaction-detail-cardNum`, `transaction-detail-typeCd`, `transaction-detail-catCd`, `transaction-detail-source`, `transaction-detail-amount`, `transaction-detail-description`, `transaction-detail-origTs`, `transaction-detail-procTs`, `transaction-detail-merchantId`, `transaction-detail-merchantName`, `transaction-detail-merchantCity`, `transaction-detail-merchantZip`
- Add: `tran-acctId`, `tran-cardNum`, `tran-typeCd`, `tran-catCd`, `tran-source`, `tran-description`, `tran-amount`, `tran-origDate`, `tran-procDate`, `tran-merchantId`, `tran-merchantName`, `tran-merchantCity`, `tran-merchantZip`, `tran-confirm`

### Bill Payment (`COBIL00`)
- `bill-acctId`, `bill-currBal`, `bill-confirm`

### Reports (`CORPT00`)
- `report-type-monthly`, `report-type-yearly`, `report-type-custom`, `report-startMonth`, `report-startDay`, `report-startYear`, `report-endMonth`, `report-endDay`, `report-endYear`, `report-confirm`, `report-output`

### Admin Users (`COUSR00`–`COUSR03`)
- List: `users-search-userId`, `user-row-<i>`, `user-sel-<i>`, `user-update-<i>`, `user-delete-<i>`
- Add/Update/Delete: `user-userId`, `user-firstName`, `user-lastName`, `user-password`, `user-userType`, `user-detail-firstName`, `user-detail-lastName`, `user-detail-userType`

### Admin Batch Jobs (`BATCHMGR`)
- `batch-parmDate`, `batch-startDate`, `batch-endDate`
- `batch-job-<JOBNAME>`, `batch-run-<JOBNAME>`
- `batch-tab-executions`, `batch-tab-rejects`, `batch-tab-statements`
- `batch-exec-row-<i>`, `batch-reject-row-<i>`, `batch-stmt-row-<i>`, `batch-statement-text`, `batch-report-text`
