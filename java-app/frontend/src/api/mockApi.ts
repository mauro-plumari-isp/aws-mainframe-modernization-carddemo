import {
  AccountUpdatePayload,
  AccountView,
  ApiClientError,
  BatchJobDefinition,
  BillPaymentRequest,
  CardDetail,
  CardUpdateRequest,
  JobExecution,
  MenuOption,
  PageResponse,
  RejectRecord,
  ReportRequest,
  SignonRequest,
  StatementRecord,
  TransactionCategoryDto,
  TransactionCreateRequest,
  TransactionDto,
  TransactionTypeDto,
  UserCreateRequest,
  UserDto,
  UserType,
  UserUpdateRequest,
} from '../types/api';

interface MockUser extends UserDto {
  password: string;
}

const mockUsers: MockUser[] = [
  { userId: 'ADMIN001', firstName: 'MARGARET', lastName: 'GOLD', password: 'PASSWORD', userType: 'A' },
  { userId: 'ADMIN002', firstName: 'RUSSELL', lastName: 'RUSSELL', password: 'PASSWORD', userType: 'A' },
  { userId: 'ADMIN003', firstName: 'RAYMOND', lastName: 'WHITMORE', password: 'PASSWORD', userType: 'A' },
  { userId: 'USER0001', firstName: 'LAWRENCE', lastName: 'THOMAS', password: 'PASSWORD', userType: 'U' },
  { userId: 'USER0002', firstName: 'IMMANUEL', lastName: 'KESSLER', password: 'PASSWORD', userType: 'U' },
  { userId: 'USER0003', firstName: 'ENRICO', lastName: 'ROSENBAUM', password: 'PASSWORD', userType: 'U' },
];

const mockAccounts: Record<string, AccountView> = {
  '00000000001': {
    account: {
      acctId: '00000000001',
      activeStatus: 'Y',
      currBal: 194.0,
      creditLimit: 2020.0,
      cashCreditLimit: 1020.0,
      openDate: '2014-11-20',
      expirationDate: '2025-05-20',
      reissueDate: '2025-05-20',
      currCycCredit: 0.0,
      currCycDebit: 194.0,
      addrZip: 'A000000000',
      groupId: 'A000000000',
    },
    customer: {
      custId: '000000001',
      firstName: 'Immanuel',
      middleName: 'Madeline',
      lastName: 'Kessler',
      addrLine1: '618 Deshaun Route',
      addrLine2: 'Apt. 802',
      addrLine3: 'Altenwerthshire',
      addrStateCd: 'NC',
      addrCountryCd: 'USA',
      addrZip: '12546',
      phoneNum1: '(908)119-8310',
      phoneNum2: '(373)693-8684',
      ssn: '020973888',
      govtIssuedId: '00000000000049368437',
      dob: '1961-06-08',
      eftAccountId: '0053581756',
      priCardHolderInd: 'Y',
      ficoCreditScore: 724,
    },
    cards: ['4000000000000001', '4000000000000002'],
  },
  '00000000002': {
    account: {
      acctId: '00000000002',
      activeStatus: 'Y',
      currBal: 158.0,
      creditLimit: 6130.0,
      cashCreditLimit: 5448.0,
      openDate: '2013-06-19',
      expirationDate: '2024-08-11',
      reissueDate: '2024-08-11',
      currCycCredit: 50.0,
      currCycDebit: 208.0,
      addrZip: 'A000000000',
      groupId: 'A000000000',
    },
    customer: {
      custId: '000000002',
      firstName: 'Enrico',
      middleName: 'April',
      lastName: 'Rosenbaum',
      addrLine1: '4917 Myrna Flats',
      addrLine2: 'Apt. 453',
      addrLine3: 'West Bernita',
      addrStateCd: 'IN',
      addrCountryCd: 'USA',
      addrZip: '22770',
      phoneNum1: '(429)706-9510',
      phoneNum2: '(744)950-5272',
      ssn: '587518382',
      govtIssuedId: '00000000000506210371',
      dob: '1961-10-08',
      eftAccountId: '0069194009',
      priCardHolderInd: 'Y',
      ficoCreditScore: 698,
    },
    cards: ['0923877193247330'],
  },
  '00000000003': {
    account: {
      acctId: '00000000003',
      activeStatus: 'Y',
      currBal: 147.0,
      creditLimit: 4909.0,
      cashCreditLimit: 538.0,
      openDate: '2013-08-23',
      expirationDate: '2024-01-10',
      reissueDate: '2024-01-10',
      currCycCredit: 0.0,
      currCycDebit: 147.0,
      addrZip: 'A000000000',
      groupId: 'A000000000',
    },
    customer: {
      custId: '000000003',
      firstName: 'Larry',
      middleName: 'Cody',
      lastName: 'Homenick',
      addrLine1: '362 Esta Parks',
      addrLine2: 'Apt. 390',
      addrLine3: 'New Gladys',
      addrStateCd: 'GA',
      addrCountryCd: 'USA',
      addrZip: '19852',
      phoneNum1: '(950)396-9024',
      phoneNum2: '(685)168-8826',
      ssn: '317460867',
      govtIssuedId: '00000000000052419303',
      dob: '1987-11-30',
      eftAccountId: '0006465789',
      priCardHolderInd: 'Y',
      ficoCreditScore: 616,
    },
    cards: ['0500024453765740'],
  },
};

const mockCards: CardDetail[] = [
  { cardNum: '0500024453765740', acctId: '00000000003', cvvCd: '312', embossedName: 'LARRY HOMENICK', expirationDate: '2026-03-09', activeStatus: 'Y' },
  { cardNum: '0683586198171516', acctId: '00000000004', cvvCd: '451', embossedName: 'WARD JONES', expirationDate: '2025-07-13', activeStatus: 'Y' },
  { cardNum: '0923877193247330', acctId: '00000000002', cvvCd: '882', embossedName: 'ENRICO ROSENBAUM', expirationDate: '2025-08-11', activeStatus: 'Y' },
  { cardNum: '0927987108636232', acctId: '00000000005', cvvCd: '219', embossedName: 'CARTER VEUM', expirationDate: '2026-03-13', activeStatus: 'Y' },
  { cardNum: '0982496213629795', acctId: '00000000006', cvvCd: '604', embossedName: 'MACI ROBEL', expirationDate: '2025-07-07', activeStatus: 'N' },
  { cardNum: '4000000000000001', acctId: '00000000001', cvvCd: '123', embossedName: 'IMMANUEL KESSLER', expirationDate: '2027-05-20', activeStatus: 'Y' },
  { cardNum: '4000000000000002', acctId: '00000000001', cvvCd: '456', embossedName: 'IMMANUEL KESSLER', expirationDate: '2026-11-30', activeStatus: 'Y' },
  { cardNum: '4000000000000008', acctId: '00000000007', cvvCd: '789', embossedName: 'DELBERT PARISIAN', expirationDate: '2026-12-16', activeStatus: 'Y' },
  { cardNum: '4000000000000009', acctId: '00000000008', cvvCd: '901', embossedName: 'TREVA SCHOWALTER', expirationDate: '2027-03-09', activeStatus: 'Y' },
];

const mockTranTypes: TransactionTypeDto[] = [
  { typeCd: '01', description: 'Purchase' },
  { typeCd: '02', description: 'Payment' },
  { typeCd: '03', description: 'Credit' },
  { typeCd: '04', description: 'Authorization' },
  { typeCd: '05', description: 'Refund' },
];

const mockTranCategories: TransactionCategoryDto[] = [
  { typeCd: '01', catCd: '0001', description: 'Regular Sales Draft' },
  { typeCd: '01', catCd: '0002', description: 'Regular Cash Advance' },
  { typeCd: '01', catCd: '0003', description: 'Convenience Check Debit' },
  { typeCd: '01', catCd: '0004', description: 'ATM Cash Advance' },
  { typeCd: '01', catCd: '0005', description: 'Interest Amount' },
  { typeCd: '02', catCd: '0001', description: 'Bill Payment - Online' },
  { typeCd: '03', catCd: '0001', description: 'Merchant Credit' },
  { typeCd: '05', catCd: '0001', description: 'Merchant Refund' },
];

const mockTransactions: TransactionDto[] = Array.from({ length: 14 }, (_, idx) => {
  const num = idx + 1;
  const id = `0000000000000${String(num).padStart(3, '0')}`;
  const isPayment = num % 5 === 0;
  return {
    tranId: id,
    typeCd: isPayment ? '02' : '01',
    catCd: '0001',
    source: isPayment ? 'ONLINE' : 'POS TERM',
    description: isPayment ? 'BILL PAYMENT - ONLINE' : `CARD PURCHASE MERCHANT #${num}`,
    amount: isPayment ? -125.5 : Number((24.75 * num).toFixed(2)),
    merchantId: String(100000 + num * 17),
    merchantName: isPayment ? 'CARDDEMO ONLINE PAY' : `ACME RETAIL STORE ${num}`,
    merchantCity: num % 2 === 0 ? 'CHARLOTTE' : 'ATLANTA',
    merchantZip: num % 2 === 0 ? '28202' : '30301',
    cardNum: num % 2 === 0 ? '0923877193247330' : '4000000000000001',
    origTs: `2026-12-${String(Math.min(num + 5, 22)).padStart(2, '0')}T10:15:00.000000`,
    procTs: `2026-12-${String(Math.min(num + 5, 22)).padStart(2, '0')}T11:00:00.000000`,
  };
});

const mockBatchJobs: BatchJobDefinition[] = [
  {
    jobName: 'POSTTRAN',
    description: 'Post daily transactions to TRANSACT, update account balances and category balances',
    cobolPrograms: ['CBTRN01C', 'CBTRN02C'],
    jcl: 'POSTTRAN.jcl',
  },
  {
    jobName: 'INTCALC',
    description: 'Calculate monthly interest charges per disclosure group and post interest transactions',
    cobolPrograms: ['CBACT04C'],
    jcl: 'INTCALC.jcl',
  },
  {
    jobName: 'CREASTMT',
    description: 'Generate customer monthly credit card statements (plain text & HTML)',
    cobolPrograms: ['CBSTM03A', 'CBSTM03B'],
    jcl: 'CREASTMT.jcl',
  },
  {
    jobName: 'TRANREPT',
    description: 'Generate transaction summary report for a date range',
    cobolPrograms: ['CBTRN03C'],
    jcl: 'TRANREPT.jcl',
  },
];

const mockExecutions: JobExecution[] = [
  {
    executionId: 'exec-posttran-001',
    jobName: 'POSTTRAN',
    status: 'COMPLETED',
    exitCode: 'COMPLETED',
    startTime: '2026-12-22T08:00:01',
    endTime: '2026-12-22T08:00:04',
    parameters: {},
    steps: [
      { stepName: 'verifyDailyTran', status: 'COMPLETED', readCount: 25, writeCount: 23, skipCount: 2, filterCount: 0, commitCount: 3 },
      { stepName: 'postTransactions', status: 'COMPLETED', readCount: 23, writeCount: 23, skipCount: 0, filterCount: 0, commitCount: 3 },
    ],
    summary: { postedCount: 23, rejectedCount: 2 },
  },
  {
    executionId: 'exec-tranrept-001',
    jobName: 'TRANREPT',
    status: 'COMPLETED',
    exitCode: 'COMPLETED',
    startTime: '2026-12-22T09:15:00',
    endTime: '2026-12-22T09:15:02',
    parameters: { startDate: '2026-12-01', endDate: '2026-12-31' },
    steps: [
      { stepName: 'generateReport', status: 'COMPLETED', readCount: 14, writeCount: 1, skipCount: 0, filterCount: 0, commitCount: 1 },
    ],
    summary: {
      reportText: [
        'DALYREPT                     TRANSACTION DETAIL REPORT                     PAGE 1',
        'DATE RANGE: 2026-12-01 TO 2026-12-31',
        '--------------------------------------------------------------------------------',
        'TRAN ID          ACCOUNT     CARD NUMBER      TYPE CAT  AMOUNT',
        '0000000000000001 00000000001 4000000000000001 01   0001        24.75',
        '0000000000000002 00000000002 0923877193247330 01   0001        49.50',
        '0000000000000003 00000000001 4000000000000001 01   0001        74.25',
        '--------------------------------------------------------------------------------',
        'GRAND TOTAL:                                                  148.50',
      ].join('\n'),
    },
  },
];

const mockRejects: RejectRecord[] = [
  {
    tranId: '9000000000000001',
    cardNum: '9999999999999999',
    amount: 450.0,
    reason: '100',
    reasonDesc: 'INVALID CARD NUMBER FOUND',
    executionId: 'exec-posttran-001',
  },
  {
    tranId: '9000000000000002',
    cardNum: '4000000000000001',
    amount: 99999.99,
    reason: '102',
    reasonDesc: 'OVERLIMIT TRANSACTION',
    executionId: 'exec-posttran-001',
  },
];

const mockStatements: StatementRecord[] = [
  {
    acctId: '00000000001',
    cardNum: '4000000000000001',
    custId: '000000001',
    executionId: 'exec-creastmt-001',
    generatedAt: '2026-12-22T08:30:00',
    text: [
      '====================================================================',
      '                     CARDDEMO MONTHLY STATEMENT                     ',
      '====================================================================',
      'Customer : Immanuel Madeline Kessler',
      'Address  : 618 Deshaun Route, Apt. 802, Altenwerthshire, NC 12546',
      'Account  : 00000000001    Card: 4000000000000001',
      '--------------------------------------------------------------------',
      'Current Balance : $194.00    Credit Limit : $2,020.00',
      'FICO Score      : 724',
      '--------------------------------------------------------------------',
      'Transactions:',
      '  0000000000000001  POS TERM   ACME RETAIL STORE 1          $24.75',
      '  0000000000000003  POS TERM   ACME RETAIL STORE 3          $74.25',
      '====================================================================',
    ].join('\n'),
    html: '<div><h3>CardDemo Monthly Statement</h3><p><strong>Account:</strong> 00000000001 &mdash; Immanuel Madeline Kessler</p><p><strong>Current Balance:</strong> $194.00 / Limit: $2,020.00</p></div>',
  },
];

function paginate<T>(items: T[], page: number, size: number): PageResponse<T> {
  const safePage = Math.max(0, page);
  const safeSize = Math.max(1, size);
  const start = safePage * safeSize;
  const content = items.slice(start, start + safeSize);
  return {
    content,
    page: safePage,
    size: safeSize,
    hasPrev: safePage > 0,
    hasNext: start + safeSize < items.length,
  };
}

function getUserFromToken(token: string | null): MockUser {
  if (!token) {
    throw new ApiClientError(401, 'Authentication required');
  }
  const userId = token.replace(/^mock-jwt-/, '');
  const found = mockUsers.find((u) => u.userId === userId);
  if (!found) {
    throw new ApiClientError(401, 'Invalid session token');
  }
  return found;
}

const USER_MENU_OPTIONS: MenuOption[] = [
  { num: 1, name: 'Account View', program: 'COACTVWC', path: '/accounts/view', adminOnly: false },
  { num: 2, name: 'Account Update', program: 'COACTUPC', path: '/accounts/update', adminOnly: false },
  { num: 3, name: 'Credit Card List', program: 'COCRDLIC', path: '/cards', adminOnly: false },
  { num: 4, name: 'Credit Card View', program: 'COCRDSLC', path: '/cards/view', adminOnly: false },
  { num: 5, name: 'Credit Card Update', program: 'COCRDUPC', path: '/cards/update', adminOnly: false },
  { num: 6, name: 'Transaction List', program: 'COTRN00C', path: '/transactions', adminOnly: false },
  { num: 7, name: 'Transaction View', program: 'COTRN01C', path: '/transactions/view', adminOnly: false },
  { num: 8, name: 'Transaction Add', program: 'COTRN02C', path: '/transactions/add', adminOnly: false },
  { num: 9, name: 'Transaction Reports', program: 'CORPT00C', path: '/reports', adminOnly: false },
  { num: 10, name: 'Bill Payment', program: 'COBIL00C', path: '/bill-payment', adminOnly: false },
];

const ADMIN_MENU_OPTIONS: MenuOption[] = [
  { num: 1, name: 'User List (Security)', program: 'COUSR00C', path: '/admin/users', adminOnly: true },
  { num: 2, name: 'User Add (Security)', program: 'COUSR01C', path: '/admin/users/add', adminOnly: true },
  { num: 3, name: 'User Update (Security)', program: 'COUSR02C', path: '/admin/users/update', adminOnly: true },
  { num: 4, name: 'User Delete (Security)', program: 'COUSR03C', path: '/admin/users/delete', adminOnly: true },
  { num: 5, name: 'Batch Jobs & Reports', program: 'BATCHMGR', path: '/admin/batch', adminOnly: true },
];

export async function mockRequest<T>(
  method: string,
  rawPath: string,
  body: unknown,
  token: string | null,
): Promise<T> {
  const [path, queryString] = rawPath.split('?');
  const params = new URLSearchParams(queryString ?? '');

  // Auth signon
  if (method === 'POST' && path === '/auth/signon') {
    const req = body as SignonRequest;
    const uid = (req.userId ?? '').trim().toUpperCase();
    const pwd = (req.password ?? '').trim().toUpperCase();
    if (!uid) throw new ApiClientError(400, 'Please enter User ID ...', 'userId');
    if (!pwd) throw new ApiClientError(400, 'Please enter Password ...', 'password');
    const user = mockUsers.find((u) => u.userId.toUpperCase() === uid);
    if (!user) throw new ApiClientError(401, 'User not found. Try again ...', 'userId');
    if (user.password.toUpperCase() !== pwd) {
      throw new ApiClientError(401, 'Wrong Password. Try again ...', 'password');
    }
    return {
      token: `mock-jwt-${user.userId}`,
      userId: user.userId,
      userType: user.userType,
      firstName: user.firstName,
      lastName: user.lastName,
    } as T;
  }

  const currentUser = getUserFromToken(token);

  // Menu
  if (method === 'GET' && path === '/menu') {
    return {
      userType: currentUser.userType,
      options: currentUser.userType === 'A' ? ADMIN_MENU_OPTIONS : USER_MENU_OPTIONS,
    } as T;
  }

  // Accounts
  const acctMatch = path.match(/^\/accounts\/([^/]+)$/);
  if (acctMatch) {
    const rawAcct = decodeURIComponent(acctMatch[1]).trim();
    const acctId = /^\d+$/.test(rawAcct) ? rawAcct.padStart(11, '0') : rawAcct;
    if (method === 'GET') {
      const found = mockAccounts[acctId];
      if (!found) throw new ApiClientError(404, 'Did not find this account in account master file', 'acctId');
      return structuredClone(found) as T;
    }
    if (method === 'PUT') {
      const existing = mockAccounts[acctId];
      if (!existing) throw new ApiClientError(404, 'Did not find this account in account master file', 'acctId');
      const payload = body as AccountUpdatePayload;
      mockAccounts[acctId] = {
        account: {
          ...existing.account,
          activeStatus: payload.account.activeStatus,
          currBal: Number(payload.account.currBal),
          creditLimit: Number(payload.account.creditLimit),
          cashCreditLimit: Number(payload.account.cashCreditLimit),
          openDate: payload.account.openDate,
          expirationDate: payload.account.expirationDate,
          reissueDate: payload.account.reissueDate,
          currCycCredit: Number(payload.account.currCycCredit),
          currCycDebit: Number(payload.account.currCycDebit),
          groupId: payload.account.groupId,
        },
        customer: {
          ...existing.customer,
          firstName: payload.customer.firstName,
          middleName: payload.customer.middleName,
          lastName: payload.customer.lastName,
          addrLine1: payload.customer.addrLine1,
          addrLine2: payload.customer.addrLine2,
          addrLine3: payload.customer.addrLine3,
          addrStateCd: payload.customer.addrStateCd,
          addrCountryCd: payload.customer.addrCountryCd,
          addrZip: payload.customer.addrZip,
          phoneNum1: payload.customer.phoneNum1,
          phoneNum2: payload.customer.phoneNum2,
          ssn: payload.customer.ssn,
          govtIssuedId: payload.customer.govtIssuedId,
          dob: payload.customer.dob,
          eftAccountId: payload.customer.eftAccountId,
          priCardHolderInd: payload.customer.priCardHolderInd,
          ficoCreditScore: Number(payload.customer.ficoCreditScore),
        },
        cards: existing.cards,
      };
      return {
        ...structuredClone(mockAccounts[acctId]),
        message: 'Changes committed to database',
      } as T;
    }
  }

  // Cards
  if (method === 'GET' && path === '/cards') {
    const acctId = params.get('acctId')?.trim() || '';
    const cardNum = params.get('cardNum')?.trim() || '';
    const page = Number(params.get('page') ?? 0);
    const size = Number(params.get('size') ?? 7);
    let filtered = [...mockCards].sort((a, b) => a.cardNum.localeCompare(b.cardNum));
    if (acctId) filtered = filtered.filter((c) => c.acctId === acctId);
    if (cardNum) filtered = filtered.filter((c) => c.cardNum >= cardNum);
    return paginate(filtered, page, size) as T;
  }

  const cardMatch = path.match(/^\/cards\/([^/]+)$/);
  if (cardMatch) {
    const cardNum = decodeURIComponent(cardMatch[1]);
    const idx = mockCards.findIndex((c) => c.cardNum === cardNum);
    if (idx < 0) throw new ApiClientError(404, 'Did not find cards for this search condition', 'cardNum');
    if (method === 'GET') {
      return structuredClone(mockCards[idx]) as T;
    }
    if (method === 'PUT') {
      const req = body as CardUpdateRequest;
      const month = String(req.expiryMonth).padStart(2, '0');
      const day = mockCards[idx].expirationDate.slice(8, 10) || '01';
      mockCards[idx] = {
        ...mockCards[idx],
        embossedName: req.embossedName.toUpperCase(),
        activeStatus: req.activeStatus.toUpperCase(),
        expirationDate: `${req.expiryYear}-${month}-${day}`,
      };
      return {
        ...structuredClone(mockCards[idx]),
        message: 'Changes committed to database',
      } as T;
    }
  }

  // Transactions
  if (method === 'GET' && path === '/transactions/types') {
    return structuredClone(mockTranTypes) as T;
  }
  if (method === 'GET' && path === '/transactions/categories') {
    return structuredClone(mockTranCategories) as T;
  }
  if (method === 'GET' && path === '/transactions') {
    const startTranId = params.get('startTranId')?.trim() || '';
    const page = Number(params.get('page') ?? 0);
    const size = Number(params.get('size') ?? 10);
    let list = [...mockTransactions].sort((a, b) => a.tranId.localeCompare(b.tranId));
    if (startTranId) list = list.filter((t) => t.tranId >= startTranId);
    return paginate(list, page, size) as T;
  }
  if (method === 'POST' && path === '/transactions') {
    const req = body as TransactionCreateRequest;
    if (req.confirm?.toUpperCase() !== 'Y') {
      throw new ApiClientError(400, 'Confirm to add this transaction...', 'confirm');
    }
    const nextNum = mockTransactions.length + 1;
    const tranId = `0000000000000${String(nextNum).padStart(3, '0')}`;
    let cardNum = '';
    if (req.acctId?.trim()) {
      const rawAcct = req.acctId.trim();
      const paddedAcct = /^\d+$/.test(rawAcct) ? rawAcct.padStart(11, '0') : rawAcct;
      const acctRec = mockAccounts[paddedAcct];
      if (!acctRec || acctRec.cards.length === 0) {
        throw new ApiClientError(404, 'Account ID NOT found...', 'acctId');
      }
      cardNum = acctRec.cards[0];
    } else if (req.cardNum?.trim()) {
      const rawCard = req.cardNum.trim();
      const paddedCard = /^\d+$/.test(rawCard) ? rawCard.padStart(16, '0') : rawCard;
      if (!mockCards.some((c) => c.cardNum === paddedCard)) {
        throw new ApiClientError(404, 'Card Number NOT found...', 'cardNum');
      }
      cardNum = paddedCard;
    } else {
      throw new ApiClientError(400, 'Account or Card Number must be entered...', 'acctId');
    }
    mockTransactions.push({
      tranId,
      typeCd: req.typeCd,
      catCd: req.catCd,
      source: req.source,
      description: req.description,
      amount: Number(req.amount),
      merchantId: req.merchantId,
      merchantName: req.merchantName,
      merchantCity: req.merchantCity,
      merchantZip: req.merchantZip,
      cardNum,
      origTs: `${req.origDate}T12:00:00.000000`,
      procTs: `${req.procDate}T12:00:00.000000`,
    });
    return {
      tranId,
      message: `Transaction added successfully.  Your Tran ID is ${tranId}.`,
    } as T;
  }
  const tranMatch = path.match(/^\/transactions\/([^/]+)$/);
  if (tranMatch && method === 'GET') {
    const tranId = decodeURIComponent(tranMatch[1]);
    const found = mockTransactions.find((t) => t.tranId === tranId);
    if (!found) throw new ApiClientError(404, 'Transaction ID NOT found...', 'tranId');
    return structuredClone(found) as T;
  }

  // Bill payment
  const billMatch = path.match(/^\/billpayment\/([^/]+)$/);
  if (billMatch && method === 'GET') {
    const acctId = decodeURIComponent(billMatch[1]);
    const found = mockAccounts[acctId];
    if (!found) throw new ApiClientError(404, 'Account ID NOT found...', 'acctId');
    return { acctId, currBal: found.account.currBal } as T;
  }
  if (method === 'POST' && path === '/billpayment') {
    const req = body as BillPaymentRequest;
    const found = mockAccounts[req.acctId];
    if (!found) throw new ApiClientError(404, 'Account ID NOT found...', 'acctId');
    if (found.account.currBal <= 0) {
      throw new ApiClientError(400, 'You have nothing to pay...', 'acctId');
    }
    if (req.confirm?.toUpperCase() !== 'Y') {
      throw new ApiClientError(400, 'Confirm to make a bill payment...', 'confirm');
    }
    const paid = found.account.currBal;
    found.account.currBal = 0;
    const tranId = `9900000000000${String(mockTransactions.length + 1).padStart(3, '0')}`;
    mockTransactions.push({
      tranId,
      typeCd: '02',
      catCd: '0001',
      source: 'ONLINE',
      description: 'BILL PAYMENT - ONLINE',
      amount: -paid,
      merchantId: '999999999',
      merchantName: 'BILL PAYMENT',
      merchantCity: 'N/A',
      merchantZip: 'N/A',
      cardNum: found.cards[0] ?? '4000000000000001',
      origTs: new Date().toISOString().slice(0, 19),
      procTs: new Date().toISOString().slice(0, 19),
    });
    return {
      tranId,
      acctId: req.acctId,
      amount: paid,
      currBal: 0,
      message: `Payment successful.  Your Transaction ID is ${tranId}.`,
    } as T;
  }

  // Users (admin only)
  if (path.startsWith('/users')) {
    if (currentUser.userType !== 'A') {
      throw new ApiClientError(403, 'No access - Admin Only option...');
    }
    if (method === 'GET' && path === '/users') {
      const startUserId = params.get('startUserId')?.trim().toUpperCase() || '';
      const page = Number(params.get('page') ?? 0);
      const size = Number(params.get('size') ?? 10);
      let list = [...mockUsers]
        .sort((a, b) => a.userId.localeCompare(b.userId))
        .map(({ password: _p, ...u }) => u);
      if (startUserId) list = list.filter((u) => u.userId >= startUserId);
      return paginate(list, page, size) as T;
    }
    if (method === 'POST' && path === '/users') {
      const req = body as UserCreateRequest;
      const uid = req.userId.trim().toUpperCase();
      if (mockUsers.some((u) => u.userId === uid)) {
        throw new ApiClientError(400, 'User ID already exist...', 'userId');
      }
      const created: MockUser = {
        userId: uid,
        firstName: req.firstName.trim(),
        lastName: req.lastName.trim(),
        password: req.password.trim(),
        userType: req.userType.toUpperCase() as UserType,
      };
      mockUsers.push(created);
      const { password: _p, ...dto } = created;
      return { ...dto, message: `User ${uid} has been added ...` } as T;
    }
    const userMatch = path.match(/^\/users\/([^/]+)$/);
    if (userMatch) {
      const uid = decodeURIComponent(userMatch[1]).toUpperCase();
      const idx = mockUsers.findIndex((u) => u.userId === uid);
      if (idx < 0) throw new ApiClientError(404, 'User ID NOT found...', 'userId');
      if (method === 'GET') {
        const { password: _p, ...dto } = mockUsers[idx];
        return dto as T;
      }
      if (method === 'PUT') {
        const req = body as UserUpdateRequest;
        mockUsers[idx] = {
          ...mockUsers[idx],
          firstName: req.firstName.trim(),
          lastName: req.lastName.trim(),
          password: req.password?.trim() ? req.password.trim() : mockUsers[idx].password,
          userType: req.userType.toUpperCase() as UserType,
        };
        const { password: _p, ...dto } = mockUsers[idx];
        return { ...dto, message: `User ${uid} has been updated ...` } as T;
      }
      if (method === 'DELETE') {
        mockUsers.splice(idx, 1);
        return { message: `User ${uid} has been deleted ...` } as T;
      }
    }
  }

  // Reports
  if (method === 'GET' && path === '/reports') {
    return structuredClone(mockExecutions.filter((e) => e.jobName === 'TRANREPT')) as T;
  }
  if (method === 'POST' && path === '/reports') {
    const req = body as ReportRequest;
    const now = new Date();
    const executionId = `exec-tranrept-${Date.now()}`;
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const lastDayOfMonth = new Date(year, month, 0).getDate();
    const defaultStart =
      req.reportType === 'YEARLY'
        ? `${year}-01-01`
        : `${year}-${String(month).padStart(2, '0')}-01`;
    const defaultEnd =
      req.reportType === 'YEARLY'
        ? `${year}-12-31`
        : `${year}-${String(month).padStart(2, '0')}-${String(lastDayOfMonth).padStart(2, '0')}`;
    const startDate = req.startDate?.trim() || defaultStart;
    const endDate = req.endDate?.trim() || defaultEnd;
    const matching = mockTransactions.filter((t) => {
      const d = t.origTs.slice(0, 10);
      return d >= startDate && d <= endDate;
    });
    const total = matching.reduce((acc, t) => acc + t.amount, 0);
    const reportText = [
      `DALYREPT                     TRANSACTION DETAIL REPORT (${req.reportType})`,
      `DATE RANGE: ${startDate} TO ${endDate}`,
      '--------------------------------------------------------------------------------',
      ...(matching.length > 0
        ? matching.map(
            (t) => `${t.tranId}  ${t.cardNum}  ${t.typeCd}  ${t.catCd}  ${t.amount.toFixed(2).padStart(12)}`,
          )
        : ['(NO TRANSACTIONS IN SELECTED DATE RANGE)']),
      '--------------------------------------------------------------------------------',
      `TOTAL TRANSACTIONS: ${matching.length}   NET AMOUNT: ${total.toFixed(2)}`,
    ].join('\n');
    const exec: JobExecution = {
      executionId,
      jobName: 'TRANREPT',
      status: 'COMPLETED',
      exitCode: 'COMPLETED',
      startTime: now.toISOString().slice(0, 19),
      endTime: now.toISOString().slice(0, 19),
      parameters: { reportType: req.reportType, startDate, endDate },
      steps: [
        {
          stepName: 'generateReport',
          status: 'COMPLETED',
          readCount: matching.length,
          writeCount: 1,
          skipCount: 0,
          filterCount: 0,
          commitCount: 1,
        },
      ],
      summary: { reportText },
    };
    mockExecutions.unshift(exec);
    return structuredClone(exec) as T;
  }

  // Batch (admin only)
  if (path.startsWith('/batch')) {
    if (currentUser.userType !== 'A') {
      throw new ApiClientError(403, 'No access - Admin Only option...');
    }
    if (method === 'GET' && path === '/batch/jobs') {
      return structuredClone(mockBatchJobs) as T;
    }
    if (method === 'GET' && path === '/batch/jobs/executions') {
      const jobName = params.get('jobName')?.trim();
      const list = jobName
        ? mockExecutions.filter((e) => e.jobName === jobName)
        : mockExecutions;
      return structuredClone(list) as T;
    }
    const execMatch = path.match(/^\/batch\/jobs\/executions\/([^/]+)$/);
    if (execMatch && method === 'GET') {
      const id = decodeURIComponent(execMatch[1]);
      const found = mockExecutions.find((e) => e.executionId === id);
      if (!found) throw new ApiClientError(404, 'Execution not found');
      return structuredClone(found) as T;
    }
    const runMatch = path.match(/^\/batch\/jobs\/([^/]+)$/);
    if (runMatch && method === 'POST') {
      const jobName = decodeURIComponent(runMatch[1]).toUpperCase();
      const req = (body ?? {}) as { parameters?: Record<string, string> };
      const now = new Date().toISOString().slice(0, 19);
      const executionId = `exec-${jobName.toLowerCase()}-${Date.now()}`;
      const exec: JobExecution = {
        executionId,
        jobName,
        status: 'COMPLETED',
        exitCode: 'COMPLETED',
        startTime: now,
        endTime: now,
        parameters: req.parameters ?? {},
        steps: [
          {
            stepName: `${jobName.toLowerCase()}Step`,
            status: 'COMPLETED',
            readCount: 15,
            writeCount: 15,
            skipCount: 0,
            filterCount: 0,
            commitCount: 2,
          },
        ],
        summary: { message: `${jobName} completed successfully` },
      };
      mockExecutions.unshift(exec);
      return structuredClone(exec) as T;
    }
    if (method === 'GET' && path === '/batch/statements') {
      const acctId = params.get('acctId')?.trim();
      const executionId = params.get('executionId')?.trim();
      let list = [...mockStatements];
      if (acctId) list = list.filter((s) => s.acctId === acctId);
      if (executionId) list = list.filter((s) => s.executionId === executionId);
      return structuredClone(list) as T;
    }
    if (method === 'GET' && path === '/batch/rejects') {
      const executionId = params.get('executionId')?.trim();
      const list = executionId
        ? mockRejects.filter((r) => r.executionId === executionId)
        : mockRejects;
      return structuredClone(list) as T;
    }
    const repMatch = path.match(/^\/batch\/reports\/([^/]+)$/);
    if (repMatch && method === 'GET') {
      const executionId = decodeURIComponent(repMatch[1]);
      const found = mockExecutions.find((e) => e.executionId === executionId);
      return {
        executionId,
        startDate: found?.parameters?.startDate ?? '2026-12-01',
        endDate: found?.parameters?.endDate ?? '2026-12-31',
        text: String(found?.summary?.reportText ?? 'No report text available'),
      } as T;
    }
  }

  throw new ApiClientError(404, `Mock endpoint not found: ${method} ${path}`);
}
