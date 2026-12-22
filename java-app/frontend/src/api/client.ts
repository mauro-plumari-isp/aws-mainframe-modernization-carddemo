import {
  AccountUpdatePayload,
  AccountView,
  ApiClientError,
  ApiErrorPayload,
  BatchJobDefinition,
  BillPaymentInfo,
  BillPaymentRequest,
  BillPaymentResponse,
  CardDetail,
  CardSummary,
  CardUpdateRequest,
  JobExecution,
  MenuResponse,
  PageResponse,
  RejectRecord,
  ReportDetail,
  ReportRequest,
  SignonRequest,
  SignonResponse,
  StatementRecord,
  TransactionCategoryDto,
  TransactionCreateRequest,
  TransactionCreateResponse,
  TransactionDto,
  TransactionTypeDto,
  UserCreateRequest,
  UserDto,
  UserUpdateRequest,
} from '../types/api';
import { mockRequest } from './mockApi';

const TOKEN_KEY = 'carddemo_jwt';
export const USER_KEY = 'carddemo_user';
export const SIGNON_MESSAGE_KEY = 'carddemo_signon_message';
export const SESSION_REVOKED_EVENT = 'carddemo:session-revoked';

export function isMockMode(): boolean {
  const flag = import.meta.env.VITE_MOCK;
  return flag === '1' || flag === 'true';
}

export function getStoredToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  auth = true,
): Promise<T> {
  if (isMockMode()) {
    return mockRequest<T>(method, path, body, auth ? getStoredToken() : null);
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth) {
    const token = getStoredToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { message: text };
    }
  }

  if (!res.ok) {
    const errPayload = (parsed ?? {}) as Partial<ApiErrorPayload>;
    const msg = errPayload.message || `Request failed with status ${res.status}`;
    if (auth && getStoredToken() && (res.status === 401 || res.status === 403)) {
      setStoredToken(null);
      sessionStorage.removeItem(USER_KEY);
      sessionStorage.setItem(SIGNON_MESSAGE_KEY, msg);
      window.dispatchEvent(new Event(SESSION_REVOKED_EVENT));
    }
    throw new ApiClientError(res.status, msg, errPayload.field ?? null);
  }

  return parsed as T;
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      qs.set(k, String(v));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export const api = {
  signon: (payload: SignonRequest) =>
    request<SignonResponse>('POST', '/auth/signon', payload, false),

  getMenu: () => request<MenuResponse>('GET', '/menu'),

  getAccount: (acctId: string) =>
    request<AccountView>('GET', `/accounts/${encodeURIComponent(acctId)}`),

  updateAccount: (acctId: string, payload: AccountUpdatePayload) =>
    request<AccountView>('PUT', `/accounts/${encodeURIComponent(acctId)}`, payload),

  listCards: (params: { acctId?: string; cardNum?: string; page?: number; size?: number }) =>
    request<PageResponse<CardSummary>>(
      'GET',
      `/cards${buildQuery({
        acctId: params.acctId,
        cardNum: params.cardNum,
        page: params.page ?? 0,
        size: params.size ?? 7,
      })}`,
    ),

  getCard: (cardNum: string, acctId?: string) =>
    request<CardDetail>(
      'GET',
      `/cards/${encodeURIComponent(cardNum)}${buildQuery({ acctId })}`,
    ),

  updateCard: (cardNum: string, payload: CardUpdateRequest) =>
    request<CardDetail>('PUT', `/cards/${encodeURIComponent(cardNum)}`, payload),

  listTransactions: (params: { startTranId?: string; page?: number; size?: number }) =>
    request<PageResponse<TransactionDto>>(
      'GET',
      `/transactions${buildQuery({
        startTranId: params.startTranId,
        page: params.page ?? 0,
        size: params.size ?? 10,
      })}`,
    ),

  getTransaction: (tranId: string) =>
    request<TransactionDto>('GET', `/transactions/${encodeURIComponent(tranId)}`),

  createTransaction: (payload: TransactionCreateRequest) =>
    request<TransactionCreateResponse>('POST', '/transactions', payload),

  listTransactionTypes: () =>
    request<TransactionTypeDto[]>('GET', '/transactions/types'),

  listTransactionCategories: () =>
    request<TransactionCategoryDto[]>('GET', '/transactions/categories'),

  getBillPayment: (acctId: string) =>
    request<BillPaymentInfo>('GET', `/billpayment/${encodeURIComponent(acctId)}`),

  submitBillPayment: (payload: BillPaymentRequest) =>
    request<BillPaymentResponse>('POST', '/billpayment', payload),

  listUsers: (params: { startUserId?: string; page?: number; size?: number }) =>
    request<PageResponse<UserDto>>(
      'GET',
      `/users${buildQuery({
        startUserId: params.startUserId,
        page: params.page ?? 0,
        size: params.size ?? 10,
      })}`,
    ),

  getUser: (userId: string) =>
    request<UserDto>('GET', `/users/${encodeURIComponent(userId)}`),

  createUser: (payload: UserCreateRequest) =>
    request<UserDto & { message: string }>('POST', '/users', payload),

  updateUser: (userId: string, payload: UserUpdateRequest) =>
    request<UserDto & { message: string }>(
      'PUT',
      `/users/${encodeURIComponent(userId)}`,
      payload,
    ),

  deleteUser: (userId: string) =>
    request<{ message: string }>('DELETE', `/users/${encodeURIComponent(userId)}`),

  submitReport: (payload: ReportRequest) =>
    request<JobExecution>('POST', '/reports', payload),

  listReports: () => request<JobExecution[]>('GET', '/reports'),

  listBatchJobs: () => request<BatchJobDefinition[]>('GET', '/batch/jobs'),

  runBatchJob: (jobName: string, parameters: Record<string, string>) =>
    request<JobExecution>('POST', `/batch/jobs/${encodeURIComponent(jobName)}`, {
      parameters,
    }),

  listBatchExecutions: (jobName?: string) =>
    request<JobExecution[]>(
      'GET',
      `/batch/jobs/executions${buildQuery({ jobName })}`,
    ),

  getBatchExecution: (executionId: string) =>
    request<JobExecution>(
      'GET',
      `/batch/jobs/executions/${encodeURIComponent(executionId)}`,
    ),

  listBatchStatements: (params?: { acctId?: string; executionId?: string }) =>
    request<StatementRecord[]>(
      'GET',
      `/batch/statements${buildQuery({
        acctId: params?.acctId,
        executionId: params?.executionId,
      })}`,
    ),

  listBatchRejects: (executionId?: string) =>
    request<RejectRecord[]>(
      'GET',
      `/batch/rejects${buildQuery({ executionId })}`,
    ),

  getBatchReport: (executionId: string) =>
    request<ReportDetail>(
      'GET',
      `/batch/reports/${encodeURIComponent(executionId)}`,
    ),
};
