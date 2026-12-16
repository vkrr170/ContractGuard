export interface RedactionCustomTerm {
  term: string;
  replacement?: string;
}

export interface RedactionOptions {
  redactEmails?: boolean;
  redactPhones?: boolean;
  redactTaxAndGovIds?: boolean;
  redactBankDetails?: boolean;
  customTerms?: RedactionCustomTerm[];
}

export interface RedactionResult {
  redactedText: string;
  totalReplacements: number;
  breakdown: Record<string, number>;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function previewAndRedactText(
  text: string,
  options: RedactionOptions
): RedactionResult {
  let result = text || '';
  const breakdown: Record<string, number> = {};
  let totalReplacements = 0;

  const replaceCount = (
    regex: RegExp,
    replacement: string,
    bucket: string
  ) => {
    let count = 0;
    result = result.replace(regex, () => {
      count += 1;
      return replacement;
    });
    if (count > 0) {
      breakdown[bucket] = (breakdown[bucket] || 0) + count;
      totalReplacements += count;
    }
  };

  if (options.redactEmails) {
    replaceCount(
      /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      '[REDACTED_EMAIL]',
      'Emails'
    );
  }

  if (options.redactPhones) {
    replaceCount(
      /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{4}\b/g,
      '[REDACTED_PHONE]',
      'Phone Numbers'
    );
  }

  if (options.redactTaxAndGovIds) {
    // SSN / EIN / Indian PAN / GSTIN
    replaceCount(
      /\b(?:\d{3}-\d{2}-\d{4}|\d{2}-\d{7}|[A-Z]{5}\d{4}[A-Z]|\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])\b/g,
      '[REDACTED_ID]',
      'Tax / Gov IDs'
    );
  }

  if (options.redactBankDetails) {
    // IBAN, IFSC, or labeled account/routing numbers
    replaceCount(
      /\b(?:[A-Z]{2}\d{2}[A-Z0-9]{11,26}|[A-Z]{4}0[A-Z0-9]{6})\b/g,
      '[REDACTED_BANK_CODE]',
      'Bank Codes'
    );
    replaceCount(
      /(?:Account\s*(?:No\.?|Number)|Routing\s*(?:No\.?|Number)|A\/C\s*No\.?)[\s:#-]*[A-Z0-9-]{6,22}/gi,
      '[REDACTED_ACCOUNT_NUMBER]',
      'Bank Accounts'
    );
  }

  if (options.customTerms && options.customTerms.length > 0) {
    options.customTerms.forEach((item, idx) => {
      const cleanTerm = item.term.trim();
      if (cleanTerm.length < 2) return;
      const replacement = item.replacement?.trim() || `[REDACTED_TERM_${idx + 1}]`;
      const regex = new RegExp(escapeRegExp(cleanTerm), 'gi');
      replaceCount(regex, replacement, 'Custom Terms');
    });
  }

  return {
    redactedText: result,
    totalReplacements,
    breakdown,
  };
}
