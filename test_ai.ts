import { config } from 'dotenv';
import { resolve } from 'path';

// Load the .env.local file FIRST before importing ai.ts
config({ path: resolve(process.cwd(), '.env.local') });

async function runTest() {
  const { analyzeContract } = await import('./src/lib/ai.js');
  
  const sampleContract = `
    This Agreement is entered into by and between Acme Corp and Contractor.
    The Contractor shall be fully liable for all damages, and there is no cap on liability.
    The Contractor must provide a bid security of $50,000, which will be forfeited if the Employer exercises absolute discretion to reject the bid.
    The Employer reserves the right to terminate this contract at any time without reason.
  `;

  console.log("Starting contract analysis with Gemini 3.7 Flash...");
  try {
    const result = await analyzeContract(sampleContract);
    console.log("Analysis Result:", JSON.stringify(result, null, 2));
  } catch (err) {
    console.error("Error during analysis:", err);
  }
}

runTest();
