# BMS / Online Screen Mapping — Frontend (Workstream 4)

All 17 BMS maps in `app/bms/` are migrated to React + TypeScript screens under `rust-app/frontend/src/screens/`, wrapped in the shared 3270-inspired layout component `BmsScreen` (`rust-app/frontend/src/components/BmsScreen.tsx`). Client-side validations equivalent to the COBOL edits live in `rust-app/frontend/src/validation/validators.ts`.

| BMS Map | CICS Tran | COBOL Program | React Screen | Route | Function Keys |
|---|---|---|---|---|---|
| `COSGN00.bms` | `CC00` | `COSGN00C` | `SignonScreen` (`src/screens/SignonScreen.tsx`) | `/signon` | `ENTER`, `PF3` |
| `COMEN01.bms` | `CM00` | `COMEN01C` | `MenuScreen mode="user"` (`src/screens/MenuScreen.tsx`) | `/menu` | `ENTER`, `PF3` |
| `COADM01.bms` | `CA00` | `COADM01C` | `MenuScreen mode="admin"` (`src/screens/MenuScreen.tsx`) | `/admin` | `ENTER`, `PF3` |
| `COACTVW.bms` | `CAVW` | `COACTVWC` | `AccountViewScreen` (`src/screens/AccountViewScreen.tsx`) | `/accounts/view` | `ENTER`, `PF3` |
| `COACTUP.bms` | `CAUP` | `COACTUPC` | `AccountUpdateScreen` (`src/screens/AccountUpdateScreen.tsx`) | `/accounts/update` | `ENTER`, `PF3`, `PF5`, `PF12` |
| `COCRDLI.bms` | `CCLI` | `COCRDLIC` | `CardListScreen` (`src/screens/CardListScreen.tsx`) | `/cards` | `ENTER`, `PF3`, `PF7`, `PF8` |
| `COCRDSL.bms` | `CCDL` | `COCRDSLC` | `CardViewScreen` (`src/screens/CardViewScreen.tsx`) | `/cards/view` | `ENTER`, `PF3` |
| `COCRDUP.bms` | `CCUP` | `COCRDUPC` | `CardUpdateScreen` (`src/screens/CardUpdateScreen.tsx`) | `/cards/update` | `ENTER`, `PF3`, `PF5`, `PF12` |
| `COTRN00.bms` | `CT00` | `COTRN00C` | `TransactionListScreen` (`src/screens/TransactionListScreen.tsx`) | `/transactions` | `ENTER`, `PF3`, `PF7`, `PF8` |
| `COTRN01.bms` | `CT01` | `COTRN01C` | `TransactionViewScreen` (`src/screens/TransactionViewScreen.tsx`) | `/transactions/view` | `ENTER`, `PF3`, `PF4`, `PF5` |
| `COTRN02.bms` | `CT02` | `COTRN02C` | `TransactionAddScreen` (`src/screens/TransactionAddScreen.tsx`) | `/transactions/add` | `ENTER`, `PF3`, `PF4`, `PF5` |
| `COBIL00.bms` | `CB00` | `COBIL00C` | `BillPaymentScreen` (`src/screens/BillPaymentScreen.tsx`) | `/bill-payment` | `ENTER`, `PF3`, `PF4` |
| `CORPT00.bms` | `CR00` | `CORPT00C` | `ReportScreen` (`src/screens/ReportScreen.tsx`) | `/reports` | `ENTER`, `PF3` |
| `COUSR00.bms` | `CU00` | `COUSR00C` | `UserListScreen` (`src/screens/UserListScreen.tsx`) | `/users` | `ENTER`, `PF3`, `PF7`, `PF8` |
| `COUSR01.bms` | `CU01` | `COUSR01C` | `UserAddScreen` (`src/screens/UserAddScreen.tsx`) | `/users/add` | `ENTER`, `PF3`, `PF4`, `PF12` |
| `COUSR02.bms` | `CU02` | `COUSR02C` | `UserUpdateScreen` (`src/screens/UserUpdateScreen.tsx`) | `/users/update` | `ENTER`, `PF3`, `PF4`, `PF5`, `PF12` |
| `COUSR03.bms` | `CU03` | `COUSR03C` | `UserDeleteScreen` (`src/screens/UserDeleteScreen.tsx`) | `/users/delete` | `ENTER`, `PF3`, `PF4`, `PF5` |
| *(JCL / Control-M)* | `CBAT` | `COBAT00C` *(new)* | `BatchJobsScreen` (`src/screens/BatchJobsScreen.tsx`) | `/batch` | `ENTER`, `PF3`, `PF7`, `PF8` |

## Testability & Development Mock

* Every BMS field renders with `data-testid` matching its BMS `DFHMDF` field name (`TRNNAME`, `PGMNAME`, `CURDATE`, `CURTIME`, `ERRMSG`, `INFOMSG`, `USERID`, `PASSWD`, `OPTION`, `OPTN001`–`OPTN012`, `ACCTSID`, `CRDNUM1`, `TRNID01`, `SEL0001`, `CONFIRM`, etc.).
* Function-key buttons use `data-testid="ENTER"`, `PF3`, `PF4`, `PF5`, `PF7`, `PF8`, `PF12`, and are wired to the corresponding keyboard keys (`Enter`, `F3`, `F4`, `F5`, `F7`, `F8`, `F12`).
* An in-memory mock backend (`src/api/mock.ts`) is enabled with `npm run dev:mock` (`VITE_USE_MOCK=true`) for offline frontend development and unit testing.
