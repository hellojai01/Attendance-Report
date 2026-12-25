# Free Public Deployment Guide — Cloudflare Pages

Deploy the **Al Mardas Attendance & OT Management System** publicly on **Cloudflare Pages (Free Plan)** at:

`https://<your-app-name>.pages.dev`

**No credit card, no Google Cloud Run, and no paid hosting subscription is required.**

---

## 1. Architecture & Billing Audit

| Component | Current Usage | Paid / Billing Required? |
| --- | --- | --- |
| **Frontend Hosting** | Pure client-side React + Vite SPA (`dist/`) | **No** — Cloudflare Pages Free Plan |
| **Backend Server / Cloud Run** | None (`src/` has no Express routes or server functions) | **No** |
| **Gemini AI API** | Not called anywhere in `src/` (only unused starter dep) | **No** |
| **Firebase Storage / Cloud Functions** | Not used anywhere in `src/` (Excel/PDF run in browser) | **No** |
| **Firebase Authentication** | Google Sign-In (`signInWithPopup`) | **No** — Free Spark tier |
| **Cloud Firestore Database** | Named DB: `ai-studio-almardasemployee-1a10b7bf-8fad-456b-8e96-6f188d13d441` | **No** within free tier daily limits (Spark / Enterprise free tier: 50k reads, 40k writes/day) |
| **Excel & PDF Exports / Imports** | Client-side (`exceljs`, `xlsx`, `jspdf`, `jspdf-autotable`) | **No** |
| **Corporate Logo Asset** | Static file at `public/assets/aistudio/...` | **No** |

> **Important Note on AI Studio's "Publish" Button:** AI Studio's built-in Publish button deploys through Google Cloud Run, which requires attaching a Google Cloud billing account. Deploying the built `dist/` folder directly to **Cloudflare Pages** avoids Google Cloud Run completely while preserving your existing Firebase Authentication accounts, Firestore records, security rules, and all app features.

> **Important Note on Existing Firebase Project:** No data is migrated or deleted. Your app continues connecting directly to your existing Firestore database and Google accounts. If you ever exceed Firestore's free daily quota (50k reads / 40k writes/day), Firestore will pause free reads/writes until midnight Pacific rather than auto-charging a card on a Spark/no-billing project.

---

## 2. Cloudflare Pages Build Settings

| Setting | Value |
| --- | --- |
| **Framework preset** | `Vite` |
| **Build command** | `npm run build` |
| **Build output directory** | `dist` |
| **Node.js version** | `22` (pinned in `.node-version`) |
| **SPA fallback** | `public/_redirects` (`/* /index.html 200`) |
| **Security & popup headers** | `public/_headers` (includes `Cross-Origin-Opener-Policy: same-origin-allow-popups` for Google Sign-In) |
| **HTTPS** | Automatic via Cloudflare Pages |

---

## 3. Environment Variables (Optional Override)

The app already falls back to `firebase-applet-config.json` (which contains only **public** Firebase web-client identifiers secured by `firestore.rules` and Authorized Domains). You can optionally configure or override these in **Cloudflare Dashboard → Pages Project → Settings → Environment variables**:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_DATABASE_ID`
- `VITE_FIREBASE_MEASUREMENT_ID` (optional)

**Never** place Firebase Admin SDK private keys, service account JSON files, or server secrets in `VITE_*` variables.

---

## 4. Option A — Deploy via GitHub (Recommended, Auto-Deploys on Push)

1. Export/download this project and push it to a GitHub repository.
2. Sign in to **Cloudflare Dashboard** (free account, no card needed).
3. Go to **Workers & Pages → Create → Pages → Connect to Git**.
4. Select your repository and enter:
   - **Project name:** e.g. `almardas-attendance` (gives `https://almardas-attendance.pages.dev`)
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
5. Click **Save and Deploy**.

---

## 5. Option B — Deploy via CLI / Direct Upload (No GitHub Needed)

From your computer inside the project folder:

```bash
npm install
npm run build
npx wrangler login
npx wrangler pages deploy dist --project-name=almardas-attendance
```

Or use the shortcut script in `package.json`:

```bash
npm run deploy:cloudflare
```

Wrangler prints your live public URL (`https://almardas-attendance.pages.dev`).

---

## 6. Mandatory Step After First Deploy (Enable Google Sign-In)

1. Open **Firebase Console** → select project `gen-lang-client-0875378987`.
2. Go to **Authentication → Settings → Authorized domains**.
3. Click **Add domain** and add your Cloudflare Pages hostname (for example: `almardas-attendance.pages.dev` — without `https://`).
4. Reload your public URL and test Google Sign-In.

*(If you skip this step, the login screen will show the exact domain to add when Google Sign-In returns `auth/unauthorized-domain`.)*

---

## 7. Production Verification Checklist

After deployment, verify:
- [ ] Public URL loads over HTTPS (`https://<your-app-name>.pages.dev`)
- [ ] Refreshing the page or opening a direct path loads cleanly (`_redirects`)
- [ ] Google Sign-In works for Primary Admin (`zaddyzayn2030@gmail.com`) and Employees
- [ ] Existing Employees, Attendance, OT records, and Monthly Approvals load from Firestore
- [ ] Excel Import/Export and PDF Statement generation/download work in browser
- [ ] Layout works cleanly on desktop (`1366×768`, `1440×900`, `1920×1080`), tablet, and mobile
- [ ] Corporate logo loads cleanly in sidebar, login modal, PDF, and Excel reports

---

## 8. Designated Account Ownership & Handover (`zaddyzayn2030@gmail.com`)

**Configured automatically in app code & Firestore Security Rules:**
- **Primary Owner Admin:** `zaddyzayn2030@gmail.com` (protected in `adminEmails` delete rules and shown as Primary Owner in User Management).
- **Transition Co-Owner:** `forbussiness.my01@gmail.com` remains co-authorized so the current session is not locked out during handover. Once you confirm sign-in with `zaddyzayn2030@gmail.com`, you can remove `forbussiness.my01@gmail.com` from `BOOTSTRAPPED_ADMIN_EMAILS` and `firestore.rules`.

**Manual steps required outside this codebase (cannot be automated for security/authorization reasons):**
1. **Google Cloud & Firebase IAM Ownership:** Signed in as the current project owner (`forbussiness.my01@gmail.com`), open [Google Cloud Console IAM](https://console.cloud.google.com/iam-admin/iam?project=gen-lang-client-0875378987) → click **Grant Access** → add `zaddyzayn2030@gmail.com` with role **Owner** → accept the email invitation while signed into `zaddyzayn2030@gmail.com`. (Only remove the old owner after confirming full access.)
2. **Firebase Console Access:** Confirm `zaddyzayn2030@gmail.com` appears under **Firebase Console → Project settings → Users and permissions** as **Owner**.
3. **Google AI Studio Starter Tier Check:** AI Studio Starter Tier eligibility cannot be checked from inside this app. Open Google AI Studio signed in as `zaddyzayn2030@gmail.com`, import/remix the project, and click **Publish** to see whether free Starter Tier hosting is offered for that account — **if it asks for billing, do not enable billing**; use the free **Cloudflare Pages** deployment above instead.
4. **Cloudflare Pages Ownership:** Sign in to Cloudflare Dashboard directly with `zaddyzayn2030@gmail.com` (or invite it as Admin) before creating/deploying the Pages project.

