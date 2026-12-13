export interface ApiEnvelope<T> {
  success: boolean
  data: T
  meta?: PageMeta
  error?: { code: string; message: string; details?: Record<string, unknown> }
}

export interface PageMeta {
  page: number
  page_size: number
  total: number
  total_pages: number
}

export interface User {
  id: string
  name: string
  mobile_number: string
}

export interface Business {
  id: string
  name: string
  owner_name: string
  mobile_number: string
  address: string
}

export interface AuthPayload {
  user: User
  business: Business
  access_token: string
  expires_in: number
}

export type Channel = 'WHATSAPP' | 'SMS'

export type Title = '' | 'Mr.' | 'Mrs.' | 'Ms.'

export interface Customer {
  id: string
  title: Title
  name: string
  mobile_number: string
  alternate_mobile: string
  email: string
  address: string
  notes: string
  opening_balance_paise: number
  balance_paise: number
  total_credit_paise: number
  total_debit_paise: number
  last_transaction_at?: string | null
  last_payment_at?: string | null
  reminder_enabled: boolean
  preferred_channel: Channel
  status: 'ACTIVE' | 'ARCHIVED'
  created_at: string
  updated_at: string
}

export type TxnType = 'CREDIT' | 'DEBIT'
export type PaymentMethod = 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'OTHER'

export interface Transaction {
  id: string
  customer_id: string
  type: TxnType
  amount_paise: number
  description: string
  transaction_date: string
  payment_method: PaymentMethod
  reference_number: string
  is_reversal: boolean
  reverses_transaction_id: string | null
  reversed_by: string | null
  created_at: string
}

export interface LedgerEntry extends Transaction {
  balance_paise: number
}

export interface Ledger {
  customer: Customer
  opening_balance_paise: number
  balance_before_range_paise: number
  range_credit_paise: number
  range_debit_paise: number
  entries: LedgerEntry[]
}

export interface DashboardSummary {
  to_get_paise: number
  to_give_paise: number
  to_get_count: number
  to_give_count: number
  total_customers: number
  today_credit_paise: number
  today_collection_paise: number
  recent_transactions: (Transaction & { customer_name: string })[]
  reminders_today: { eligible: number; sent: number; remaining: number }
}

export interface Template {
  id: string
  name: string
  language: 'hi' | 'en'
  body: string
  is_default: boolean
}

export type LogStatus = 'PENDING' | 'OPENED' | 'MARKED_SENT_BY_OWNER' | 'SKIPPED' | 'FAILED_TO_OPEN'

export interface MessageLog {
  id: string
  customer_id: string
  customer_name: string
  mobile_number: string
  channel: Channel
  message_content: string
  outstanding_amount_paise: number
  status: LogStatus
  position: number
}

export interface MessageSession {
  id: string
  channel: Channel
  total_customers: number
  processed_count: number
  marked_sent_count: number
  skipped_count: number
  failed_count: number
  session_status: 'ACTIVE' | 'PAUSED' | 'STOPPED' | 'COMPLETED'
  created_at: string
  logs: MessageLog[]
  excluded_count?: number
}

export interface EligibleCustomer extends Customer {
  sent_today: boolean
  sent_today_at: string | null
}

export interface Eligible {
  customers: EligibleCustomer[]
  total_customers: number
  total_outstanding_paise: number
  sent_today_count: number
  remaining_today_count: number
  default_channel: Channel
  default_template_id: string | null
  min_outstanding_paise: number
}

export interface BusinessSettings {
  default_channel: Channel
  default_template_id: string | null
  min_outstanding_paise: number
  excluded_customer_ids: string[]
  theme: 'light' | 'dark'
}
