// made by alienGraphs | Zero-token live prompt completeness, dynamic Prompt Score, and executable fix builder

const FILLER_REGEX =
  /\b(okay|so yeah|actually|basically|really|just|kind of|sort of|you know|like|very|pretty much|literally|stuff|things|maybe|um|uh)\b/gi;

const STAGE_WEIGHTS = {
  intent: 30,
  context: 20,
  constraints: 20,
  tools: 15,
  output: 15,
};

const HEALTH_MULTIPLIER = {
  green: 1,
  yellow: 0.55,
  red: 0.25,
  gray: 0,
};

// ===== TOKEN & DYNAMIC SCORE CALCULATOR =====
export function estimateTokens(text = '') {
  const clean = String(text || '').trim();
  return clean ? Math.max(1, Math.ceil(clean.length / 4)) : 0;
}

export function getNodePointContribution(node) {
  if (!node || !node.enabled) return 0;
  const maxPts = STAGE_WEIGHTS[node.stage] || 15;
  const mult = HEALTH_MULTIPLIER[node.health] ?? 0;
  return Math.round(maxPts * mult);
}

export function computePromptScore(nodes = [], density = null) {
  const basePoints = nodes.reduce((sum, node) => sum + getNodePointContribution(node), 0);
  let penalty = 0;
  if (density?.verdict === 'too_wordy') penalty = 16;
  else if (density?.verdict === 'verbose') penalty = 8;
  else if (density?.verdict === 'too_short') penalty = 14;

  const score = Math.max(0, Math.min(100, basePoints - penalty));
  const status = score >= 75 ? 'green' : score >= 45 ? 'yellow' : score > 0 ? 'red' : 'gray';
  const activeTokens = nodes.reduce((sum, n) => sum + (n.enabled ? Number(n.tokenWeight) || 0 : 0), 0);
  const enabledCount = nodes.filter((n) => n.enabled).length;

  return { score, status, activeTokens, enabledCount, totalBlocks: nodes.length };
}

export function evaluateLiveDensity(prompt = '') {
  const words = prompt.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const fillerCount = (prompt.match(FILLER_REGEX) || []).length;

  if (wordCount === 0) {
    return { verdict: 'empty', status: 'gray', label: 'Empty prompt', wordCount: 0, fillerCount: 0 };
  }
  if (wordCount < 6) {
    return { verdict: 'too_short', status: 'red', label: `Too short (${wordCount}w)`, wordCount, fillerCount };
  }
  if (wordCount > 85 || fillerCount >= 5) {
    return { verdict: 'too_wordy', status: 'red', label: `Wordy (${wordCount}w)`, wordCount, fillerCount };
  }
  if (wordCount > 48 || fillerCount >= 3) {
    return { verdict: 'verbose', status: 'yellow', label: `Can tighten (${wordCount}w)`, wordCount, fillerCount };
  }
  return { verdict: 'optimal', status: 'green', label: `Concise (${wordCount}w)`, wordCount, fillerCount };
}

// ===== 0-TOKEN LIVE CIRCUIT CHECK =====
export function runLiveHeuristic(prompt = '', files = []) {
  const lower = prompt.toLowerCase();
  const density = evaluateLiveDensity(prompt);
  const hasFiles = files.length > 0;
  const hasAction = /(fix|build|add|create|refactor|optimize|design|write|implement|analyze|visual|convert|debug|make|show)/.test(lower);
  const hasConstraints = /(must|without|only|limit|timeout|mobile|strict|error|type|safe|edge|under|max|concise|zero|no )/.test(lower);
  const hasTools = /(api|fetch|file|sql|test|hook|middleware|retry|diff|endpoint|component|svg|cloud|mcp|tab|function)/.test(lower);
  const hasOutput = /(json|diff|table|graph|svg|component|code|function|return|ui|tab|card|list)/.test(lower);

  const unusedFile = files.find((f) => {
    const stem = f.name.replace(/\.[^.]+$/, '').split('/').pop().toLowerCase();
    return stem.length > 3 && !lower.includes(stem) && !/(auth|jwt|session|token|middleware|login)/.test(lower) && /session|auth/.test(stem);
  });

  const intentHealth = !prompt.trim()
    ? 'gray'
    : density.verdict === 'too_short' || density.verdict === 'too_wordy'
      ? 'red'
      : hasAction
        ? 'green'
        : 'yellow';

  const contextHealth = unusedFile
    ? 'yellow'
    : hasFiles
      ? 'green'
      : /(this|that|it|the app|the code)/.test(lower)
        ? 'yellow'
        : 'gray';

  const constraintsHealth = hasConstraints ? 'green' : density.verdict === 'too_short' ? 'red' : 'gray';
  const toolsHealth = hasTools ? 'green' : 'gray';
  const outputHealth = !prompt.trim() ? 'gray' : hasOutput ? 'green' : 'yellow';

  const nodes = [
    {
      id: 'node-intent',
      stage: 'intent',
      title: 'Goal',
      summary:
        intentHealth === 'gray'
          ? 'Missing goal'
          : intentHealth === 'red'
            ? density.verdict === 'too_short'
              ? 'Too vague (2-5 words)'
              : 'Wordy — tap Rephrase'
            : intentHealth === 'green'
              ? 'Clear goal'
              : 'Tighten action verb',
      detail: prompt.trim(),
      health: intentHealth,
      suggestion:
        density.verdict === 'too_wordy'
          ? 'Use Helium Rephrase to keep meaning in fewer tokens.'
          : 'Clarify exact target change and success condition.',
      fixAction:
        density.verdict === 'too_wordy'
          ? { type: 'rephrase', text: '' }
          : { type: 'append_clause', text: 'Specify exact expected behavior and error handling.' },
      tokenWeight: estimateTokens(prompt),
      enabled: intentHealth !== 'gray',
    },
    {
      id: 'node-context',
      stage: 'context',
      title: 'Context',
      summary: unusedFile
        ? `${unusedFile.name} looks unused`
        : hasFiles
          ? `${files.length} file(s)`
          : contextHealth === 'yellow'
            ? 'Vague ref ("this/it")'
            : 'Missing file/context',
      detail: unusedFile
        ? `${unusedFile.name} is attached but never mentioned in the prompt.`
        : hasFiles
          ? `Attached: ${files.map((f) => f.name).join(', ')}`
          : '',
      health: contextHealth,
      suggestion: unusedFile
        ? `Remove unused ${unusedFile.name} to save tokens.`
        : 'Attach target file snippet or schema.',
      fixAction: unusedFile
        ? { type: 'remove_file', targetFileId: unusedFile.id, targetFileName: unusedFile.name }
        : { type: 'open_file_modal', text: '' },
      tokenWeight: files.reduce((sum, f) => sum + estimateTokens(f.content), 0),
      enabled: hasFiles,
    },
    {
      id: 'node-constraints',
      stage: 'constraints',
      title: 'Limits',
      summary: hasConstraints ? 'Guardrails set' : constraintsHealth === 'red' ? 'Zero limits (retry risk)' : 'Missing limits',
      detail: hasConstraints ? 'Explicit boundaries present.' : '',
      health: constraintsHealth,
      suggestion: 'Add edge-case guardrails and minimal-diff limit.',
      fixAction: {
        type: 'append_clause',
        text: 'Handle empty/invalid inputs cleanly with minimal diff and no breaking changes.',
      },
      tokenWeight: hasConstraints ? 22 : 0,
      enabled: hasConstraints,
    },
    {
      id: 'node-tools',
      stage: 'tools',
      title: 'Scope',
      summary: hasTools ? 'Target scoped' : 'Missing file/API scope',
      detail: hasTools ? 'Specific module/API named.' : '',
      health: toolsHealth,
      suggestion: 'Scope edits to a specific function or endpoint.',
      fixAction: {
        type: 'append_clause',
        text: 'Limit edits to the target handler/module and preserve existing exports.',
      },
      tokenWeight: hasTools ? 18 : 0,
      enabled: hasTools,
    },
    {
      id: 'node-output',
      stage: 'output',
      title: 'Output',
      summary: outputHealth === 'green' ? 'Format defined' : outputHealth === 'gray' ? 'Missing format' : 'Format unspecified',
      detail: hasOutput ? 'Structured output requested.' : '',
      health: outputHealth,
      suggestion: 'Request a concise code diff without filler text.',
      fixAction: {
        type: 'append_clause',
        text: 'Return only the concise code diff without filler explanation.',
      },
      tokenWeight: hasOutput ? 14 : 0,
      enabled: outputHealth !== 'gray',
    },
  ];

  const promptScore = computePromptScore(nodes, density);
  return {
    density,
    nodes,
    promptScore,
    rawTokens: estimateTokens(prompt) + files.reduce((sum, f) => sum + estimateTokens(f.content), 0),
  };
}
