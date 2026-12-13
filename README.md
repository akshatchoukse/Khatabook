# Khatabook – Digital Khata (Smart Udhaar Management)

Web app for a shopkeeper to track customer udhaar (credit), payments (debit),
outstanding balances, and to send payment reminders **manually** from
their own iPhone via SMS or WhatsApp. No mobile app, no scheduler, no
third-party messaging API.

## What it does

- **Login** with mobile number + password (Argon2 hashing, JWT access token, rotating refresh cookie).
- **Customers**: add / edit / archive / restore, search by name or mobile, filter (You'll get / You'll give / Settled), sort.
- **Khata (ledger)**: "You gave" (udhaar) and "You got" (payment) entries, running balance, date filters,
  reversal entries instead of edits. Amounts are stored as integer paise; duplicate taps are blocked by idempotency keys.
- **Dashboard**: total *You'll get* (lena hai) and *You'll give* (dena hai), today's udhaar and collection, customer list.
- **Payment reminders**: "Send Notifications to All", then pick SMS or WhatsApp, select customers, preview or edit the
  message, and start. Each message opens in the phone's Messages / WhatsApp app with the text pre-filled; the owner presses
  Send, comes back and taps *Mark as sent* or *Skip*. Pause / resume / stop keep progress. Nothing is sent automatically.
- **Settings**: business profile, default channel / template, minimum due for reminders, Hindi/English templates,
  change password, light/dark theme.

Message history pages, reports and CSV/PDF export are intentionally not included.

- Architecture, DB design, API spec: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Frontend: React + Vite + TypeScript + Tailwind (`frontend/`)
- Backend: Django + DRF + PyMongo (`backend/`)
- Database: MongoDB Atlas

## Local setup

### Backend

```bash
cd backend
python -m pip install -r requirements.txt
cp .env.example .env        # fill in MONGODB_URI (or MONGODB_USER/PASSWORD/HOST), secrets
python manage.py runserver 8000
```

- Health check: http://localhost:8000/api/health/
- API docs (Swagger): http://localhost:8000/api/docs/
- Tests: `python -m pytest` (uses an in-memory mongomock database)

### Frontend

```bash
cd frontend
npm install
cp .env.example .env        # VITE_API_BASE_URL=http://localhost:8000/api/v1
npm run dev                 # http://localhost:5173
npm test
```

To test on a real iPhone on the same Wi-Fi: `npm run dev -- --host`, open
`http://<your-pc-ip>:5173` in Safari, and add that origin to the backend
`CORS_ALLOWED_ORIGINS`.

## Environment variables

Backend (`backend/.env`, never committed):

| Var | Purpose |
|---|---|
| `SECRET_KEY` | Django secret |
| `DEBUG` | `False` in production |
| `ALLOWED_HOSTS` | Comma list, e.g. `your-app.onrender.com` |
| `MONGODB_URI` | Full `mongodb+srv://…` URI, **or** set `MONGODB_USER`, `MONGODB_PASSWORD`, `MONGODB_HOST` (e.g. `cluster0.xxxx.mongodb.net`) |
| `MONGODB_DATABASE` | e.g. `digital_khata` |
| `JWT_SECRET_KEY` | JWT signing secret |
| `CORS_ALLOWED_ORIGINS` | Frontend origin(s) |
| `COOKIE_SECURE` | `True` in production (HTTPS) |

Frontend (`frontend/.env`): `VITE_API_BASE_URL`.

## Free-tier limits

- **Render free**: service sleeps after ~15 min without traffic; the first
  request afterwards can take 30–60 s. The frontend shows a "server waking up" message.
- **MongoDB Atlas M0**: 512 MB storage, shared CPU, limited connections.
- **Vercel Hobby**: personal / non-commercial use under Vercel's terms.
