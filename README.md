# ⚖️ ContractGuard — AI Contract Risk Assessment & Decision Support Platform

> **Understand → Assess Risks → Make Decisions → Negotiate → Verify Changes → Track Obligations**

**ContractGuard** is a full-stack AI-powered **Contract Risk Assessment and Decision Support Platform** built with **Next.js 16 (App Router)**, **PostgreSQL + Prisma 7**, **Google Gemini (`gemini-4-hydrogen` via Interactions API)**, and **Algorand x402 micropayments**.

---

## 🎯 What ContractGuard Does

ContractGuard goes beyond one-shot clause tagging to guide individuals, freelancers, employees, small businesses, and tender participants across the entire contract lifecycle:

1. **Document Completeness & Privacy First**
   - Multi-file PDF, DOCX, and TXT extraction with `[Page N]` markers.
   - Pre-payment inspection for scanned/image-only PDFs, unreadable pages, password-protected PDFs, page-number gaps, and missing annexures/schedules.
   - Browser-side PII & custom-term redaction before transmission, plus Temporary (Ephemeral) vs. Permanent Workspace retention options.
2. **Context-Aware Analysis & Role Perspective**
   - Free AI pre-check detects contract type (10 supported types: Employment, Rental & Lease, Freelance, Service/MSA, NDA, Tender, Vendor, Partnership, Purchase & Sale, General), parties, governing law, jurisdiction, and stage for user confirmation.
   - Evaluates every clause strictly from the perspective of the party you represent.
3. **Executive Summary, Explainable Risk Assessment & Missing Protections**
   - 15-point plain-language Executive Summary distinguishing `Explicit`, `Inferred`, and `Not Specified` terms.
   - 5-tier severity framework (`Critical`, `High`, `Medium`, `Low`, `Informational`) with anti-averaging Critical risk floors, category-wise risk breakdown, separate Analysis Confidence, and verbatim quote verification against source pages.
   - Dedicated **Missing Protections** section identifying absent or incomplete safeguards separately from existing clauses.
   - Action-oriented recommendations across 6 decision buckets (never guaranteeing legal safety).
4. **Dedicated Tender Analysis Mode**
   - Separates mandatory qualification conditions, commercial risks, post-award obligations, and clarifiable pre-bid conditions.
   - Applicant Business Profile matcher (`Meets`, `Does Not Meet`, `Additional Info Required`, `Verification Required`, `Not Applicable`) and interactive mandatory document submission checklist.
   - Supports corrigenda, addenda, and pre-bid clarification question drafting.
5. **Contract Workspaces, Version Comparison & Negotiation Assistant**
   - Dedicated workspaces storing versions, reports, comparisons, negotiation drafts, obligations, chat Q&A, and payment receipts.
   - Upload revised drafts to inspect side-by-side clause diffs, semantic risk evolution (`Resolved`, `Reduced`, `Increased`, `New`, `Unresolved`), and whether requested amendments were actually incorporated.
   - Editable Negotiation Assistant generating replacement clauses, supporting rationale, fallback positions, counterparty questions, and negotiation emails.
6. **Grounded Workspace AI Assistant, Obligations & Exports**
   - Conversational Q&A grounded in a specific contract version with verified clause citations and clear separation of document facts vs. general legal information.
   - Obligations and deadline tracker supporting specific dates, relative trigger events, recurring obligations, configurable reminders, and RFC 5545 `.ics` calendar export.
   - Reopen purchased reports anytime without paying again; export Full Reports, Executive Summaries, Negotiation Requests, and Tender Checklists as Markdown or Print/PDF.
7. **Algorand x402 Micropayments With Payment Recovery**
   - Explore the app, inspect documents, preview context, and reopen purchased reports without connecting a wallet.
   - Deferred Pera Wallet connection on TestNet/MainNet with stateful `PaymentSession` tracking: prevents duplicate charges and provides 1-click free recovery retries if AI analysis fails after payment confirmation.
   - **Blockchain Privacy**: Confidential contract content and personal data are **never** stored on Algorand — only the payment transfer and x402 replay-protection nonce.

---

## 🏗️ Technology Stack

| Layer | Technology |
|---|---|
| **Framework** | Next.js 16.3.0 (App Router) & React 19 |
| **Language** | TypeScript (strict end-to-end) |
| **AI Engine** | Google Gemini (`@google/genai` Interactions API, `gemini-4-hydrogen`, `store: false`) |
| **Blockchain Payments** | Algorand SDK v3 + Pera Wallet (`x402` HTTP payment protocol) |
| **Database & ORM** | PostgreSQL via Prisma 7 (`@prisma/adapter-pg`) |
| **Authentication** | NextAuth.js v5 (Google OAuth + Credentials) |
| **Document Parsing** | `pdf-parse` (page-aware PDF extraction) & `mammoth` (DOCX) |

---

## 💻 Getting Started (Local Development)

### Prerequisites
- **Node.js** 20+ (verified on Node 24)
- **PostgreSQL** database (e.g., Neon PostgreSQL or local Postgres)
- **Google AI API Key** (`GEMINI_API_KEY`)
- **Algorand TestNet Wallet** (Pera Wallet with TestNet ALGO for testing payments)
- **Google OAuth Credentials** (optional, for Google sign-in alongside email/password auth)

### Installation & Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure `.env.local`:**
   ```env
   DATABASE_URL="postgresql://user:password@host:5432/contractguard?sslmode=require"
   AUTH_SECRET="replace-with-openssl-rand-base64-32"
   AUTH_GOOGLE_ID="your-google-oauth-client-id"
   AUTH_GOOGLE_SECRET="your-google-oauth-client-secret"
   GEMINI_API_KEY="your-gemini-api-key"
   # Optional overrides:
   GEMINI_MODEL="gemini-4-hydrogen"
   GEMINI_PRECHECK_MODEL="gemini-3.8-flash"
   GEMINI_PRECHECK_FALLBACK_MODEL="gemini-3.5-flash-lite"
   ALGO_RECEIVER_ADDRESS="your-algorand-testnet-receiver-address"
   NEXT_PUBLIC_ALGO_NETWORK="algorand-testnet"
   ALGO_PAYMENT_AMOUNT="100000"
   ALGO_COMPARISON_AMOUNT="50000"
   ```

3. **Initialize Prisma Client & Apply Versioned Database Migrations:**
   ```bash
   npx prisma generate
   npm run db:migrate
   ```

   > For Vercel deployments, `npm run build` automatically runs `node scripts/db-migrate.mjs && prisma generate && next build --webpack` so pending migrations in `prisma/migrations/` are applied safely before serving traffic. See [DEPLOYMENT.md](DEPLOYMENT.md) for the full schema migration workflow (`npx prisma migrate dev` → commit `prisma/migrations/` → Vercel build deploy).

4. **Run Tests, Typecheck & Build:**
   ```bash
   npm test
   npx tsc --noEmit
   npm run lint
   npm run build
   ```

5. **Start Development Server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

---

## 📁 Project Structure

```
ContractGuard/
├── prisma/
│   └── schema.prisma                  # PostgreSQL schema (Users, Workspaces, Versions, Reports, Obligations, TenderChecklist, PaymentSessions)
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── contracts/precheck/    # Free completeness + context auto-detection
│   │   │   ├── extract-text/          # Multi-file PDF/DOCX/TXT extraction + page markers
│   │   │   ├── history/               # Searchable report history
│   │   │   ├── profile/               # Business profile, privacy prefs & data deletion
│   │   │   ├── public/x402/analyze/   # x402 payment-gated analysis + recovery retries
│   │   │   ├── reports/[id]/          # Report retrieval, archiving, raw-text purge & delete
│   │   │   └── workspaces/            # Workspace CRUD, versions, compare, negotiate, tender, chat, obligations
│   │   ├── dashboard/                 # Workspace-centric KPI dashboard & deadline alerts
│   │   ├── history/                   # Reopenable report & receipt history
│   │   ├── privacy/                   # Confidentiality disclosure, retention defaults & deletion
│   │   ├── reports/[id]/              # Standalone & legacy v1 report viewer
│   │   └── workspaces/
│   │       ├── new/                   # Guided upload, redaction, context confirmation & payment wizard
│   │       └── [id]/                  # Full lifecycle Contract Workspace
│   ├── components/
│   │   ├── workspace/                 # Overview, Risks, Missing, Recommendations, Negotiation, Tender, Versions/Diff, Assistant, Obligations, Reports
│   │   ├── AppNavbar.tsx
│   │   ├── ContractAnalyzer.tsx
│   │   ├── DashboardClient.tsx
│   │   ├── HistoryClient.tsx
│   │   ├── PaywallModal.tsx
│   │   ├── PrivacyProfileClient.tsx
│   │   └── ReportViewerClient.tsx
│   └── lib/
│       ├── ai.ts                      # Gemini 4 Interactions API workflows (store: false)
│       ├── algorand.ts                # Algorand x402 verification & stateful PaymentSession recovery
│       ├── auth.ts                    # NextAuth v5 configuration
│       ├── diff.ts                    # Structural side-by-side clause diffing
│       ├── document-inspector.ts      # Scanned PDF, page gap & missing annexure checks
│       ├── exporters.ts               # Markdown, Print/PDF & RFC 5545 .ics calendar exports
│       ├── legacy-adapter.ts          # Backward-compatible v1 report normalization
│       ├── prisma.ts                  # Prisma 7 pg driver adapter client
│       ├── quote-verifier.ts          # Verbatim source quote & page verification
│       ├── redaction.ts               # Client/server PII & custom-term redaction
│       ├── risk-scoring.ts            # Explainable assessment with Critical anti-averaging floor
│       ├── types.ts                   # Domain types, 10 contract types & 22 risk categories
│       └── wallet-client.ts           # SSR-safe Pera Wallet & Algod client helpers
└── tests/
    └── platform-verification.test.ts  # Automated unit/workflow verification suite
```

---

> **Disclaimer:** ContractGuard is an informational decision-support tool and does not constitute legal advice or guarantee enforceability. Consult a qualified attorney before signing high-risk or legally binding agreements.
