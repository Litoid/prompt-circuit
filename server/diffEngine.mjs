// made by alienGraphs | Line-level LCS code diff engine and token-waste savings calculator

// ===== LCS LINE DIFF =====
export function computeLineDiff(beforeText = '', afterText = '') {
  const a = normalizeLines(beforeText);
  const b = normalizeLines(afterText);
  const m = a.length;
  const n = b.length;

  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const lines = [];
  let i = 0;
  let j = 0;
  let addedCount = 0;
  let removedCount = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ type: 'equal', oldLine: i + 1, newLine: j + 1, text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'removed', oldLine: i + 1, newLine: null, text: a[i] });
      removedCount += 1;
      i += 1;
    } else {
      lines.push({ type: 'added', oldLine: null, newLine: j + 1, text: b[j] });
      addedCount += 1;
      j += 1;
    }
  }

  while (i < m) {
    lines.push({ type: 'removed', oldLine: i + 1, newLine: null, text: a[i] });
    removedCount += 1;
    i += 1;
  }
  while (j < n) {
    lines.push({ type: 'added', oldLine: null, newLine: j + 1, text: b[j] });
    addedCount += 1;
    j += 1;
  }

  const totalChanged = addedCount + removedCount;
  const denom = Math.max(1, m + n);

  return {
    lines,
    stats: {
      addedCount,
      removedCount,
      unchangedCount: lines.length - totalChanged,
      changedPercent: Math.min(100, Math.round((totalChanged / denom) * 100)),
    },
  };
}

function normalizeLines(text) {
  if (!text || !text.trim()) return [];
  return text.replace(/\r\n/g, '\n').split('\n');
}

// ===== TOKEN SAVINGS TELEMETRY =====
export function estimateTextTokens(text = '') {
  const cleaned = String(text || '').trim();
  if (!cleaned) return 0;
  return Math.max(1, Math.ceil(cleaned.length / 4));
}

export function computeTokenTelemetry({
  inputTokens,
  outputTokens,
  nodes = [],
  baselineTokens = 0,
}) {
  const safeInput = Math.max(0, Number(inputTokens) || 0);
  const safeOutput = Math.max(0, Number(outputTokens) || 0);
  const totalTokens = safeInput + safeOutput;

  const weakOrMissingCount = nodes.filter(
    (node) => ['weak', 'missing', 'yellow', 'red', 'gray'].includes(node.health)
  ).length;
  const bypassedCount = nodes.filter((node) => !node.enabled).length;
  const activeCount = nodes.filter((node) => node.enabled).length;

  // Blind prompting typically triggers 2-3 full context+output retries when constraints/context are vague.
  const estimatedBlindRetries = Math.min(4, 1 + Math.max(1, weakOrMissingCount));
  const blindRetryCost = Math.round(
    (safeInput + Math.max(safeOutput, 180)) * (1 + estimatedBlindRetries * 0.72)
  );
  const savedTokens = Math.max(0, blindRetryCost - totalTokens);
  const savingsPercent =
    blindRetryCost > 0 ? Math.min(82, Math.round((savedTokens / blindRetryCost) * 100)) : 0;

  return {
    inputTokens: safeInput,
    outputTokens: safeOutput,
    totalTokens,
    baselineDelta: baselineTokens > 0 ? totalTokens - baselineTokens : 0,
    estimatedBlindTokens: blindRetryCost,
    estimatedSavedTokens: savedTokens,
    savingsPercent,
    estimatedRetriesAvoided: estimatedBlindRetries,
    activeNodes: activeCount,
    bypassedNodes: bypassedCount,
  };
}
