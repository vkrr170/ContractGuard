import { GoogleGenAI, Type } from '@google/genai';


export interface ClauseRisk {
  clause: string;
  category: string;
  severity: 'high' | 'medium' | 'low';
  risk: string;
  alternative: string;
}

export interface AnalysisResult {
  overallScore: number;
  clauses: ClauseRisk[];
}

export async function analyzeContract(text: string): Promise<AnalysisResult> {
  if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not configured');
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const prompt = `You are an expert legal AI assistant specializing in contract risk analysis. Analyze the following contract text (especially tender documents) and:

1. Identify ALL risky clauses and eligibility requirements across these categories: indemnity, liability cap, termination, auto-renewal, payment terms, IP assignment, confidentiality, jurisdiction, non-compete, data protection, force majeure, eligibility, financial qualification, bid qualification, bid security, employer discretion, joint and several liability.
2. Ensure you flag critical tender risks such as:
   - Mandatory Bid Security and strict rejection rules.
   - Employer's Absolute Discretion (right to reject/cancel without reason).
   - Mandatory NDA requirements (including return/destruction of confidential info).
   - Joint and Several Liability when relying on group/holding companies for qualification.
3. For each risky clause, provide a structured analysis.
   - For 'risk', clearly explain WHY it matters legally or commercially (e.g., "Failure to satisfy this automatically disqualifies the bidder before technical evaluation"). Do not use vague statements.
   - For 'alternative', provide an actionable, practical recommendation or safer replacement clause (e.g., "Consider bidding through an eligible holding company/consortium where permitted").
4. Calculate an overall contract risk score from 0-100 (0=very safe, 100=extremely risky).

Contract Text:
"""
${text}
"""
`;

  try {
    const response = await ai.models.generateContent({
        model: 'gemini-3.7-flash',
        contents: prompt,
        config: {
            systemInstruction: 'You are an expert legal AI assistant specializing in contract risk analysis. You ONLY output raw JSON, no markdown, no conversational text.',
            temperature: 0.1,
            responseMimeType: 'application/json',
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    overallScore: {
                        type: Type.NUMBER,
                    },
                    clauses: {
                        type: Type.ARRAY,
                        items: {
                            type: Type.OBJECT,
                            properties: {
                                clause: { type: Type.STRING },
                                category: { type: Type.STRING },
                                severity: { type: Type.STRING },
                                risk: { type: Type.STRING },
                                alternative: { type: Type.STRING },
                            },
                        },
                    },
                },
            },
        }
    });

    const rawText = response.text || '{}';
    const parsed = JSON.parse(rawText);
    
    return {
      overallScore: parsed.overallScore || 0,
      clauses: Array.isArray(parsed.clauses) ? parsed.clauses : [],
    };
  } catch (error) {
      console.error("Error calling Gemini API:", error);
      throw error;
  }
}
