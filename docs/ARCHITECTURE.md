# Digital Khata – Architecture

Smart Udhaar Management System. Single-owner shop ledger with manual, owner-driven
SMS / WhatsApp payment reminders sent from the owner's own iPhone.

---

## 1. System architecture

```
 iPhone Safari / Desktop browser
 ┌──────────────────────────────────────────┐
 │ React + Vite + TS (Vercel, static SPA)   │
 │  TanStack Query ── Axios ── JWT access   │
 │  sms: / wa.me links opened by the owner  │──► iPhone Messages / WhatsApp
 └───────────────┬──────────────────────────┘     (owner presses Send manually)
                 │ HTTPS  /api/v1/*  (Bearer access token,
                 │        refresh token in HttpOnly Secure cookie)
 ┌───────────────▼──────────────────────────┐
 │ Django + DRF (Render, Gunicorn)          │
 │  auth · customers · transactions ·       │
 │  ledger · dashboard · reminders ·        │
 │  messages · templates · reports ·        │
 │  settings · audit                        │
 │  PyMongo repositories (single access     │
 │  layer, every query scoped by business)  │
 └───────────────┬──────────────────────────┘
                 │ mongodb+srv (TLS)
 ┌───────────────▼──────────────────────────┐
 │ MongoDB Atlas (M0)                       │
 └──────────────────────────────────────────┘
```

Key decisions

| Concern | Decision |
|---|---|
| Data access | PyMongo only. Django ORM is not used for business data. Django runs with a dummy DB backend; no SQL. |
| Money | Integers in paise (`amount_paise`). Formatting to ₹ only at the edge. |
| Balance | Never stored as the source of truth. `opening + Σcredit − Σdebit` computed via aggregation. A denormalised `balance_paise` cache on the customer is updated atomically with `$inc` inside a transaction, and can be rebuilt. |
| Corrections | No update/delete on transactions. A `REVERSAL` entry references the original. |
| Duplicate submits | Client sends `Idempotency-Key` header; unique index `(business_id, idempotency_key)`. |
| Concurrency | Multi-document transactions (Atlas replica set) for txn insert + balance `$inc`. |
| Tenancy | `business_id` is taken from the authenticated user on the server, never from the request body. |
| Auth | Argon2 password hashing, short-lived JWT access (15 min) in memory, refresh token (7 d) in HttpOnly cookie, rotated on every refresh, stored hashed in `refresh_tokens` with reuse detection. |
| Reminders | No scheduler, no worker. Owner starts a session; frontend opens `sms:` / `wa.me` links one by one; status changes only on explicit owner action. |
| Rate limiting | DRF throttling (in-process, per-IP / per-user). No Redis. |

## 2. Folder structure

```
khatabook/
├── README.md
├── .gitignore
├── docs/ARCHITECTURE.md
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/        ui/ (shadcn), layout pieces, shared widgets
│   │   ├── contexts/          AuthContext
│   │   ├── hooks/
│   │   ├── layouts/           AppLayout (sidebar + topbar + bottom nav), AuthLayout
│   │   ├── pages/             dashboard, customers, transactions, khatas,
│   │   │                      reminders, reports, messages, settings, auth
│   │   ├── services/          api client + per-resource services
│   │   ├── types/
│   │   ├── utils/             money, phone, messageLinks, dates
│   │   └── validations/       zod schemas
│   ├── package.json · vite.config.ts · vercel.json · .env.example
└── backend/
    ├── config/                settings, urls, wsgi, mongo client
    ├── apps/
    │   ├── authentication/ businesses/ customers/ transactions/ ledger/
    │   ├── dashboard/ reminders/ messages/ reports/ settings/ audit/
    ├── utils/                 responses, pagination, money, phone, permissions
    ├── requirements.txt · manage.py · .env.example
```

## 3. MongoDB design

All business documents carry `business_id: ObjectId`. Timestamps are UTC `datetime`.

| Collection | Key fields | Indexes |
|---|---|---|
| `users` | mobile_number, password_hash, name, business_id, is_active, token_version, created_at | `mobile_number` unique |
| `refresh_tokens` | user_id, jti, token_hash, family_id, expires_at, revoked_at | `jti` unique, TTL on `expires_at` |
| `businesses` | name, owner_name, mobile, address, logo_url, owner_user_id | `owner_user_id` |
| `business_settings` | business_id, default_channel, default_template_id, min_outstanding_paise, excluded_customer_ids, currency, timezone, date_format, theme | `business_id` unique |
| `customers` | name, mobile_number (normalised 10-digit), alternate_mobile, email, address, notes, opening_balance_paise, balance_paise (cache), total_credit_paise, total_debit_paise, last_transaction_at, last_payment_at, reminder_enabled, preferred_channel, status (ACTIVE/ARCHIVED) | `(business_id, mobile_number)` unique partial on `status: ACTIVE`; `(business_id, status, balance_paise)`; text on name |
| `transactions` | customer_id, type (CREDIT/DEBIT), amount_paise > 0, description, transaction_date, payment_method (CASH/UPI/BANK_TRANSFER/OTHER), reference_number, reverses_transaction_id?, idempotency_key, created_by | `(business_id, customer_id, transaction_date)`; `(business_id, type)`; `(business_id, idempotency_key)` unique sparse |
| `message_templates` | name, language (hi/en), body, is_default | `(business_id, name)` unique |
| `message_sessions` | channel, selected_customer_ids, total_customers, processed_count, marked_sent_count, skipped_count, session_status (ACTIVE/PAUSED/STOPPED/COMPLETED), template_id | `(business_id, created_at)` |
| `message_logs` | customer_id, session_id, channel, mobile_number, message_content, outstanding_amount_paise, status (PENDING/OPENED/MARKED_SENT_BY_OWNER/SKIPPED/FAILED_TO_OPEN), owner_confirmed_at | `(business_id, customer_id, created_at)`; `(business_id, session_id)` |
| `audit_logs` | user_id, action, entity, entity_id, meta, ip, created_at | `(business_id, created_at)` |

A reversal is a transaction of the opposite type with `reverses_transaction_id`; the
original gets `reversed_by` set once (guarded by a filter `reversed_by: null`).

## 4. API (all under `/api/v1/`, JSON)

Response envelope: `{ "success": true, "data": ..., "meta": {pagination} }` or
`{ "success": false, "error": { "code", "message", "details" } }`.

| Area | Endpoints |
|---|---|
| auth | `POST register`, `POST login` (mobile + password), `POST refresh`, `POST logout`, `GET me`, `POST change-password` |
| business | `GET/PATCH business/` |
| settings | `GET/PATCH settings/` |
| customers | `GET/POST customers/` (search, status, min/max balance, sort, page), `GET/PATCH customers/{id}/`, `POST customers/{id}/archive/`, `POST customers/{id}/restore/`, `GET customers/export/` (CSV) |
| transactions | `POST transactions/` (Idempotency-Key header), `POST transactions/{id}/reverse/` |
| ledger | `GET ledger/{customer_id}/?from&to` (running balance) |
| dashboard | `GET dashboard/summary/` (you'll get / you'll give, today's figures) |
| reminders | `GET reminders/eligible/` (filters applied server-side) |
| message-sessions | `POST message-sessions/` (customer_ids, channel, template_id) → creates logs with rendered messages, `GET message-sessions/`, `GET message-sessions/{id}/`, `POST message-sessions/{id}/pause|resume|stop/`, `GET message-sessions/active/` |
| message-logs | `PATCH message-logs/{id}/` (status: OPENED / MARKED_SENT_BY_OWNER / SKIPPED / FAILED_TO_OPEN, or edited text) |
| templates | `GET/POST templates/`, `GET/PATCH/DELETE templates/{id}/`, `POST templates/{id}/set-default/`, `POST templates/preview/` |
| health | `GET /api/health/` |
| docs | `/api/schema/`, `/api/docs/` (Swagger via drf-spectacular) |

## 5. UI / UX pages

| Route | Page | Contents |
|---|---|---|
| `/login`, `/register` | Auth | Mobile number + password |
| `/` | Dashboard | You'll get / You'll give totals, today's figures, customer list, **Send Notifications to All** |
| `/customers` | Customers | Search, filters, table (desktop) / list (mobile), add/edit, archive/restore |
| `/customers/:id` | Khata | Balance, date filter, You gave / You got entries with running balance, reverse, Send reminder |
| `/reminders` | Message Center | Eligible list, selection, channel, template/preview/edit, sequential runner with progress, Mark as sent / Skip, pause/resume/stop |
| `/settings` | Settings | Business profile, reminder settings, templates, change password, theme |

Layout: fixed sidebar ≥1024px, drawer 768–1023px, compact header + bottom
nav (Home, Customers, Remind, Settings) <768px with
`env(safe-area-inset-*)` padding.

## Free-tier notes

- Render free web services sleep after ~15 min idle; first request can take 30–60 s.
- Atlas M0: 512 MB storage, shared resources, transactions supported.
- Vercel Hobby: non-commercial use per Vercel terms.
