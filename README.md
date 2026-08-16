# ⚖️ ContractGuard: AI Contract Risk Tagger

**ContractGuard** is a web-based, AI-powered legal technology application designed to analyze contracts and tender documents for commercial and legal risks. It integrates blockchain technology (Algorand) to handle micro-transaction payments for its AI services.

## 🎯 Core Purpose
The primary goal of ContractGuard is to democratize access to high-quality legal analysis. Users can upload lengthy, complex legal documents (like NDAs, Master Service Agreements, or Government Tenders) and receive an instant, structured breakdown of hidden risks, bad clauses, and actionable alternatives—all powered by state-of-the-art Large Language Models (LLMs).

## 🛠️ Technology Stack
- **Frontend Framework**: Next.js (App Router) & React
- **Styling**: Vanilla CSS (Premium Glassmorphic UI)
- **Database & ORM**: SQLite via Prisma (`better-sqlite3`)
- **Authentication**: NextAuth.js / Auth.js (Google OAuth)
- **AI Engine**: Gemini API (gemini-3.7-flash)
- **Blockchain Integration**: Algorand SDK (`algosdk`) and Pera Wallet (`@perawallet/connect`)
- **Document Parsing**: `pdf-parse` (PDFs) and `mammoth` (DOCX)

---

## 🚀 Execution Flow

ContractGuard offers a seamless, frictionless user journey from login to legal analysis. Here is the complete end-to-end flow:

### 1. Landing Page
Users are greeted by a sleek, premium glassmorphic landing page where they can initiate the process by clicking "Get Started".
![Landing Page - Get Started](public/docs/1.png)

### 2. Exploring Features
The landing page highlights the core value proposition and gives users the option to "Start Analyzing Free".
![Landing Page - Start Analyzing](public/docs/2.png)

### 3. Sign In Access
Returning users or users ready to dive in can easily access the "Sign In" portal from the navigation bar.
![Landing Page - Sign In](public/docs/3..png)

### 4. Authentication Modal
Secure and quick onboarding using Google OAuth. Users don't need to fill out lengthy registration forms to create an account.
![Authentication Modal](public/docs/4.png)

### 5. The Dashboard (Pre-Wallet)
Once signed in, users are directed to the main analysis dashboard. Before proceeding, the system mandates connecting a Web3 wallet for micropayments.
![Dashboard - Connect Wallet](public/docs/5.png)

### 6. Pera Wallet Integration
Clicking to connect triggers the Pera Wallet integration, presenting a secure QR code for mobile scanning or web connection.
![Pera Wallet QR](public/docs/6..png)

### 7. Mobile Wallet Scanning
Users simply open their Pera Wallet mobile app and use the built-in scanner to scan the QR code.
![Mobile App Scanner](public/docs/7.jpeg)

### 8. Mobile Connection Authorization
The mobile app securely requests authorization to connect to the ContractGuard application.
![Mobile App Authorization](public/docs/8.jpeg)

### 9. Connection Success
The Pera wallet confirms that the session is successfully connected and routes the user back to the web application.
![Mobile App Success](public/docs/9.jpeg)

### 10. Dashboard (Wallet Connected)
The web dashboard instantly reflects the active connection, displaying the user's secure Algorand wallet address.
![Dashboard - Connected](public/docs/10.png)

### 11. Pasting Contract Text
Users have the flexible option to paste plain legal text directly into the dashboard editor for instant analysis.
![Paste Text](public/docs/11.png)

### 12. Uploading Documents
Alternatively, users can navigate to the "Upload File" tab to drag and drop dense legal PDF or DOCX files.
![Upload Document](public/docs/12.png)

### 13. Ready for Analysis
Once the document is uploaded and parsed locally, the user is ready to trigger the AI risk extraction.
![File Uploaded](public/docs/13.png)

### 14. The Web3 Paywall (Algorand X402)
Clicking analyze triggers the X402 payment protocol. Users are prompted to authorize a micro-transaction (e.g., 0.1 ALGO) to unlock the LLM's capabilities.
![X402 Payment Modal](public/docs/14.png)

### 15. Transaction Signature
The web application awaits cryptographic signature from the user's connected Pera Wallet to finalize the payment on the blockchain.
![Awaiting Signature](public/docs/15.png)

### 16. Analysis Results & Risk Cards
Upon successful payment, the contract is sent to the Gemini AI engine. The system identifies critical risks, scores the contract, and renders color-coded risk cards with safer alternatives.
![Analysis Results](public/docs/16.png)

---

## 💻 Getting Started (Local Development)

To run ContractGuard locally, follow these steps:

### Prerequisites
- Node.js (v18+)
- Algorand TestNet Wallet (Pera Wallet)
- Gemini API Key
- Google OAuth Credentials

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
   Create a `.env.local` file and add the following:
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
   *The app will be running at `http://localhost:3000`.*
