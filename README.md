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
| Backend | Supabase |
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
| `VITE_SUPABASE_URL` | Supabase project URL (authentication) |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon/public key (authentication) |
| `VITE_API_BASE_URL` | Express API origin for production, e.g. `https://keen-ai-api.onrender.com` (leave empty in development — Vite proxies `/api`) |

The API also accepts optional `SUPABASE_URL` / `SUPABASE_ANON_KEY` (they fall
back to the `VITE_` values above) for verifying access tokens server-side.

The app boots without these values (the landing page and login UI render), but
authentication, chat persistence and AI replies require real credentials.

### 3. Configure Supabase

In your Supabase project:

1. **Authentication → Providers → Email** — make sure Email is enabled.
2. For local development, turn **Confirm email** off. Otherwise new accounts
   must click the confirmation link before they can sign in.
3. **Authentication → URL Configuration** — set the **Site URL** to
   `http://localhost:5173` and add `http://localhost:5173/**` to **Redirect URLs**.
4. Copy the **Project URL** and **Publishable (anon) key** from
   **Project Settings → API** into `.env`.

Never expose the `service_role` / secret key in the frontend — only the
publishable/anon key is browser-safe.

### 4. Create the database tables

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
| **Supabase** | Auth + PostgreSQL |
| **NVIDIA NIM** | AI provider, called only by the backend |

### Vercel (frontend)

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Environment variables** (Production + Preview):

  | Variable | Value |
  |----------|-------|
  | `VITE_SUPABASE_URL` | your Supabase project URL |
  | `VITE_SUPABASE_ANON_KEY` | your Supabase anon/public key |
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
  | `SUPABASE_URL` | your Supabase project URL |
  | `SUPABASE_ANON_KEY` | your Supabase anon/public key |
  | `PORT` | leave unset — Render provides it |

The API verifies every Supabase access token with `supabase.auth.getUser()`,
so `SUPABASE_URL` / `SUPABASE_ANON_KEY` must be set on Render or protected
routes return `401`.

### Supabase (production URLs)

In **Authentication → URL Configuration** set:

- **Site URL:** `https://keenai.vercel.app`
- **Redirect URLs:** `https://keenai.vercel.app/**` and
  `http://localhost:5173/**`

The verification email link lands on `/auth/callback`, which completes sign-in
and forwards the user to their intended page. Configure custom SMTP for
reliable delivery; Supabase's built-in sender is rate-limited.

---

## 🔐 Security

- **Every API route requires a valid Supabase session.** The browser sends the
  access token as `Authorization: Bearer <token>`; the server verifies it with
  Supabase Auth and derives the user id from the token — never from the request.
- **Conversations and messages are scoped per user** (`conversations.user_id`),
  so one account can never read, delete, or continue another account's chats.
- **Supabase RLS is enabled with no policies** on the app tables, so the public
  anon/publishable key cannot read or write them directly via the REST API.
- **CORS is allow-listed** to `CORS_ORIGIN` (defaults to the local dev origin).
- **Rate limiting** is applied to the API (300 req / 15 min per IP) and more
  tightly to the paid AI endpoint (30 messages / min per user).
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
