import type { DocumentCompletenessReport, DocumentCompletenessWarning } from './types';

export interface CompletenessMeta {
  numPages?: number;
  perPageChars?: number[];
  fileNames?: string[];
}

const REFERENCE_PATTERNS: Array<{ regex: RegExp; label: string }> = [
  { regex: /\b(Annexure|Annex)\s+([A-Z0-9]+(?:[-.][A-Z0-9]+)?)/gi, label: 'Annexure' },
  { regex: /\bSchedule\s+([A-Z0-9IVX]+(?:[-.][A-Z0-9]+)?)/gi, label: 'Schedule' },
  { regex: /\bExhibit\s+([A-Z0-9]+(?:[-.][A-Z0-9]+)?)/gi, label: 'Exhibit' },
  { regex: /\bAppendix\s+([A-Z0-9IVX]+(?:[-.][A-Z0-9]+)?)/gi, label: 'Appendix' },
  { regex: /\b(Corrigendum|Addendum)\s*(?:No\.?\s*)?([A-Z0-9-]+)?/gi, label: 'Addendum/Corrigendum' },
];

const EXTERNAL_DOC_PHRASES = [
  'statement of work',
  'master service agreement',
  'general conditions of contract',
  'special conditions of contract',
  'privacy policy',
  'data processing addendum',
  'service level agreement',
  'bill of quantities',
  'technical specification',
];

function extractHeadingMatches(text: string): Set<string> {
  const headings = new Set<string>();
  const lines = text.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.length > 0 && line.length < 110) {
      const m = line.match(
        /^(?:===.*)?(?:Annexure|Annex|Schedule|Exhibit|Appendix|Corrigendum|Addendum)\s+(?:No\.?\s*)?([A-Z0-9IVX-]+)/i
      );
      if (m) {
        headings.add(`${m[0].replace(/^===\s*/, '').toLowerCase()}`);
        headings.add(line.toLowerCase());
      }
    }
  }
  return headings;
}

export function inspectDocumentCompleteness(
  text: string,
  meta?: CompletenessMeta
): DocumentCompletenessReport {
  const trimmed = (text || '').trim();
  const warnings: DocumentCompletenessWarning[] = [];
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const charCount = trimmed.length;

  // Estimate pages either from PDF metadata or ~380 words/page
  const estimatedPages = meta?.numPages && meta.numPages > 0
    ? meta.numPages
    : Math.max(1, Math.ceil(wordCount / 380));

  const unreadablePages: number[] = [];
  if (meta?.perPageChars && meta.perPageChars.length > 0) {
    meta.perPageChars.forEach((chars, idx) => {
      if (chars < 30) {
        unreadablePages.push(idx + 1);
      }
    });
  }

  // Detect completely scanned or empty upload
  if (charCount < 50 || wordCount < 10) {
    warnings.push({
      code: 'SCANNED_OR_EMPTY',
      severity: 'blocking',
      message:
        'The uploaded document contains almost no extractable text. It may be a scanned image-only PDF, corrupted, or blank.',
      details: ['Convert scanned pages with OCR or paste the contract text directly before paying for an analysis.'],
    });
    return {
      status: 'UNREADABLE',
      canAnalyze: false,
      wordCount,
      charCount,
      estimatedPages,
      unreadablePages,
      missingPageNumbers: [],
      referencedExternalDocs: [],
      missingAnnexures: [],
      hasTablesOrSchedules: false,
      isLikelyIncomplete: true,
      warnings,
    };
  }

  if (unreadablePages.length > 0) {
    const ratio = unreadablePages.length / Math.max(1, estimatedPages);
    if (ratio >= 0.7 && charCount < 400) {
      warnings.push({
        code: 'SCANNED_OR_EMPTY',
        severity: 'blocking',
        message: `Almost all pages (${unreadablePages.length} of ${estimatedPages}) appear to be scanned images with no readable text.`,
        details: [`Pages with little or no extractable text: ${unreadablePages.join(', ')}`],
      });
      return {
        status: 'UNREADABLE',
        canAnalyze: false,
        wordCount,
        charCount,
        estimatedPages,
        unreadablePages,
        missingPageNumbers: [],
        referencedExternalDocs: [],
        missingAnnexures: [],
        hasTablesOrSchedules: false,
        isLikelyIncomplete: true,
        warnings,
      };
    }

    warnings.push({
      code: 'UNREADABLE_PAGES',
      severity: 'warning',
      message: `${unreadablePages.length} page(s) have little or no extractable text (likely scanned images, signatures, or embedded graphics).`,
      details: [`Affected pages: ${unreadablePages.join(', ')}`],
    });
  }

  // Detect explicit "Page X of Y" gaps
  const missingPageNumbers: number[] = [];
  const pageMarkers = [...trimmed.matchAll(/\bPage\s+(\d+)\s+of\s+(\d+)\b/gi)];
  if (pageMarkers.length >= 2) {
    const declaredTotal = Math.max(...pageMarkers.map(m => parseInt(m[2], 10)));
    if (declaredTotal > 1 && declaredTotal <= 300) {
      const seen = new Set(pageMarkers.map(m => parseInt(m[1], 10)));
      for (let p = 1; p <= declaredTotal; p++) {
        if (!seen.has(p)) missingPageNumbers.push(p);
      }
      if (missingPageNumbers.length > 0 && missingPageNumbers.length < declaredTotal) {
        warnings.push({
          code: 'PAGE_NUMBER_GAP',
          severity: 'warning',
          message: `Document footers declare ${declaredTotal} pages, but ${missingPageNumbers.length} page(s) were not detected in the extracted text.`,
          details: [`Missing footer page numbers: ${missingPageNumbers.slice(0, 15).join(', ')}`],
        });
      }
    }
  }

  // Detect dangling annexure / schedule references
  const headingMatches = extractHeadingMatches(trimmed);
  const missingAnnexuresSet = new Set<string>();
  const referencedSet = new Set<string>();

  for (const { regex, label } of REFERENCE_PATTERNS) {
    const matches = [...trimmed.matchAll(regex)];
    for (const m of matches) {
      const refId = (m[2] || m[1] || '').trim();
      const normalizedRef = refId ? `${m[1] || label} ${refId}`.trim() : (m[1] || label);
      referencedSet.add(normalizedRef);

      const lowerRef = normalizedRef.toLowerCase();
      // Check if a standalone section heading exists for that reference
      const hasSectionHeading = [...headingMatches].some(h => h.includes(lowerRef));
      const occurrences = trimmed.toLowerCase().split(lowerRef).length - 1;
      if (!hasSectionHeading && occurrences <= 3) {
        missingAnnexuresSet.add(normalizedRef);
      }
    }
  }

  const lowerText = trimmed.toLowerCase();
  for (const phrase of EXTERNAL_DOC_PHRASES) {
    if (
      (lowerText.includes(`incorporated by reference`) ||
        lowerText.includes(`attached hereto`) ||
        lowerText.includes(`set out in the`) ||
        lowerText.includes(`pursuant to the`)) &&
      lowerText.includes(phrase)
    ) {
      referencedSet.add(phrase.replace(/\b\w/g, c => c.toUpperCase()));
    }
  }

  const missingAnnexures = [...missingAnnexuresSet].slice(0, 12);
  const referencedExternalDocs = [...referencedSet].slice(0, 15);

  if (missingAnnexures.length > 0) {
    warnings.push({
      code: 'MISSING_ANNEXURE_OR_SCHEDULE',
      severity: 'warning',
      message: `The document references ${missingAnnexures.length} schedule/annexure section(s) that do not appear as standalone sections in the uploaded text.`,
      details: missingAnnexures,
    });
  }

  // Detect tables or schedules (tab/pipe/columnar numbers)
  const hasTablesOrSchedules =
    /\|.+\|/.test(trimmed) ||
    /\t/.test(trimmed) ||
    /(?:Sl\.?\s*No\.|Item\s+No\.|Unit\s+Price|Milestones?|Deliverable\s+Schedule|Payment\s+Schedule)/i.test(
      trimmed
    );
  if (hasTablesOrSchedules) {
    warnings.push({
      code: 'TABLES_DETECTED',
      severity: 'info',
      message:
        'Tables, rate schedules, or structured milestones were detected. Verify extracted numeric values against the original layout.',
    });
  }

  // Detect likely incomplete / truncated contract
  const endsCleanly = /[.)"'\]]\s*$|witness whereof|signature|signed|authorized signatory|date:/i.test(
    trimmed.slice(-400)
  );
  const isVeryShort = wordCount < 120;
  const isLikelyIncomplete = isVeryShort || !endsCleanly;

  if (isVeryShort) {
    warnings.push({
      code: 'SHORT_CONTENT',
      severity: 'warning',
      message: `Only ${wordCount} words were provided. Short excerpts may lack definitions, liability caps, and termination clauses.`,
    });
  } else if (!endsCleanly) {
    warnings.push({
      code: 'INCOMPLETE_AGREEMENT',
      severity: 'warning',
      message:
        'The text appears truncated or lacks a standard closing/signature section. Check that all pages were included.',
    });
  }

  const hasWarning = warnings.some(w => w.severity === 'warning' || w.severity === 'blocking');

  return {
    status: hasWarning ? 'PARTIAL_WARNINGS' : 'COMPLETE',
    canAnalyze: true,
    wordCount,
    charCount,
    estimatedPages,
    unreadablePages,
    missingPageNumbers,
    referencedExternalDocs,
    missingAnnexures,
    hasTablesOrSchedules,
    isLikelyIncomplete,
    warnings,
  };
}
