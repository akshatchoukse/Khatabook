import { api, newIdempotencyKey } from './api'
import type {
  ApiEnvelope,
  Business,
  BusinessSettings,
  Channel,
  Customer,
  DashboardSummary,
  Eligible,
  Ledger,
  LogStatus,
  MessageLog,
  MessageSession,
  PageMeta,
  PaymentMethod,
  Template,
  Transaction,
  TxnType,
} from '@/types'

const data = async <T,>(p: Promise<{ data: ApiEnvelope<T> }>) => (await p).data.data

export interface CustomerQuery {
  search?: string
  status?: 'ACTIVE' | 'ARCHIVED'
  balance?: 'all' | 'to_get' | 'to_give' | 'settled' | 'outstanding'
  sort?: 'recent' | 'balance_desc' | 'balance_asc' | 'name' | 'newest'
  page?: number
  page_size?: number
}

export type CustomerInput = Partial<
  Pick<
    Customer,
    | 'title'
    | 'name'
    | 'mobile_number'
    | 'alternate_mobile'
    | 'email'
    | 'address'
    | 'notes'
    | 'opening_balance_paise'
    | 'reminder_enabled'
    | 'preferred_channel'
  >
>

export interface TransactionInput {
  customer_id: string
  type: TxnType
  amount_paise: number
  description?: string
  transaction_date?: string
  payment_method?: PaymentMethod
  reference_number?: string
}

export const khata = {
  customers: async (q: CustomerQuery) => {
    const r = await api.get<ApiEnvelope<Customer[]>>('/customers/', { params: q })
    return { items: r.data.data, meta: r.data.meta as PageMeta }
  },
  customer: (id: string) => data<Customer>(api.get(`/customers/${id}/`)),
  createCustomer: (body: CustomerInput) => data<Customer>(api.post('/customers/', body)),
  updateCustomer: (id: string, body: CustomerInput) => data<Customer>(api.patch(`/customers/${id}/`, body)),
  archiveCustomer: (id: string) => data<Customer>(api.post(`/customers/${id}/archive/`)),
  restoreCustomer: (id: string) => data<Customer>(api.post(`/customers/${id}/restore/`)),

  /** The caller keeps the same key across retries of one submission. */
  addTransaction: (body: TransactionInput, idempotencyKey = newIdempotencyKey()) =>
    data<{ transaction: Transaction; balance_paise: number; replayed: boolean }>(
      api.post('/transactions/', body, { headers: { 'Idempotency-Key': idempotencyKey } }),
    ),
  reverseTransaction: (id: string, reason: string) =>
    data<{ transaction: Transaction; balance_paise: number }>(api.post(`/transactions/${id}/reverse/`, { reason })),
  ledger: (id: string, range: { from?: string; to?: string }) => data<Ledger>(api.get(`/ledger/${id}/`, { params: range })),

  dashboard: () => data<DashboardSummary>(api.get('/dashboard/summary/')),

  eligible: () => data<Eligible>(api.get('/reminders/eligible/')),
  templates: () => data<{ templates: Template[]; variables: string[] }>(api.get('/templates/')),
  createTemplate: (b: Pick<Template, 'name' | 'language' | 'body'>) => data<Template>(api.post('/templates/', b)),
  updateTemplate: (id: string, b: Partial<Pick<Template, 'name' | 'language' | 'body'>>) =>
    data<Template>(api.patch(`/templates/${id}/`, b)),
  deleteTemplate: (id: string) => data(api.delete(`/templates/${id}/`)),
  setDefaultTemplate: (id: string) => data(api.post(`/templates/${id}/set-default/`)),
  previewTemplate: (body: string) => data<{ message: string }>(api.post('/templates/preview/', { body })),

  activeSession: () => data<MessageSession | null>(api.get('/message-sessions/active/')),
  startSession: (b: { customer_ids: string[]; channel: Channel; template_id?: string; custom_body?: string; due_date?: string }) =>
    data<MessageSession>(api.post('/message-sessions/', b)),
  sessionAction: (id: string, action: 'pause' | 'resume' | 'stop') =>
    data<MessageSession>(api.post(`/message-sessions/${id}/${action}/`)),
  updateLog: (id: string, b: { status?: LogStatus; message_content?: string }) =>
    data<{ log: MessageLog; session: Omit<MessageSession, 'logs'> }>(api.patch(`/message-logs/${id}/`, b)),

  settings: () => data<BusinessSettings>(api.get('/settings/')),
  updateSettings: (b: Partial<BusinessSettings>) => data<BusinessSettings>(api.patch('/settings/', b)),
  business: () => data<Business>(api.get('/business/')),
  updateBusiness: (b: Partial<Business>) => data<Business>(api.patch('/business/', b)),
}
