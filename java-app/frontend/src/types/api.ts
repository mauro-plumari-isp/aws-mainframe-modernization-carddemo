export interface ApiErrorPayload {
  message: string;
  field?: string | null;
}

export class ApiClientError extends Error {
  status: number;
  field: string | null;

  constructor(status: number, message: string, field: string | null = null) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.field = field;
  }
}

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export type UserType = 'A' | 'U';

export interface SignonRequest {
  userId: string;
  password: string;
}

export interface SignonResponse {
  token: string;
  userId: string;
  userType: UserType;
  firstName: string;
  lastName: string;
}

export interface MenuOption {
  num: number;
  name: string;
  program: string;
  path: string;
  adminOnly: boolean;
}

export interface MenuResponse {
  userType: UserType;
  title?: string;
  options: MenuOption[];
}

export interface AccountDto {
  acctId: string | number;
  activeStatus: string;
  currBal: number;
  creditLimit: number;
  cashCreditLimit: number;
  openDate: string;
  expirationDate: string;
  reissueDate: string;
  currCycCredit: number;
  currCycDebit: number;
  addrZip: string;
  groupId: string;
}

export interface CustomerDto {
  custId: string | number;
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
  ssn: string;
  govtIssuedId: string;
  dob: string;
  eftAccountId: string;
  priCardHolderInd: string;
  ficoCreditScore: number;
}

export interface AccountView {
  account: AccountDto;
  customer: CustomerDto;
  cards: string[];
  message?: string;
}

export interface AccountInputDto {
  activeStatus: string;
  currBal: string;
  creditLimit: string;
  cashCreditLimit: string;
  openDate: string;
  expirationDate: string;
  reissueDate: string;
  currCycCredit: string;
  currCycDebit: string;
  groupId: string;
}

export interface CustomerInputDto {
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
  ssn: string;
  govtIssuedId: string;
  dob: string;
  eftAccountId: string;
  priCardHolderInd: string;
  ficoCreditScore: string;
}

export interface AccountUpdatePayload {
  account: AccountInputDto;
  customer: CustomerInputDto;
}

export interface CardSummary {
  cardNum: string;
  acctId: string | number;
  activeStatus: string;
  embossedName: string;
  expirationDate: string;
}

export interface CardDetail extends CardSummary {
  cvvCd?: string | number;
  message?: string;
}

export interface CardUpdateRequest {
  acctId: string;
  embossedName: string;
  activeStatus: string;
  expiryMonth: string;
  expiryYear: string;
}

export interface TransactionDto {
  tranId: string;
  typeCd: string;
  catCd: string | number;
  source: string;
  description: string;
  amount: number;
  merchantId: string | number;
  merchantName: string;
  merchantCity: string;
  merchantZip: string;
  cardNum: string;
  origTs: string;
  procTs: string;
}

export interface TransactionCreateRequest {
  acctId?: string;
  cardNum?: string;
  typeCd: string;
  catCd: string;
  source: string;
  description: string;
  amount: string;
  origDate: string;
  procDate: string;
  merchantId: string;
  merchantName: string;
  merchantCity: string;
  merchantZip: string;
  confirm: string;
}

export interface TransactionCreateResponse {
  tranId: string;
  message: string;
}

export interface TransactionTypeDto {
  typeCd: string;
  description: string;
}

export interface TransactionCategoryDto {
  typeCd: string;
  catCd: string;
  description: string;
}

export interface BillPaymentInfo {
  acctId: string | number;
  currBal: number;
}

export interface BillPaymentRequest {
  acctId: string;
  confirm: string;
}

export interface BillPaymentResponse {
  tranId: string;
  acctId: string | number;
  amount: number;
  currBal: number;
  message: string;
}

export interface UserDto {
  userId: string;
  firstName: string;
  lastName: string;
  userType: UserType;
  message?: string;
}

export interface UserCreateRequest {
  userId: string;
  firstName: string;
  lastName: string;
  password: string;
  userType: UserType;
}

export interface UserUpdateRequest {
  firstName: string;
  lastName: string;
  password?: string;
  userType: UserType;
}

export type ReportType = 'MONTHLY' | 'YEARLY' | 'CUSTOM';

export interface ReportRequest {
  reportType: ReportType;
  startDate?: string;
  endDate?: string;
  confirm: string;
}

export interface JobStepExecution {
  stepName: string;
  status: string;
  readCount: number;
  writeCount: number;
  skipCount: number;
  filterCount: number;
  commitCount: number;
}

export interface JobExecution {
  executionId: string;
  jobName: string;
  status: string;
  exitCode: string;
  startTime: string;
  endTime: string;
  parameters: Record<string, string>;
  steps: JobStepExecution[];
  summary: Record<string, unknown>;
}

export interface BatchJobDefinition {
  jobName: string;
  description: string;
  cobolPrograms: string[];
  jcl: string;
}

export interface StatementRecord {
  acctId: string;
  cardNum: string;
  custId: string;
  executionId: string;
  generatedAt: string;
  text: string;
  html: string;
}

export interface RejectRecord {
  tranId: string;
  cardNum: string;
  amount: number;
  reason: string;
  reasonDesc: string;
  executionId: string;
}

export interface ReportDetail {
  executionId: string;
  startDate: string;
  endDate: string;
  text: string;
}
