<div align="center">

# 🤖 KEEN AI

### *Your Intelligent AI Workspace*

<img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&size=22&pause=1000&color=00F7FF&center=true&vCenter=true&width=800&lines=Initializing+KEEN+AI...;Loading+AI+Core...;Preparing+Smart+Workspace...;Welcome+to+KEEN+AI!"/>

<img src="https://img.shields.io/github/stars/DSnext412-jpg/KEEN-AI?style=for-the-badge"/>
<img src="https://img.shields.io/github/forks/DSnext412-jpg/KEEN-AI?style=for-the-badge"/>
<img src="https://img.shields.io/github/license/DSnext412-jpg/KEEN-AI?style=for-the-badge"/>
<img src="https://img.shields.io/badge/Status-Active-success?style=for-the-badge"/>

</div>

---

## 🚀 About

**KEEN AI** is a smart AI-powered productivity assistant designed to simplify everyday work.

Whether you need to chat with AI, summarize documents, manage notes, automate tasks, or organize your workflow, KEEN AI brings everything together in one modern workspace.

---

## ✨ Features

- 🤖 AI Chat Assistant
- 🔢 Token usage — per message, per conversation and account-wide
- 🗂 Data Library — notes, code files and PDF export
- 📄 PDF Summarizer
- 📝 Smart Notes
- 📂 File Search
- 🎤 Voice Commands
- 📋 Clipboard History
- 🌦 Weather Updates
- 🧮 Calculator
- 📅 Reminders & Calendar
- ⚙️ Task Automation

---

## 🧠 AI Workflow

```text
User
  │
  ▼
KEEN AI
  │
  ▼
AI Processing
  │
  ▼
Smart Response
```

---

## 🛠 Tech Stack

| Category | Technology |
|----------|------------|
| Frontend | React + TypeScript |
| Backend | Express + Supabase PostgreSQL |
| AI | NVIDIA NIM |
| Styling | Tailwind CSS |
| Deployment | Vercel |

---

## 📂 Project Structure

```text
KEEN-AI/

├── src/
├── public/
├── components/
├── pages/
├── assets/
├── utils/
└── README.md
```

---

## 🚀 Getting Started

### 1. Install dependencies

```bash
git clone https://github.com/DSnext412-jpg/KEEN-AI.git

cd KEEN-AI

npm install
```

### 2. Configure the environment

Copy `.env.example` to `.env` and fill in the values:

```bash
cp .env.example .env
```

| Variable | Purpose |
|----------|---------|
| `PORT` | Express API port (defaults to `8080`) |
| `CORS_ORIGIN` | Comma-separated browser origins allowed to call the API |
| `TRUST_PROXY` | Set to `1` behind a reverse proxy so rate limiting sees real IPs |
| `DATABASE_URL` | PostgreSQL connection string (conversations, messages, profiles) |
| `NVIDIA_API_KEY` | NVIDIA NIM API key for the AI chat (starts with `nvapi-`) |
| `VITE_SUPABASE_URL` | Supabase project URL (one-time migration of existing accounts) |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon/public key (one-time migration of existing accounts) |
| `VITE_API_BASE_URL` | Express API origin for production, e.g. `https://keen-ai-api.onrender.com` (leave empty in development — Vite proxies `/api`) |

The API uses `DATABASE_URL` for username/password accounts and app data. `SUPABASE_URL` / `SUPABASE_ANON_KEY` on Render and the `VITE_SUPABASE_*` values on Vercel are retained only for the one-time migration flow for existing Supabase Auth users. New accounts and normal sign-ins do not use Supabase Auth or email.

The app boots without Supabase migration credentials, but existing users will need them to link an old account. Database and AI features still require `DATABASE_URL` and `NVIDIA_API_KEY`.

### 3. Existing account migration (optional)

New KEEN AI accounts use a username and password directly; they do not require an email address, verification email, or Supabase Auth signup. Existing users can choose **Link your old account** on the login page. They must have an active old Supabase session or verify ownership once with their old email/password, then choose a new username and password. The original Supabase user ID is retained so existing conversations, notes, and profile data remain attached.

For this one-time migration only, keep the Supabase Email provider enabled and configure the project URL and publishable/anon key on Vercel (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) and Render (`SUPABASE_URL`, `SUPABASE_ANON_KEY`). Never expose the `service_role` / secret key in the frontend.

### 4. Create or update the database tables

Run this once against the existing Supabase PostgreSQL database before deploying the new API version. The schema uses `CREATE TABLE IF NOT EXISTS` and adds the new auth tables without deleting existing app data.



```bash
npm run db:init
```

### 5. Run the app

```bash
npm run dev
```

- Frontend: <http://localhost:5173>
- API: <http://localhost:8080> (proxied through Vite at `/api`)

### Other commands

| Command | Description |
|---------|-------------|
| `npm run build` | Typecheck and build the frontend into `dist/` |
| `npm start` | Run the production server (serves `dist/` + API) |
| `npm run typecheck` | Typecheck frontend and server |
| `npm run preview` | Preview the production build |

---

## 🚀 Deployment

The app is deployed as three services:

| Service | Role |
|---------|------|
| **Vercel** | React frontend (`https://keenai.vercel.app`) |
| **Render** | Express API (`https://keen-ai-api.onrender.com`) |
| **Supabase** | PostgreSQL + one-time legacy account migration |
| **NVIDIA NIM** | AI provider, called only by the backend |

### Vercel (frontend)

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Environment variables** (Production + Preview):

  | Variable | Value |
  |----------|-------|
  | `VITE_SUPABASE_URL` | your Supabase project URL (existing-account migration only) |
  | `VITE_SUPABASE_ANON_KEY` | your Supabase anon/public key (existing-account migration only) |
  | `VITE_API_BASE_URL` | `https://keen-ai-api.onrender.com` |

`vercel.json` adds an SPA rewrite so deep links such as `/dashboard` and
`/settings` work on refresh and with the browser back button.

> Vite inlines `VITE_*` variables at build time. Changing them requires a new
> deployment.

### Render (backend)

- **Build command:** `npm install`
- **Start command:** `npm start`
- **Environment variables:**

  | Variable | Value |
  |----------|-------|
  | `NODE_ENV` | `production` |
  | `DATABASE_URL` | Supabase Postgres connection string |
  | `NVIDIA_API_KEY` | NVIDIA NIM API key |
  | `CORS_ORIGIN` | `https://keenai.vercel.app` |
  | `TRUST_PROXY` | `1` (Render terminates TLS) |
  | `SUPABASE_URL` | your Supabase project URL (existing-account migration only) |
  | `SUPABASE_ANON_KEY` | your Supabase anon/public key (existing-account migration only) |
  | `PORT` | leave unset — Render provides it |

The API uses database-backed KEEN AI sessions for protected routes. Supabase credentials are only needed on Render while users are migrating old accounts.

### Supabase (production URLs)

In **Authentication → URL Configuration** set:

- **Site URL:** `https://keenai.vercel.app`
- **Redirect URLs:** `https://keenai.vercel.app/**` and
  `http://localhost:5173/**`

New username/password accounts do not use confirmation emails. The old Supabase Email provider is used only to verify ownership during legacy account migration.

---

## 🔐 Security

- **Every protected API route requires a valid KEEN AI session.** Passwords are hashed with Node.js scrypt and never stored in plaintext. Random session tokens are stored as SHA-256 hashes and expire after 30 days; the server derives the user id from the verified session, never from the request.
- **Conversations and messages are scoped per user** (`conversations.user_id`),
  so one account can never read, delete, or continue another account's chats.
- **Supabase RLS is enabled with no policies** on the app tables, so the public anon/publishable key cannot read or write them directly via the REST API. Authentication accounts and sessions are stored in separate RLS-protected tables.
- **CORS is allow-listed** to `CORS_ORIGIN` (defaults to the local dev origin).
- **Rate limiting** is applied to the API and more tightly to authentication endpoints (20 attempts / 15 min per IP) and the paid AI endpoint (30 messages / min per user).
- **Errors are generic** on the wire; details are logged only on the server.
- The `service_role` / secret key must never be shipped to the browser.

> Secrets are only read by the Express server. Keep `.env` out of git and rotate
> keys that have been shared in plaintext.

---

## 🗺 Roadmap

- ✅ AI Chat
- ✅ Data Library (notes, code, PDF export)
- ✅ Smart Notes
- ✅ Calculator
- 🚧 Document AI
- 🚧 Automation
- 🚧 Voice Assistant
- 🔜 Plugin System
- 🔜 Local AI Support

---

---

## 🌟 Vision

> **"KEEN AI aims to become a complete AI workspace where productivity, automation, and intelligence work together in one place."**

---

<div align="center">

### ⭐ Star this repository if you like the project!

---
*Build Smart. Think Bigger.*

</div>
