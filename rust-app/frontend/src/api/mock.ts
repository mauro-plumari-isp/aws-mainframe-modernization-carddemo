import type {
  Account,
  AccountUpdateResponse,
  AccountViewResponse,
  AuthUser,
  BatchJob,
  BillPaymentSubmitResponse,
  BillPaymentViewResponse,
  Card,
  CardUpdateRequest,
  CardUpdateResponse,
  Customer,
  MenuResponse,
  MessageResponse,
  PageOf,
  ReportSubmitRequest,
  ReportSubmitResponse,
  SignonResponse,
  Transaction,
  TransactionCreateRequest,
  TransactionCreateResponse,
  UserCreateRequest,
  UserRecord,
  UserUpdateRequest,
} from '../types';

export class ApiError extends Error {
  status: number;
  field: string | null;

  constructor(status: number, message: string, field: string | null = null) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

export const USER_MENU: MenuResponse = {
  title: 'Main Menu',
  options: [
    { num: 1, name: 'Account View', program: 'COACTVWC', route: '/accounts/view' },
    { num: 2, name: 'Account Update', program: 'COACTUPC', route: '/accounts/update' },
    { num: 3, name: 'Credit Card List', program: 'COCRDLIC', route: '/cards' },
    { num: 4, name: 'Credit Card View', program: 'COCRDSLC', route: '/cards/view' },
    { num: 5, name: 'Credit Card Update', program: 'COCRDUPC', route: '/cards/update' },
    { num: 6, name: 'Transaction List', program: 'COTRN00C', route: '/transactions' },
    { num: 7, name: 'Transaction View', program: 'COTRN01C', route: '/transactions/view' },
    { num: 8, name: 'Transaction Add', program: 'COTRN02C', route: '/transactions/add' },
    { num: 9, name: 'Transaction Reports', program: 'CORPT00C', route: '/reports' },
    { num: 10, name: 'Bill Payment', program: 'COBIL00C', route: '/bill-payment' },
  ],
};

export const ADMIN_MENU: MenuResponse = {
  title: 'Admin Menu',
  options: [
    { num: 1, name: 'User List (Security)', program: 'COUSR00C', route: '/users' },
    { num: 2, name: 'User Add (Security)', program: 'COUSR01C', route: '/users/add' },
    { num: 3, name: 'User Update (Security)', program: 'COUSR02C', route: '/users/update' },
    { num: 4, name: 'User Delete (Security)', program: 'COUSR03C', route: '/users/delete' },
    { num: 5, name: 'Batch Jobs', program: 'COBAT00C', route: '/batch' },
  ],
};

interface MockUser extends UserRecord {
  password: string;
}

const initialUsers = (): MockUser[] => [
  { userId: 'ADMIN001', firstName: 'Admin', lastName: 'One', userType: 'A', password: 'PASSWORD' },
  { userId: 'ADMIN002', firstName: 'Admin', lastName: 'Two', userType: 'A', password: 'PASSWORD' },
  { userId: 'USER0001', firstName: 'Regular', lastName: 'User', userType: 'U', password: 'PASSWORD' },
  { userId: 'USER0002', firstName: 'Jane', lastName: 'Doe', userType: 'U', password: 'PASSWORD' },
];

const initialAccounts = (): Account[] =>
  Array.from({ length: 10 }, (_, idx) => {
    const id = idx + 1;
    return {
      acctId: id,
      activeStatus: 'Y',
      currBal: (id * 125.5).toFixed(2),
      creditLimit: '5000.00',
      cashCreditLimit: '1000.00',
      openDate: '2020-01-15',
      expirationDate: '2028-01-15',
      reissueDate: '2024-01-15',
      currCycCredit: '250.00',
      currCycDebit: '125.50',
      addrZip: '10121',
      groupId: 'A000000001',
    };
  });

const initialCustomers = (): Customer[] =>
  Array.from({ length: 10 }, (_, idx) => {
    const id = idx + 1;
    return {
      custId: id,
      firstName: `Customer${id}`,
      middleName: 'M',
      lastName: `Smith${id}`,
      addrLine1: `${id * 10} Main Street`,
      addrLine2: 'Apt 4B',
      addrLine3: 'New York',
      addrStateCd: 'NY',
      addrCountryCd: 'USA',
      addrZip: '10121',
      phoneNum1: '(212)555-0101',
      phoneNum2: '(212)555-0102',
      ssn: 123456780 + id,
      govtIssuedId: `DL${100000 + id}`,
      dob: '1985-06-15',
      eftAccountId: `EFT00000${id}`,
      priCardHolderInd: 'Y',
      ficoCreditScore: 740,
    };
  });

const initialCards = (): Card[] =>
  Array.from({ length: 12 }, (_, idx) => {
    const acctId = (idx % 10) + 1;
    return {
      cardNum: `400020003000${String(idx + 1).padStart(4, '0')}`,
      acctId,
      cvvCd: 100 + idx,
      embossedName: `CUSTOMER ${acctId} SMITH`,
      expirationDate: '2028-12-31',
      activeStatus: 'Y',
    };
  });

const initialTransactions = (): Transaction[] =>
  Array.from({ length: 14 }, (_, idx) => {
    const n = idx + 1;
    return {
      tranId: String(n).padStart(16, '0'),
      typeCd: '01',
      catCd: 1,
      source: 'POS TERM',
      desc: `MOCK PURCHASE #${n}`,
      amt: (n * 15.25).toFixed(2),
      merchantId: 123456789,
      merchantName: `MERCHANT ${n}`,
      merchantCity: 'NEW YORK',
      merchantZip: '10001',
      cardNum: `400020003000${String((idx % 10) + 1).padStart(4, '0')}`,
      origTs: '2024-01-15-10.00.00.000000',
      procTs: '2024-01-15-10.05.00.000000',
    };
  });

const MOCK_STORE_KEY = 'carddemo_mock_state_v1';

export class MockApiServer {
  users: MockUser[] = initialUsers();
  accounts: Account[] = initialAccounts();
  customers: Customer[] = initialCustomers();
  cards: Card[] = initialCards();
  transactions: Transaction[] = initialTransactions();
  jobs: BatchJob[] = [];
  private activeUser: AuthUser | null = null;

  constructor() {
    this.hydrate();
  }

  private hydrate() {
    if (typeof sessionStorage === 'undefined') return;
    const raw = sessionStorage.getItem(MOCK_STORE_KEY);
    if (!raw) return;
    try {
      const data = JSON.parse(raw) as Partial<MockApiServer>;
      if (data.users) this.users = data.users;
      if (data.accounts) this.accounts = data.accounts;
      if (data.customers) this.customers = data.customers;
      if (data.cards) this.cards = data.cards;
      if (data.transactions) this.transactions = data.transactions;
      if (data.jobs) this.jobs = data.jobs;
    } catch {
      // ignore corrupted storage
    }
  }

  private persist() {
    if (typeof sessionStorage === 'undefined') return;
    try {
      sessionStorage.setItem(
        MOCK_STORE_KEY,
        JSON.stringify({
          users: this.users,
          accounts: this.accounts,
          customers: this.customers,
          cards: this.cards,
          transactions: this.transactions,
          jobs: this.jobs,
        }),
      );
    } catch {
      // ignore storage quota errors
    }
  }

  reset() {
    this.users = initialUsers();
    this.accounts = initialAccounts();
    this.customers = initialCustomers();
    this.cards = initialCards();
    this.transactions = initialTransactions();
    this.jobs = [];
    this.activeUser = null;
    this.persist();
  }

  private paginate<T>(items: T[], page: number, pageSize: number): PageOf<T> {
    const safePage = Math.max(1, page);
    const start = (safePage - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize),
      page: safePage,
      pageSize,
      hasPrev: safePage > 1,
      hasNext: start + pageSize < items.length,
    };
  }

  async signon(userId: string, password: string): Promise<SignonResponse> {
    const uid = userId.trim().toUpperCase();
    const pw = password.trim().toUpperCase();
    if (!uid) throw new ApiError(400, 'Please enter User ID ...', 'USERID');
    if (!pw) throw new ApiError(400, 'Please enter Password ...', 'PASSWD');
    const found = this.users.find((u) => u.userId === uid);
    if (!found) throw new ApiError(401, 'User not found. Try again ...', 'USERID');
    if (found.password !== pw) throw new ApiError(401, 'Wrong Password. Try again ...', 'PASSWD');
    const user: AuthUser = {
      userId: found.userId,
      userType: found.userType === 'A' ? 'A' : 'U',
      firstName: found.firstName,
      lastName: found.lastName,
    };
    this.activeUser = user;
    return { ...user, token: `mock-jwt-${found.userId}` };
  }

  async signoff(): Promise<void> {
    this.activeUser = null;
  }

  async getMenu(userType?: 'A' | 'U'): Promise<MenuResponse> {
    const role = userType ?? this.activeUser?.userType ?? 'U';
    return role === 'A' ? ADMIN_MENU : USER_MENU;
  }

  async getAccount(acctIdRaw: string): Promise<AccountViewResponse> {
    if (!/^\d{1,11}$/.test(acctIdRaw) || Number(acctIdRaw) === 0) {
      throw new ApiError(400, 'Account Filter must  be a non-zero 11 digit number', 'ACCTSID');
    }
    const id = Number(acctIdRaw);
    const account = this.accounts.find((a) => a.acctId === id);
    if (!account) {
      throw new ApiError(404, 'Did not find this account in account card xref file', 'ACCTSID');
    }
    const customer = this.customers.find((c) => c.custId === id) ?? this.customers[0];
    const cards = this.cards.filter((c) => c.acctId === id);
    return { account: { ...account }, customer: { ...customer }, cards: cards.map((c) => ({ ...c })) };
  }

  async updateAccount(
    acctIdRaw: string,
    account: Account,
    customer: Customer,
    originalAccount: Account,
    originalCustomer: Customer,
  ): Promise<AccountUpdateResponse> {
    const id = Number(acctIdRaw);
    const aIdx = this.accounts.findIndex((a) => a.acctId === id);
    if (aIdx < 0) throw new ApiError(404, 'Did not find this account in account master file', 'ACCTSID');
    const cIdx = this.customers.findIndex((c) => c.custId === customer.custId);
    const prevA = this.accounts[aIdx];
    const prevC = cIdx >= 0 ? this.customers[cIdx] : customer;
    if (JSON.stringify(prevA) !== JSON.stringify(originalAccount) || JSON.stringify(prevC) !== JSON.stringify(originalCustomer)) {
      throw new ApiError(409, 'Record changed by some one else. Please review');
    }
    if (JSON.stringify(prevA) === JSON.stringify(account) && JSON.stringify(prevC) === JSON.stringify(customer)) {
      throw new ApiError(400, 'No change detected with respect to values fetched.');
    }
    this.accounts[aIdx] = { ...account };
    if (cIdx >= 0) this.customers[cIdx] = { ...customer };
    this.persist();
    return { account: { ...account }, customer: { ...customer }, message: 'Changes committed to database' };
  }

  async listCards(params: { acctId?: string; cardNum?: string; page?: number }): Promise<PageOf<Card>> {
    let list = [...this.cards].sort((a, b) => a.cardNum.localeCompare(b.cardNum));
    if (params.acctId) {
      const id = Number(params.acctId);
      list = list.filter((c) => c.acctId === id);
    }
    if (params.cardNum) {
      list = list.filter((c) => c.cardNum === params.cardNum);
    }
    return this.paginate(list, params.page ?? 1, 7);
  }

  async getCard(cardNum: string): Promise<Card> {
    const card = this.cards.find((c) => c.cardNum === cardNum);
    if (!card) throw new ApiError(404, 'Did not find cards for this search condition', 'CARDSID');
    return { ...card };
  }

  async updateCard(cardNum: string, body: CardUpdateRequest): Promise<CardUpdateResponse> {
    const idx = this.cards.findIndex((c) => c.cardNum === cardNum);
    if (idx < 0) throw new ApiError(404, 'Did not find cards for this search condition', 'CARDSID');
    if (JSON.stringify(this.cards[idx]) !== JSON.stringify(body.originalCard)) {
      throw new ApiError(409, 'Record changed by some one else. Please review');
    }
    if (!/^[A-Za-z ]+$/.test(body.embossedName.trim())) {
      throw new ApiError(400, 'Card name can only contain alphabets and spaces', 'CRDNAME');
    }
    const updated: Card = {
      ...this.cards[idx],
      acctId: body.acctId,
      embossedName: body.embossedName,
      activeStatus: body.activeStatus,
      expirationDate: body.expirationDate,
    };
    this.cards[idx] = updated;
    this.persist();
    return { card: { ...updated }, message: 'Changes committed to database' };
  }

  async listTransactions(params: { startTranId?: string; page?: number }): Promise<PageOf<Transaction>> {
    let list = [...this.transactions].sort((a, b) => a.tranId.localeCompare(b.tranId));
    if (params.startTranId) {
      list = list.filter((t) => t.tranId >= params.startTranId!);
    }
    return this.paginate(list, params.page ?? 1, 10);
  }

  async getTransaction(tranId: string): Promise<Transaction> {
    const found = this.transactions.find((t) => t.tranId === tranId);
    if (!found) throw new ApiError(404, 'Transaction ID NOT found...', 'TRNIDIN');
    return { ...found };
  }

  async createTransaction(body: TransactionCreateRequest): Promise<TransactionCreateResponse> {
    if (body.confirm.toUpperCase() !== 'Y') {
      throw new ApiError(400, 'Confirm to add this transaction...', 'CONFIRM');
    }
    let cardNum = body.cardNum ?? '';
    if (!cardNum && body.acctId) {
      const card = this.cards.find((c) => c.acctId === Number(body.acctId));
      if (!card) throw new ApiError(404, 'Account ID NOT found...', 'ACTIDIN');
      cardNum = card.cardNum;
    } else if (cardNum) {
      const card = this.cards.find((c) => c.cardNum === cardNum);
      if (!card) throw new ApiError(404, 'Card Number NOT found...', 'CARDNIN');
    }
    const maxId = this.transactions.reduce((m, t) => Math.max(m, Number(t.tranId)), 0);
    const tranId = String(maxId + 1).padStart(16, '0');
    const tx: Transaction = {
      tranId,
      typeCd: body.typeCd,
      catCd: Number(body.catCd),
      source: body.source,
      desc: body.desc,
      amt: Number(body.amt).toFixed(2),
      merchantId: Number(body.merchantId),
      merchantName: body.merchantName,
      merchantCity: body.merchantCity,
      merchantZip: body.merchantZip,
      cardNum,
      origTs: `${body.origDate}-00.00.00.000000`,
      procTs: `${body.procDate}-00.00.00.000000`,
    };
    this.transactions.push(tx);
    this.persist();
    return {
      transaction: tx,
      message: `Transaction added successfully.  Your Tran ID is ${tranId}.`,
    };
  }

  async getBillPayment(acctIdRaw: string): Promise<BillPaymentViewResponse> {
    const id = Number(acctIdRaw);
    const account = this.accounts.find((a) => a.acctId === id);
    if (!account) throw new ApiError(404, 'Account ID NOT found...', 'ACTIDIN');
    return { acctId: account.acctId, currBal: account.currBal };
  }

  async submitBillPayment(acctIdRaw: string, confirm: string): Promise<BillPaymentSubmitResponse> {
    if (confirm.toUpperCase() !== 'Y') {
      throw new ApiError(400, 'Confirm to make a bill payment...', 'CONFIRM');
    }
    const id = Number(acctIdRaw);
    const account = this.accounts.find((a) => a.acctId === id);
    if (!account) throw new ApiError(404, 'Account ID NOT found...', 'ACTIDIN');
    if (Number(account.currBal) <= 0) {
      throw new ApiError(400, 'You have nothing to pay...', 'ACTIDIN');
    }
    const card = this.cards.find((c) => c.acctId === id);
    const maxId = this.transactions.reduce((m, t) => Math.max(m, Number(t.tranId)), 0);
    const tranId = String(maxId + 1).padStart(16, '0');
    const amount = account.currBal;
    const tx: Transaction = {
      tranId,
      typeCd: '02',
      catCd: 2,
      source: 'POS TERM',
      desc: 'BILL PAYMENT - ONLINE',
      amt: amount,
      merchantId: 999999999,
      merchantName: 'BILL PAYMENT',
      merchantCity: 'N/A',
      merchantZip: 'N/A',
      cardNum: card?.cardNum ?? '0000000000000000',
      origTs: new Date().toISOString(),
      procTs: new Date().toISOString(),
    };
    this.transactions.push(tx);
    account.currBal = '0.00';
    this.persist();
    return {
      transaction: tx,
      account: { ...account },
      message: `Payment successful.  Your Transaction ID is ${tranId}.`,
    };
  }

  async listUsers(params: { startUserId?: string; page?: number }): Promise<PageOf<UserRecord>> {
    let list = [...this.users]
      .sort((a, b) => a.userId.localeCompare(b.userId))
      .map(({ userId, firstName, lastName, userType }) => ({ userId, firstName, lastName, userType }));
    if (params.startUserId) {
      const key = params.startUserId.toUpperCase();
      list = list.filter((u) => u.userId >= key);
    }
    return this.paginate(list, params.page ?? 1, 10);
  }

  async getUser(userId: string): Promise<UserRecord> {
    const found = this.users.find((u) => u.userId === userId.toUpperCase());
    if (!found) throw new ApiError(404, 'User ID NOT found...', 'USRIDIN');
    return {
      userId: found.userId,
      firstName: found.firstName,
      lastName: found.lastName,
      userType: found.userType,
    };
  }

  async createUser(body: UserCreateRequest): Promise<MessageResponse> {
    const uid = body.userId.trim().toUpperCase();
    if (this.users.some((u) => u.userId === uid)) {
      throw new ApiError(409, 'User ID already exist...', 'USERID');
    }
    this.users.push({
      userId: uid,
      firstName: body.firstName.trim(),
      lastName: body.lastName.trim(),
      password: body.password.trim().toUpperCase(),
      userType: body.userType.trim().toUpperCase(),
    });
    this.persist();
    return { message: `User ${uid} has been added ...` };
  }

  async updateUser(userId: string, body: UserUpdateRequest): Promise<MessageResponse> {
    const uid = userId.trim().toUpperCase();
    const idx = this.users.findIndex((u) => u.userId === uid);
    if (idx < 0) throw new ApiError(404, 'User ID NOT found...', 'USRIDIN');
    const prev = this.users[idx];
    const nextPw = body.password.trim() ? body.password.trim().toUpperCase() : prev.password;
    if (
      prev.firstName === body.firstName.trim() &&
      prev.lastName === body.lastName.trim() &&
      prev.userType === body.userType.trim().toUpperCase() &&
      prev.password === nextPw
    ) {
      throw new ApiError(400, 'Please modify to update ...');
    }
    this.users[idx] = {
      ...prev,
      firstName: body.firstName.trim(),
      lastName: body.lastName.trim(),
      userType: body.userType.trim().toUpperCase(),
      password: nextPw,
    };
    this.persist();
    return { message: `User ${uid} has been updated ...` };
  }

  async deleteUser(userId: string): Promise<MessageResponse> {
    const uid = userId.trim().toUpperCase();
    const idx = this.users.findIndex((u) => u.userId === uid);
    if (idx < 0) throw new ApiError(404, 'User ID NOT found...', 'USRIDIN');
    this.users.splice(idx, 1);
    this.persist();
    return { message: `User ${uid} has been deleted ...` };
  }

  async submitReport(body: ReportSubmitRequest): Promise<ReportSubmitResponse> {
    const job = await this.submitBatchJob('TRANREPT', {
      reportType: body.reportType,
      startDate: body.startDate ?? '',
      endDate: body.endDate ?? '',
    });
    const label =
      body.reportType === 'monthly' ? 'Monthly' : body.reportType === 'yearly' ? 'Yearly' : 'Custom';
    return { job, message: `${label} report submitted for printing ...` };
  }

  async submitBatchJob(jobName: string, params: Record<string, unknown>): Promise<BatchJob> {
    const now = new Date().toISOString();
    const job: BatchJob = {
      jobId: `mock-job-${this.jobs.length + 1}`,
      jobName,
      params,
      status: 'COMPLETED',
      returnCode: 0,
      submittedBy: this.activeUser?.userId ?? 'ADMIN001',
      submittedAt: now,
      startedAt: now,
      finishedAt: now,
      log: [`START OF EXECUTION OF ${jobName}`, `END OF EXECUTION OF ${jobName} RC=0`],
      artifacts: [
        {
          name: `${jobName}.txt`,
          contentType: 'text/plain',
          content: `Mock output for ${jobName}\n`,
        },
      ],
    };
    this.jobs.unshift(job);
    this.persist();
    return { ...job };
  }

  async listBatchJobs(page = 1): Promise<PageOf<BatchJob>> {
    return this.paginate(this.jobs, page, 10);
  }

  async getBatchJob(jobId: string): Promise<BatchJob> {
    const job = this.jobs.find((j) => j.jobId === jobId);
    if (!job) throw new ApiError(404, 'Batch job not found');
    return { ...job };
  }
}

export const mockApi = new MockApiServer();
