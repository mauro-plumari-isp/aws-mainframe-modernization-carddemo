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
import { ApiError, mockApi } from './mock';

export { ApiError };

const TOKEN_KEY = 'carddemo_token';
const USER_KEY = 'carddemo_user';

const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function saveSession(token: string, user: AuthUser): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getStoredToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(path, { ...init, headers });
  if (res.status === 204) {
    return undefined as T;
  }
  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }
  if (!res.ok) {
    const body = parsed as { error?: string; field?: string | null } | null;
    throw new ApiError(res.status, body?.error ?? `Request failed (${res.status})`, body?.field ?? null);
  }
  return parsed as T;
}

export const api = {
  signon: (userId: string, password: string): Promise<SignonResponse> =>
    USE_MOCK
      ? mockApi.signon(userId, password)
      : request<SignonResponse>('/api/auth/signon', {
          method: 'POST',
          body: JSON.stringify({ userId, password }),
        }),

  signoff: (): Promise<void> =>
    USE_MOCK ? mockApi.signoff() : request<void>('/api/auth/signoff', { method: 'POST' }),

  me: (): Promise<AuthUser> =>
    USE_MOCK ? Promise.resolve(getStoredUser()!) : request<AuthUser>('/api/auth/me'),

  getMenu: (): Promise<MenuResponse> =>
    USE_MOCK ? mockApi.getMenu(getStoredUser()?.userType) : request<MenuResponse>('/api/menu'),

  getAccount: (acctId: string): Promise<AccountViewResponse> =>
    USE_MOCK
      ? mockApi.getAccount(acctId)
      : request<AccountViewResponse>(`/api/accounts/${encodeURIComponent(acctId)}`),

  updateAccount: (
    acctId: string,
    account: Account,
    customer: Customer,
    originalAccount: Account,
    originalCustomer: Customer,
  ): Promise<AccountUpdateResponse> =>
    USE_MOCK
      ? mockApi.updateAccount(acctId, account, customer, originalAccount, originalCustomer)
      : request<AccountUpdateResponse>(`/api/accounts/${encodeURIComponent(acctId)}`, {
          method: 'PUT',
          body: JSON.stringify({ account, customer, originalAccount, originalCustomer }),
        }),

  listCards: (params: { acctId?: string; cardNum?: string; page?: number }): Promise<PageOf<Card>> => {
    if (USE_MOCK) return mockApi.listCards(params);
    const q = new URLSearchParams();
    if (params.acctId) q.set('acctId', params.acctId);
    if (params.cardNum) q.set('cardNum', params.cardNum);
    q.set('page', String(params.page ?? 1));
    return request<PageOf<Card>>(`/api/cards?${q.toString()}`);
  },

  getCard: (cardNum: string): Promise<Card> =>
    USE_MOCK
      ? mockApi.getCard(cardNum)
      : request<Card>(`/api/cards/${encodeURIComponent(cardNum)}`),

  updateCard: (cardNum: string, body: CardUpdateRequest): Promise<CardUpdateResponse> =>
    USE_MOCK
      ? mockApi.updateCard(cardNum, body)
      : request<CardUpdateResponse>(`/api/cards/${encodeURIComponent(cardNum)}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        }),

  listTransactions: (params: { startTranId?: string; page?: number }): Promise<PageOf<Transaction>> => {
    if (USE_MOCK) return mockApi.listTransactions(params);
    const q = new URLSearchParams();
    if (params.startTranId) q.set('startTranId', params.startTranId);
    q.set('page', String(params.page ?? 1));
    return request<PageOf<Transaction>>(`/api/transactions?${q.toString()}`);
  },

  getTransaction: (tranId: string): Promise<Transaction> =>
    USE_MOCK
      ? mockApi.getTransaction(tranId)
      : request<Transaction>(`/api/transactions/${encodeURIComponent(tranId)}`),

  createTransaction: (body: TransactionCreateRequest): Promise<TransactionCreateResponse> =>
    USE_MOCK
      ? mockApi.createTransaction(body)
      : request<TransactionCreateResponse>('/api/transactions', {
          method: 'POST',
          body: JSON.stringify(body),
        }),

  getBillPayment: (acctId: string): Promise<BillPaymentViewResponse> =>
    USE_MOCK
      ? mockApi.getBillPayment(acctId)
      : request<BillPaymentViewResponse>(`/api/bill-payment/${encodeURIComponent(acctId)}`),

  submitBillPayment: (acctId: string, confirm: string): Promise<BillPaymentSubmitResponse> =>
    USE_MOCK
      ? mockApi.submitBillPayment(acctId, confirm)
      : request<BillPaymentSubmitResponse>('/api/bill-payment', {
          method: 'POST',
          body: JSON.stringify({ acctId, confirm }),
        }),

  listUsers: (params: { startUserId?: string; page?: number }): Promise<PageOf<UserRecord>> => {
    if (USE_MOCK) return mockApi.listUsers(params);
    const q = new URLSearchParams();
    if (params.startUserId) q.set('startUserId', params.startUserId);
    q.set('page', String(params.page ?? 1));
    return request<PageOf<UserRecord>>(`/api/users?${q.toString()}`);
  },

  getUser: (userId: string): Promise<UserRecord> =>
    USE_MOCK
      ? mockApi.getUser(userId)
      : request<UserRecord>(`/api/users/${encodeURIComponent(userId)}`),

  createUser: (body: UserCreateRequest): Promise<MessageResponse> =>
    USE_MOCK
      ? mockApi.createUser(body)
      : request<MessageResponse>('/api/users', {
          method: 'POST',
          body: JSON.stringify(body),
        }),

  updateUser: (userId: string, body: UserUpdateRequest): Promise<MessageResponse> =>
    USE_MOCK
      ? mockApi.updateUser(userId, body)
      : request<MessageResponse>(`/api/users/${encodeURIComponent(userId)}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        }),

  deleteUser: (userId: string): Promise<MessageResponse> =>
    USE_MOCK
      ? mockApi.deleteUser(userId)
      : request<MessageResponse>(`/api/users/${encodeURIComponent(userId)}`, {
          method: 'DELETE',
        }),

  submitReport: (body: ReportSubmitRequest): Promise<ReportSubmitResponse> =>
    USE_MOCK
      ? mockApi.submitReport(body)
      : request<ReportSubmitResponse>('/api/reports', {
          method: 'POST',
          body: JSON.stringify(body),
        }),

  submitBatchJob: (jobName: string, params: Record<string, unknown> = {}): Promise<BatchJob> =>
    USE_MOCK
      ? mockApi.submitBatchJob(jobName, params)
      : request<BatchJob>('/api/batch/jobs', {
          method: 'POST',
          body: JSON.stringify({ jobName, params }),
        }),

  listBatchJobs: (page = 1): Promise<PageOf<BatchJob>> =>
    USE_MOCK
      ? mockApi.listBatchJobs(page)
      : request<PageOf<BatchJob>>(`/api/batch/jobs?page=${page}`),

  getBatchJob: (jobId: string): Promise<BatchJob> =>
    USE_MOCK
      ? mockApi.getBatchJob(jobId)
      : request<BatchJob>(`/api/batch/jobs/${encodeURIComponent(jobId)}`),

  fetchArtifactText: async (jobId: string, name: string): Promise<string> => {
    if (USE_MOCK) {
      const job = await mockApi.getBatchJob(jobId);
      return job.artifacts.find((a) => a.name === name)?.content ?? '';
    }
    const headers = new Headers();
    const token = getStoredToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const res = await fetch(
      `/api/batch/jobs/${encodeURIComponent(jobId)}/artifacts/${encodeURIComponent(name)}`,
      { headers },
    );
    if (!res.ok) throw new ApiError(res.status, `Failed to load artifact (${res.status})`);
    return res.text();
  },
};
