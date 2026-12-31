// made by alienGraphs | Zero-token client-side live prompt completeness and density analyzer

// ===== TOKEN & DENSITY ESTIMATOR =====
export function estimateTokens(text = '') {
  const clean = String(text || '').trim();
  return clean ? Math.max(1, Math.ceil(clean.length / 4)) : 0;
}

export function evaluateLiveDensity(prompt = '') {
  const words = prompt.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const fillerCount = (
    prompt.match(/\b(actually|basically|really|just|kind of|sort of|you know|like|very|thing|stuff|maybe|okay|so yeah)\b/gi) ||
    []
  ).length;

  if (wordCount === 0) {
    return { verdict: 'empty', status: 'gray', label: 'Empty prompt', wordCount: 0, fillerCount: 0, score: 0 };
  }
  if (wordCount < 6) {
    return { verdict: 'too_short', status: 'red', label: `Too short (${wordCount}w) — forces guessing`, wordCount, fillerCount, score: 24 };
  }
  if (wordCount > 85 || fillerCount >= 5) {
    return { verdict: 'too_wordy', status: 'red', label: `Bloated (${wordCount}w) — trim to save tokens`, wordCount, fillerCount, score: 42 };
  }
  if (wordCount > 52 || fillerCount >= 3) {
    return { verdict: 'verbose', status: 'yellow', label: `Wordy (${wordCount}w) — can tighten`, wordCount, fillerCount, score: 68 };
  }
  return { verdict: 'optimal', status: 'green', label: `Concise & rich (${wordCount}w)`, wordCount, fillerCount, score: 92 };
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

  const intentHealth = !prompt.trim()
    ? 'gray'
    : density.verdict === 'too_short' || density.verdict === 'too_wordy'
      ? 'red'
      : hasAction
        ? 'green'
        : 'yellow';

  const contextHealth = hasFiles ? 'green' : /(this|that|it|the app|the code)/.test(lower) ? 'yellow' : 'gray';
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
              : 'Bloated — trim filler'
            : intentHealth === 'green'
              ? 'Clear goal'
              : 'Tighten action verb',
      detail: prompt.trim(),
      health: intentHealth,
      suggestion: 'State exact goal in 1 concise sentence.',
      tokenWeight: estimateTokens(prompt),
      enabled: intentHealth !== 'gray',
    },
    {
      id: 'node-context',
      stage: 'context',
      title: 'Context',
      summary: hasFiles ? `${files.length} snippet(s)` : contextHealth === 'yellow' ? 'Vague ref ("this/it")' : 'Missing file/context',
      detail: hasFiles ? `Attached: ${files.map((f) => f.name).join(', ')}` : '',
      health: contextHealth,
      suggestion: 'Attach target snippet or schema.',
      tokenWeight: files.reduce((sum, f) => sum + estimateTokens(f.content), 0),
      enabled: hasFiles,
    },
    {
      id: 'node-constraints',
      stage: 'constraints',
      title: 'Constraints',
      summary: hasConstraints ? 'Guardrails set' : constraintsHealth === 'red' ? 'Zero limits (high retry risk)' : 'Missing limits',
      detail: hasConstraints ? 'Explicit boundaries present.' : '',
      health: constraintsHealth,
      suggestion: 'Add edge-case limits or non-goals.',
      tokenWeight: hasConstraints ? 24 : 0,
      enabled: hasConstraints,
    },
    {
      id: 'node-tools',
      stage: 'tools',
      title: 'Scope / Tools',
      summary: hasTools ? 'Target scoped' : 'Missing file/API scope',
      detail: hasTools ? 'Specific module/API named.' : '',
      health: toolsHealth,
      suggestion: 'Name target file, function, or API.',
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
      suggestion: 'Specify diff, JSON, or short code.',
      tokenWeight: hasOutput ? 14 : 0,
      enabled: outputHealth !== 'gray',
    },
  ];

  return {
    density,
    nodes,
    rawTokens: estimateTokens(prompt) + files.reduce((sum, f) => sum + estimateTokens(f.content), 0),
  };
}
