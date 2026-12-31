// made by alienGraphs | Zero-token live prompt completeness, density, and strict compression engine

const FILLER_REGEX =
  /\b(okay|so yeah|actually|basically|really|just|kind of|sort of|you know|like|very|pretty much|literally|stuff|things|maybe|um|uh)\b/gi;

// ===== TOKEN & COMPRESSION HELPERS =====
export function estimateTokens(text = '') {
  const clean = String(text || '').trim();
  return clean ? Math.max(1, Math.ceil(clean.length / 4)) : 0;
}

export function compressPromptLocally(prompt = '') {
  const original = String(prompt || '').trim();
  if (!original) return '';

  let tightened = original
    .replace(/^(intent|context|constraints|tools|output)\s*:\s*/gim, '')
    .replace(FILLER_REGEX, ' ')
    .replace(/\b(i want this app to|i want to|please can you|could you please)\b/gi, '')
    .replace(/\s*,\s*,+/g, ',')
    .replace(/\s+/g, ' ')
    .replace(/^\s*[,.;:-]+\s*/, '')
    .trim();

  const words = tightened.split(/\s+/).filter(Boolean);
  if (words.length > 38) {
    tightened = `${words.slice(0, 34).join(' ').replace(/[,;:-]+$/, '')}.`;
  }
  if (tightened) {
    tightened = tightened[0].toUpperCase() + tightened.slice(1);
  }

  const origWords = original.split(/\s+/).filter(Boolean).length;
  const nextWords = tightened.split(/\s+/).filter(Boolean).length;
  if (!tightened || nextWords >= origWords || estimateTokens(tightened) >= estimateTokens(original)) {
    return original;
  }
  return tightened;
}

export function evaluateLiveDensity(prompt = '') {
  const words = prompt.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const fillerCount = (prompt.match(FILLER_REGEX) || []).length;

  if (wordCount === 0) {
    return { verdict: 'empty', status: 'gray', label: 'Empty prompt', wordCount: 0, fillerCount: 0, score: 0 };
  }
  if (wordCount < 6) {
    return { verdict: 'too_short', status: 'red', label: `Too short (${wordCount}w) — forces guessing`, wordCount, fillerCount, score: 24 };
  }
  if (wordCount > 85 || fillerCount >= 5) {
    return { verdict: 'too_wordy', status: 'red', label: `Bloated (${wordCount}w) — tap Compress`, wordCount, fillerCount, score: 42 };
  }
  if (wordCount > 48 || fillerCount >= 3) {
    return { verdict: 'verbose', status: 'yellow', label: `Wordy (${wordCount}w) — can tighten`, wordCount, fillerCount, score: 68 };
  }
  return { verdict: 'optimal', status: 'green', label: `Concise & rich (${wordCount}w)`, wordCount, fillerCount, score: 94 };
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

  const localCompressed = compressPromptLocally(prompt);
  const canCompress = localCompressed !== prompt.trim() && density.status !== 'green';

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
              : 'Bloated — tap Compress'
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
      title: 'Limits',
      summary: hasConstraints ? 'Guardrails set' : constraintsHealth === 'red' ? 'Zero limits (retry risk)' : 'Missing limits',
      detail: hasConstraints ? 'Explicit boundaries present.' : '',
      health: constraintsHealth,
      suggestion: 'Add edge-case limits or non-goals.',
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
    compressedPrompt: canCompress ? localCompressed : '',
    canCompress,
    rawTokens: estimateTokens(prompt) + files.reduce((sum, f) => sum + estimateTokens(f.content), 0),
  };
}
