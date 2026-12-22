export interface ApiErrorBody {
  error: string;
  field?: string | null;
}

export interface PageOf<T> {
  items: T[];
  page: number;
  pageSize: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export interface AuthUser {
  userId: string;
  userType: 'A' | 'U';
  firstName: string;
  lastName: string;
}

export interface SignonResponse extends AuthUser {
  token: string;
}

export interface MenuOption {
  num: number;
  name: string;
  program: string;
  route: string;
}

export interface MenuResponse {
  title: string;
  options: MenuOption[];
}

export interface Account {
  acctId: number;
  activeStatus: string;
  currBal: string;
  creditLimit: string;
  cashCreditLimit: string;
  openDate: string;
  expirationDate: string;
  reissueDate: string;
  currCycCredit: string;
  currCycDebit: string;
  addrZip: string;
  groupId: string;
}

export interface Customer {
  custId: number;
  firstName: string;
  middleName: string;
  lastName: string;
  addrLine1: string;
  addrLine2: string;
  addrLine3: string;
  addrStateCd: string;
  addrCountryCd: string;
  addrZip: string;
  phoneNum1: string;
  phoneNum2: string;
  ssn: number;
  govtIssuedId: string;
  dob: string;
  eftAccountId: string;
  priCardHolderInd: string;
  ficoCreditScore: number;
}

export interface Card {
  cardNum: string;
  acctId: number;
  cvvCd: number;
  embossedName: string;
  expirationDate: string;
  activeStatus: string;
}

export interface AccountViewResponse {
  account: Account;
  customer: Customer;
  cards: Card[];
}

export interface AccountUpdateResponse {
  account: Account;
  customer: Customer;
  message: string;
}

export interface CardUpdateRequest {
  acctId: number;
  embossedName: string;
  activeStatus: string;
  expirationDate: string;
  /** The card as originally read: the server rejects the update (409) if it changed since. */
  originalCard: Card;
}

export interface CardUpdateResponse {
  card: Card;
  message: string;
}

export interface Transaction {
  tranId: string;
  typeCd: string;
  catCd: number;
  source: string;
  desc: string;
  amt: string;
  merchantId: number;
  merchantName: string;
  merchantCity: string;
  merchantZip: string;
  cardNum: string;
  origTs: string;
  procTs: string;
}

export interface TransactionCreateRequest {
  acctId: string | null;
  cardNum: string | null;
  typeCd: string;
  catCd: string;
  source: string;
  desc: string;
  amt: string;
  origDate: string;
  procDate: string;
  merchantId: string;
  merchantName: string;
  merchantCity: string;
  merchantZip: string;
  confirm: string;
}

export interface TransactionCreateResponse {
  transaction: Transaction;
  message: string;
}

export interface BillPaymentViewResponse {
  acctId: number;
  currBal: string;
}

export interface BillPaymentSubmitResponse {
  transaction: Transaction;
  account: Account;
  message: string;
}

export interface UserRecord {
  userId: string;
  firstName: string;
  lastName: string;
  userType: 'A' | 'U' | string;
}

export interface UserCreateRequest {
  userId: string;
  firstName: string;
  lastName: string;
  password: string;
  userType: string;
}

export interface UserUpdateRequest {
  firstName: string;
  lastName: string;
  password: string;
  userType: string;
}

export interface MessageResponse {
  message: string;
}

export type JobStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';

export interface JobArtifact {
  name: string;
  contentType: string;
  content: string;
}

export interface BatchJob {
  jobId: string;
  jobName: string;
  params: Record<string, unknown>;
  status: JobStatus;
  returnCode: number | null;
  submittedBy: string;
  submittedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  log: string[];
  artifacts: JobArtifact[];
}

export interface ReportSubmitRequest {
  reportType: 'monthly' | 'yearly' | 'custom';
  startDate?: string;
  endDate?: string;
  confirm: string;
}

export interface ReportSubmitResponse {
  job: BatchJob;
  message: string;
}

export interface TransactionTypeRef {
  typeCd: string;
  description: string;
}

export interface TransactionCategoryRef {
  typeCd: string;
  catCd: number;
  description: string;
}
