# Deploy (free tier): MongoDB Atlas + Render + Vercel

Order matters: Atlas → Render (backend) → Vercel (frontend).

## 1. MongoDB Atlas
1. Database Access → edit `choukseakshat_db_user` → **Edit Password** → set a new one (the old one was shared in chat).
2. Network Access → **Add IP Address** → **Allow access from anywhere** (`0.0.0.0/0`). Render's free tier has no fixed IP.
3. Your connection string (needed in step 2):
   `mongodb+srv://choukseakshat_db_user:<NEW_PASSWORD>@cluster0.q3t5nam.mongodb.net/?retryWrites=true&w=majority`
   If the password has `@ : / ? #` characters, URL-encode them.

## 2. Render (backend)
1. render.com → sign in with GitHub.
2. **New → Blueprint** → choose the `Khatabook` repo → it reads `render.yaml`.
3. It asks for `MONGODB_URI` → paste the string from step 1.3 → **Apply**.
4. Wait for "Live" (~5 min). Open `https://<your-service>.onrender.com/api/health/` → should show `"database": true`.
5. If your URL is not `https://akshat-khatabook.onrender.com` (name taken), edit `frontend/vercel.json` and put your URL in the `/api/:path*` rewrite, then push.

## 3. Vercel (frontend)
1. vercel.com → sign in with GitHub → **Add New → Project** → import `Khatabook`.
2. **Root Directory: `frontend`**. Framework: Vite (auto). Build `npm run build`, output `dist` (auto).
3. Do **not** add `VITE_API_BASE_URL` (the site calls `/api`, which Vercel forwards to Render).
4. **Deploy** → open `https://<project>.vercel.app` → register → use.

## After that
- Every `git push` to `main` redeploys both automatically.
- Render free sleeps after ~15 min idle; the first request after that takes ~30–60 s. Then it is fast.
- Atlas free (M0) = 512 MB storage — plenty for a shop ledger.
- Your local data is already in the same Atlas database, so your account works on the live site too.
