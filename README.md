# ⚖️ ContractGuard — AI Contract Risk Tagger

> **Your contracts are complex. Your understanding of risk shouldn't be.**

**ContractGuard** is a full-stack web application that transforms dense, lengthy legal documents into clear, actionable risk assessments. It uses AI to extract structured insights from your contracts — hidden risks, bad clauses, and actionable alternatives — helping you sign with confidence.

Built with **Next.js**, **Google Gemini**, and **Algorand blockchain payments (x402 protocol)**.

🔗 **Live**: [http://localhost:3000](http://localhost:3000)  
📦 **GitHub**: [github.com/vkrr170/ContractGuard](https://github.com/vkrr170/ContractGuard)

---

## 🎯 Problem & Solution

### The Problem
Freelancers, small business owners, and everyday individuals are frequently forced to sign complex legal documents — NDAs, Master Service Agreements, or Government Tenders — that they don't fully understand. Hiring a lawyer for every document is prohibitively expensive and time-consuming, leaving people vulnerable to hidden risks and predatory clauses. 

### The Solution
ContractGuard democratizes access to high-quality legal analysis. Users simply upload their contracts and receive an instant, structured breakdown of risks and actionable alternatives. Every risk flagged is tied to specific clauses in the document. By leveraging Algorand micro-transactions, users only pay a tiny fraction (e.g., 0.1 ALGO) per analysis instead of expensive monthly subscriptions or hourly legal fees.

---

## 🏗️ Architecture & Technology Stack

| Layer | Technology |
|---|---|
| **Framework** | Next.js (App Router) & React |
| **Language** | TypeScript (end-to-end) |
| **AI Engine** | Google Gemini API (gemini-3.7-flash) |
| **Blockchain Payments** | Algorand SDK + Pera Wallet (x402 payment protocol) |
| **UI Components** | Premium Glassmorphic UI with Vanilla CSS |
| **Database & ORM** | SQLite via Prisma (`better-sqlite3`) |
| **Authentication** | NextAuth.js / Auth.js (Google OAuth) |
| **Document Parsing** | `pdf-parse` (PDFs) and `mammoth` (DOCX) |

---

## ⚡ Key Features

- **Instant Risk Extraction**: Gemini analyzes dense legal text to extract hidden risks, obligations, and red flags.
- **Actionable Alternatives**: Not only highlights bad clauses but suggests safer, standard alternatives to negotiate.
- **Web3 Micropayments**: Pay a fraction of a cent (e.g., 0.1 ALGO) per contract analysis via Pera Wallet — no subscriptions, no recurring fees.
- **Frictionless Onboarding**: Secure, one-click login using Google OAuth (NextAuth.js).
- **Multi-Format Support**: Supports pasting plain text or uploading raw legal documents (PDF and DOCX).
- **Premium Glassmorphic UI**: Sleek, modern, and trustworthy aesthetic for a professional legal tech experience.

---

## 🧠 The AI Risk Model

ContractGuard evaluates every document through a strict risk-assessment framework:

| Risk Level | Meaning | Example |
|---|---|---|
| **High Risk** | Predatory or non-standard clauses that strongly disadvantage the user | *"Indemnification without caps"* |
| **Medium Risk** | Ambiguous clauses or standard terms that require close attention | *"Auto-renewal with a 90-day notice period"* |
| **Low Risk** | Standard boilerplate with minimal impact | *"Standard severability clause"* |

> **Disclaimer:** ContractGuard is an AI tool designed for informational purposes and risk tagging. It does not constitute formal legal advice.

---

## 🚀 Execution Flow

ContractGuard offers a seamless, frictionless user journey from login to legal analysis. Here is the complete end-to-end flow:

---

### Step 01 — Landing Page
Users are greeted by a sleek, premium glassmorphic landing page where they can initiate the process by clicking "Get Started".

![Landing Page - Get Started](public/docs/1.png)

---

### Step 02 — Exploring Features
The landing page highlights the core value proposition and gives users the option to "Start Analyzing Free".

![Landing Page - Start Analyzing](public/docs/2.png)

---

### Step 03 — Sign In Access
Returning users or users ready to dive in can easily access the "Sign In" portal from the navigation bar.

![Landing Page - Sign In](public/docs/3..png)

---

### Step 04 — Authentication Modal
Secure and quick onboarding using Google OAuth. Users don't need to fill out lengthy registration forms to create an account.

![Authentication Modal](public/docs/4.png)

---

### Step 05 — The Dashboard (Pre-Wallet)
Once signed in, users are directed to the main analysis dashboard. Before proceeding, the system mandates connecting a Web3 wallet for micropayments.

![Dashboard - Connect Wallet](public/docs/5.png)

---

### Step 06 — Pera Wallet Integration
Clicking to connect triggers the Pera Wallet integration, presenting a secure QR code for mobile scanning or web connection.

![Pera Wallet QR](public/docs/6..png)

---

### Step 07 — Mobile Wallet Scanning
Users simply open their Pera Wallet mobile app and use the built-in scanner to scan the QR code.

![Mobile App Scanner](public/docs/7.jpeg)

---

### Step 08 — Mobile Connection Authorization
The mobile app securely requests authorization to connect to the ContractGuard application.

![Mobile App Authorization](public/docs/8.jpeg)

---

### Step 09 — Connection Success
The Pera wallet confirms that the session is successfully connected and routes the user back to the web application.

![Mobile App Success](public/docs/9.jpeg)

---

### Step 10 — Dashboard (Wallet Connected)
The web dashboard instantly reflects the active connection, displaying the user's secure Algorand wallet address.

![Dashboard - Connected](public/docs/10.png)

---

### Step 11 — Pasting Contract Text
Users have the flexible option to paste plain legal text directly into the dashboard editor for instant analysis.

![Paste Text](public/docs/11.png)

---

### Step 12 — Uploading Documents
Alternatively, users can navigate to the "Upload File" tab to drag and drop dense legal PDF or DOCX files.

![Upload Document](public/docs/12.png)

---

### Step 13 — Ready for Analysis
Once the document is uploaded and parsed locally, the user is ready to trigger the AI risk extraction.

![File Uploaded](public/docs/13.png)

---

### Step 14 — The Web3 Paywall (Algorand x402)
Clicking analyze triggers the x402 payment protocol. Users are prompted to authorize a micro-transaction (e.g., 0.1 ALGO) to unlock the LLM's capabilities.

![X402 Payment Modal](public/docs/14.png)

---

### Step 15 — Transaction Signature
The web application awaits cryptographic signature from the user's connected Pera Wallet to finalize the payment on the blockchain.

![Awaiting Signature](public/docs/15.png)

---

### Step 16 — Analysis Results & Risk Cards
Upon successful payment, the contract is sent to the Gemini AI engine. The system identifies critical risks, scores the contract, and renders color-coded risk cards with safer alternatives.

![Analysis Results](public/docs/16.png)

---

## 💼 Business Model

ContractGuard operates on a **pay-per-analysis micropayment model**:
- **No subscriptions** — users pay only when they analyze a document.
- **Affordable pricing** — micro-transactions (e.g., 0.1 ALGO) settled on-chain via Algorand.
- **x402 protocol** — leverages the HTTP-native payment standard for machine-to-machine commerce, bridging AI and Web3 seamlessly.

---

## 💻 Getting Started (Local Development)

### Prerequisites
- **Node.js** v18+
- **Algorand TestNet Wallet** (Pera Wallet recommended)
- **Google AI API Key** (Gemini access)
- **Google OAuth Credentials** (Client ID & Secret)
- TestNet ALGO for payment testing

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/vkrr170/ContractGuard.git
   cd ContractGuard
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Set up Environment Variables:**
   Create a `.env.local` file (see above prerequisites):
   ```env
   AUTH_SECRET="your-auth-secret"
   AUTH_GOOGLE_ID="your-google-oauth-client-id"
   AUTH_GOOGLE_SECRET="your-google-oauth-secret"
   GEMINI_API_KEY="your-gemini-api-key"
   ```

4. **Initialize the Database:**
   ```bash
   npx prisma generate
   npx prisma db push
   ```

5. **Start the Development Server:**
   ```bash
   npm run dev
   ```
   The app will be running at `http://localhost:3000`.

---

## 📁 Project Structure

```
ContractGuard/
├── prisma/               # Database schema & SQLite db
├── public/
│   └── docs/             # Execution flow screenshots
├── src/
│   ├── app/              # Next.js App Router pages
│   │   ├── api/          # API routes (auth, analyze, x402)
│   │   ├── auth/         # Custom authentication pages
│   │   ├── dashboard/    # Main analysis workspace
│   │   └── history/      # Past analysis history
│   ├── components/       # React UI components
│   │   └── ContractAnalyzer.tsx
│   └── lib/              # Core business logic
│       ├── ai.ts         # Gemini API integration
│       ├── algorand.ts   # Blockchain interactions
│       ├── auth.ts       # NextAuth.js configuration
│       └── prisma.ts     # Prisma client instance
├── .env.local            # Environment variables (not committed)
├── tsconfig.json         # TypeScript configuration
└── package.json          # Dependencies & scripts
```

---

## 🔑 Core Design Decisions

1. **Hybrid Web2/Web3 Authentication** — Google OAuth provides frictionless initial onboarding, while wallet connection is deferred until payment is actually required.
2. **Deterministic Risk Extraction** — The Gemini AI is strictly prompted to return structured JSON mapping to specific risk categories and alternatives.
3. **Pay-as-you-go** — Avoiding monthly subscriptions makes legal tech accessible to individuals who only occasionally sign contracts.
4. **Local Document Parsing** — PDFs and DOCX files are parsed directly to text before being sent to the AI, minimizing payload sizes and improving processing speed.

---

## 👥 Target Users

- **Freelancers & Contractors** — Reviewing Statements of Work and MSAs before taking on new clients.
- **Small Business Owners** — Evaluating vendor agreements, commercial leases, and partnership contracts.
- **Everyday Individuals** — Understanding NDAs, employment contracts, and real estate documents without expensive legal retainers.
- **Legal Professionals** — Using AI as a first-pass triage tool to speed up manual contract review.
