import type { QuoteVerification, RiskFinding } from './types';

function normalizeForMatch(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\[Page\s+\d+\]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function findPageHintAtOffset(sourceText: string, charIndex: number): number | undefined {
  if (charIndex < 0) return undefined;
  const prefix = sourceText.slice(0, charIndex);
  const matches = [...prefix.matchAll(/\[Page\s+(\d+)\]/gi)];
  if (matches.length === 0) return undefined;
  const last = matches[matches.length - 1];
  const n = parseInt(last[1], 10);
  return Number.isFinite(n) ? n : undefined;
}

export function verifyQuoteAgainstSource(
  quote: string,
  sourceText: string
): QuoteVerification {
  const cleanQuote = (quote || '').trim();
  const cleanSource = sourceText || '';

  if (!cleanQuote || cleanQuote.length < 8) {
    return {
      verified: false,
      matchType: 'unverified',
      note: 'No verifiable clause quotation was returned.',
    };
  }

  // 1. Direct exact substring match
  const exactIdx = cleanSource.indexOf(cleanQuote);
  if (exactIdx !== -1) {
    return {
      verified: true,
      matchType: 'exact',
      pageHint: findPageHintAtOffset(cleanSource, exactIdx),
    };
  }

  // 2. Normalized substring match (handles smart quotes, hyphen variants, line breaks)
  const normSource = normalizeForMatch(cleanSource);
  const normQuote = normalizeForMatch(cleanQuote);
  if (normQuote.length >= 12) {
    const normIdx = normSource.indexOf(normQuote);
    if (normIdx !== -1) {
      // Approximate original offset for page hint lookup
      const approxOriginalIdx = Math.floor((normIdx / Math.max(1, normSource.length)) * cleanSource.length);
      return {
        verified: true,
        matchType: 'normalized',
        pageHint: findPageHintAtOffset(cleanSource, approxOriginalIdx),
      };
    }

    // 3. Anchor prefix+suffix check (when AI inserts "[...]" ellipsis or minor OCR gaps)
    const tokens = normQuote.split(' ').filter(t => t.length > 2);
    if (tokens.length >= 6) {
      const head = tokens.slice(0, 4).join(' ');
      const tail = tokens.slice(-4).join(' ');
      const headIdx = normSource.indexOf(head);
      if (headIdx !== -1) {
        const windowEnd = Math.min(normSource.length, headIdx + normQuote.length + 200);
        if (normSource.slice(headIdx, windowEnd).includes(tail)) {
          const approxOriginalIdx = Math.floor((headIdx / Math.max(1, normSource.length)) * cleanSource.length);
          return {
            verified: true,
            matchType: 'normalized',
            pageHint: findPageHintAtOffset(cleanSource, approxOriginalIdx),
            note: 'Matched clause excerpt with minor formatting differences.',
          };
        }
      }
    }
  }

  return {
    verified: false,
    matchType: 'unverified',
    note: 'Quoted text could not be matched verbatim in the uploaded document; verify manually against source.',
  };
}

export function enforceEvidenceIntegrity(
  findings: RiskFinding[],
  sourceText: string
): RiskFinding[] {
  return findings.map(finding => {
    const verification = verifyQuoteAgainstSource(finding.exactClause, sourceText);
    const updatedPageRef =
      finding.pageReference && finding.pageReference !== 'Not specified'
        ? finding.pageReference
        : verification.pageHint
          ? `Page ${verification.pageHint}`
          : 'Not specified';

    if (!verification.verified) {
      return {
        ...finding,
        pageReference: updatedPageRef,
        confidence: 'low',
        quoteVerification: verification,
      };
    }

    return {
      ...finding,
      pageReference: updatedPageRef,
      quoteVerification: verification,
    };
  });
}
