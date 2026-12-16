export interface DiffBlock {
  kind: 'unchanged' | 'added' | 'removed' | 'modified';
  baseText?: string;
  revisedText?: string;
  index: number;
}

function splitIntoClauses(text: string): string[] {
  return (text || '')
    .split(/\n{2,}|(?=\n\s*(?:\d+\.(?:\d+\.?)*|Section\s+\d+|Article\s+\d+|Clause\s+\d+)\s+)/i)
    .map(s => s.trim())
    .filter(s => s.length > 0);
}

function normalizeClause(s: string): string {
  return s.replace(/\s+/g, ' ').trim().toLowerCase();
}

function jaccardSimilarity(a: string, b: string): number {
  const wordsA = new Set(normalizeClause(a).split(' ').filter(w => w.length > 2));
  const wordsB = new Set(normalizeClause(b).split(' ').filter(w => w.length > 2));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;
  let intersection = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) intersection += 1;
  }
  const union = wordsA.size + wordsB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function computeClauseSideBySideDiff(
  baseText: string,
  revisedText: string
): {
  blocks: DiffBlock[];
  stats: { unchanged: number; added: number; removed: number; modified: number };
} {
  const baseClauses = splitIntoClauses(baseText);
  const revClauses = splitIntoClauses(revisedText);

  const m = baseClauses.length;
  const n = revClauses.length;

  // Guard huge inputs by falling back to greedy matching above 250 blocks
  if (m * n > 62500) {
    const revNormMap = new Set(revClauses.map(normalizeClause));
    const baseNormMap = new Set(baseClauses.map(normalizeClause));
    const blocks: DiffBlock[] = [];
    let idx = 0;
    for (const bc of baseClauses) {
      if (revNormMap.has(normalizeClause(bc))) {
        blocks.push({ kind: 'unchanged', baseText: bc, revisedText: bc, index: idx++ });
      } else {
        blocks.push({ kind: 'removed', baseText: bc, index: idx++ });
      }
    }
    for (const rc of revClauses) {
      if (!baseNormMap.has(normalizeClause(rc))) {
        blocks.push({ kind: 'added', revisedText: rc, index: idx++ });
      }
    }
    return {
      blocks,
      stats: {
        unchanged: blocks.filter(b => b.kind === 'unchanged').length,
        added: blocks.filter(b => b.kind === 'added').length,
        removed: blocks.filter(b => b.kind === 'removed').length,
        modified: 0,
      },
    };
  }

  const normBase = baseClauses.map(normalizeClause);
  const normRev = revClauses.map(normalizeClause);

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (normBase[i] === normRev[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const rawOps: DiffBlock[] = [];
  let i = 0;
  let j = 0;
  let idx = 0;

  while (i < m && j < n) {
    if (normBase[i] === normRev[j]) {
      rawOps.push({ kind: 'unchanged', baseText: baseClauses[i], revisedText: revClauses[j], index: idx++ });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rawOps.push({ kind: 'removed', baseText: baseClauses[i], index: idx++ });
      i++;
    } else {
      rawOps.push({ kind: 'added', revisedText: revClauses[j], index: idx++ });
      j++;
    }
  }
  while (i < m) {
    rawOps.push({ kind: 'removed', baseText: baseClauses[i++], index: idx++ });
  }
  while (j < n) {
    rawOps.push({ kind: 'added', revisedText: revClauses[j++], index: idx++ });
  }

  // Pair adjacent removed + added blocks that share enough lexical overlap as 'modified'
  const blocks: DiffBlock[] = [];
  for (let k = 0; k < rawOps.length; k++) {
    const curr = rawOps[k];
    const next = rawOps[k + 1];
    if (
      curr.kind === 'removed' &&
      next?.kind === 'added' &&
      curr.baseText &&
      next.revisedText &&
      jaccardSimilarity(curr.baseText, next.revisedText) >= 0.25
    ) {
      blocks.push({
        kind: 'modified',
        baseText: curr.baseText,
        revisedText: next.revisedText,
        index: blocks.length,
      });
      k++;
    } else {
      blocks.push({ ...curr, index: blocks.length });
    }
  }

  return {
    blocks,
    stats: {
      unchanged: blocks.filter(b => b.kind === 'unchanged').length,
      added: blocks.filter(b => b.kind === 'added').length,
      removed: blocks.filter(b => b.kind === 'removed').length,
      modified: blocks.filter(b => b.kind === 'modified').length,
    },
  };
}
