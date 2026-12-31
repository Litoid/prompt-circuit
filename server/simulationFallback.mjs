// made by alienGraphs | Deterministic preview fallback with executable fix actions, rephrase, and mind-flow graph

import { estimateTextTokens } from './diffEngine.mjs';

// ===== PROMPT REPHRASER & COMPILER =====
const FILLER_REGEX =
  /\b(okay|so yeah|actually|basically|really|just|kind of|sort of|you know|like|very|pretty much|literally|stuff|things|maybe|um|uh|here's the idea)\b/gi;

export function rephrasePromptFallback(prompt = '') {
  const original = String(prompt || '').trim();
  if (!original) return '';

  const cleaned = original
    .replace(/^(intent|context|constraints|tools|output)\s*:\s*/gim, '')
    .replace(FILLER_REGEX, ' ')
    .replace(/\b(lets make|let's make|i want this app to|i want to|please can you|could you please)\b/gi, 'Build')
    .replace(/\s*,\s*,+/g, ',')
    .replace(/\s+/g, ' ')
    .replace(/^\s*[,.;:-]+\s*/, '')
    .trim();

  if (!cleaned) return original;
  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // Preserve essence across first 2 information-dense sentences without mid-word truncation
  const compact = sentences.slice(0, 2).join(' ');
  const formatted = compact ? compact[0].toUpperCase() + compact.slice(1) : original;
  return estimateTextTokens(formatted) < estimateTextTokens(original) ? formatted : original;
}

export function compilePromptFromCircuit({ prompt, files = [], activeNodes = [] }) {
  const base = String(prompt || '').trim();
  const fileLine =
    files.length && activeNodes.some((n) => n.stage === 'context' && n.enabled)
      ? `\nFiles: ${files.map((f) => f.name).join(', ')}`
      : '';
  return `${base}${fileLine}`.trim();
}

// ===== CONCISENESS & SIGNAL ANALYZER =====
export function evaluateSignalDensity(prompt = '') {
  const words = prompt.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const fillerCount = (prompt.match(FILLER_REGEX) || []).length;

  if (wordCount === 0) {
    return { verdict: 'empty', status: 'gray', label: 'Empty prompt', wordCount: 0, fillerCount: 0, score: 0 };
  }
  if (wordCount < 6) {
    return {
      verdict: 'too_short',
      status: 'red',
      label: `Too short (${wordCount}w)`,
      wordCount,
      fillerCount,
      score: 26,
    };
  }
  if (wordCount > 85 || fillerCount >= 5) {
    return {
      verdict: 'too_wordy',
      status: 'red',
      label: `Wordy (${wordCount}w) — try Rephrase`,
      wordCount,
      fillerCount,
      score: 42,
    };
  }
  if (wordCount > 48 || fillerCount >= 3) {
    return {
      verdict: 'verbose',
      status: 'yellow',
      label: `Can tighten (${wordCount}w)`,
      wordCount,
      fillerCount,
      score: 68,
    };
  }
  return {
    verdict: 'optimal',
    status: 'green',
    label: `Concise & rich (${wordCount}w)`,
    wordCount,
    fillerCount,
    score: 94,
  };
}

// ===== SIMULATION ANALYSIS WITH EXECUTABLE FIX ACTIONS =====
export function buildSimulationAnalysis({ prompt, files, defaultModel, thinkingLevel = 'low' }) {
  const lower = prompt.toLowerCase();
  const density = evaluateSignalDensity(prompt);
  const hasFiles = files.length > 0;
  const hasAction = /(fix|build|add|create|refactor|optimize|design|write|implement|analyze|visual|convert|debug|make|show)/.test(lower);
  const hasConstraints = /(must|without|only|limit|timeout|mobile|strict|error|type|safe|edge|under|max|concise|zero|no )/.test(lower);
  const hasTools = /(api|fetch|file|sql|test|hook|middleware|retry|diff|endpoint|component|svg|cloud|mcp|tab|function)/.test(lower);
  const hasOutputFormat = /(json|diff|table|graph|svg|component|code|function|return|ui|tab|card|list)/.test(lower);
  const fileNames = files.map((f) => f.name).join(', ');

  // Detect obviously unrelated attached file (e.g. requireSession.ts attached to a non-auth prompt)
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

  const constraintsHealth = hasConstraints ? 'green' : density.wordCount < 6 ? 'red' : 'gray';
  const toolsHealth = hasTools ? 'green' : 'gray';
  const outputHealth = hasOutputFormat ? 'green' : 'yellow';

  const nodes = [
    {
      id: 'node-intent',
      stage: 'intent',
      title: 'Goal',
      summary:
        intentHealth === 'red'
          ? density.verdict === 'too_short'
            ? 'Too vague (2-5 words)'
            : `Wordy (${density.wordCount}w) — rephrase`
          : intentHealth === 'green'
            ? 'Clear goal'
            : 'Clarify exact action',
      detail: prompt.trim(),
      health: intentHealth,
      suggestion:
        density.verdict === 'too_wordy'
          ? 'Rephrase to keep full meaning in fewer tokens.'
          : 'Clarify target outcome and success criteria.',
      fixAction:
        density.verdict === 'too_wordy'
          ? { type: 'rephrase', text: '' }
          : { type: 'append_clause', text: 'Specify the exact behavior change and expected result.' },
      tokenWeight: Math.max(6, estimateTextTokens(prompt)),
      enabled: true,
    },
    {
      id: 'node-context',
      stage: 'context',
      title: 'Context',
      summary: unusedFile
        ? `${unusedFile.name} looks unrelated`
        : hasFiles
          ? `${files.length} file(s): ${fileNames}`
          : 'Missing file snippet',
      detail: unusedFile
        ? `${unusedFile.name} is attached but not referenced by the prompt.`
        : hasFiles
          ? `Grounded in ${fileNames}.`
          : 'Attach target snippet or schema so AI grounds symbols.',
      health: contextHealth,
      suggestion: unusedFile
        ? `Remove unrelated ${unusedFile.name} to save tokens.`
        : 'Attach target file snippet or name the exact module.',
      fixAction: unusedFile
        ? { type: 'remove_file', targetFileId: unusedFile.id, targetFileName: unusedFile.name }
        : { type: 'open_file_modal', text: '' },
      tokenWeight: hasFiles ? files.reduce((acc, f) => acc + estimateTextTokens(f.content), 8) : 0,
      enabled: hasFiles,
    },
    {
      id: 'node-constraints',
      stage: 'constraints',
      title: 'Limits',
      summary: hasConstraints ? 'Guardrails set' : 'Missing limits',
      detail: hasConstraints ? 'Strict edge cases and minimal diff.' : 'No explicit boundaries or failure handling.',
      health: constraintsHealth,
      suggestion: 'Add edge-case guardrails and minimal-diff limit.',
      fixAction: {
        type: 'append_clause',
        text: 'Handle invalid/empty inputs cleanly with minimal diff and no breaking changes.',
      },
      tokenWeight: hasConstraints ? 22 : 0,
      enabled: hasConstraints,
    },
    {
      id: 'node-tools',
      stage: 'tools',
      title: 'Scope',
      summary: hasTools ? 'Target scoped' : 'Missing module/API scope',
      detail: hasTools ? 'Modify only named functions/endpoints.' : 'Target file, function, or API boundary not named.',
      health: toolsHealth,
      suggestion: 'Scope changes to one concrete function or endpoint.',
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
      summary: hasOutputFormat ? 'Format set' : 'Format unspecified',
      detail: hasOutputFormat ? 'Concise structured output.' : 'No output format specified — risks verbose prose.',
      health: outputHealth,
      suggestion: 'Request a concise code diff without filler prose.',
      fixAction: {
        type: 'append_clause',
        text: 'Return only the concise code diff without filler explanation.',
      },
      tokenWeight: hasOutputFormat ? 14 : 0,
      enabled: true,
    },
  ];

  const rawPromptTokens =
    estimateTextTokens(prompt) + files.reduce((s, f) => s + estimateTextTokens(f.content), 0);

  return {
    runtimeMode: 'simulation',
    model: `${defaultModel} (preview)`,
    thinkingLevel,
    optimizationNote: 'Pre-flight analysis ready.',
    density,
    nodes,
    rawPromptTokens,
    usage: { inputTokens: rawPromptTokens + 24, outputTokens: 110 },
  };
}

// ===== SIMULATION REPHRASE =====
export function buildSimulationRephrase({ prompt, defaultModel }) {
  const beforeTokens = estimateTextTokens(prompt);
  const rephrasedPrompt = rephrasePromptFallback(prompt);
  const afterTokens = estimateTextTokens(rephrasedPrompt);
  const savedTokens = Math.max(0, beforeTokens - afterTokens);
  const savedPercent = beforeTokens > 0 ? Math.round((savedTokens / beforeTokens) * 100) : 0;

  return {
    runtimeMode: 'simulation',
    model: `${defaultModel} (preview)`,
    thinkingLevel: 'minimal',
    rephrasedPrompt,
    beforeTokens,
    afterTokens,
    savedTokens,
    savedPercent,
    summary:
      savedTokens > 0
        ? `Trimmed filler while preserving core intent (-${savedPercent}% tokens).`
        : 'Prompt is already concise.',
  };
}

// ===== SIMULATION EXECUTION + VISUAL MIND FLOW =====
export function buildSimulationExecution({
  prompt,
  files,
  nodes,
  compiledPrompt,
  defaultModel,
  thinkingLevel = 'low',
}) {
  const on = new Set(nodes.filter((n) => n.enabled).map((n) => n.stage));
  const density = evaluateSignalDensity(prompt);
  const primaryFile = files[0]?.name || 'handler.ts';
  const lines = [];

  lines.push(
    on.has('context') && files.length
      ? `// Grounded in: ${files.map((f) => f.name).join(', ')}`
      : '// Generic output (context missing/disconnected)'
  );
  lines.push(
    on.has('constraints')
      ? 'export interface Result<T> { ok: boolean; data?: T; error?: string; }'
      : 'export function run(input: any) {'
  );
  if (on.has('constraints')) {
    lines.push('export async function execute(input: string, signal?: AbortSignal): Promise<Result<string>> {');
    lines.push('  if (!input.trim()) return { ok: false, error: "Empty input" };');
  }
  if (on.has('tools')) {
    lines.push(
      on.has('constraints')
        ? '  const res = await fetch("/api/run", { method: "POST", body: JSON.stringify({ input }), signal });'
        : '  return fetch("/api/run", { method: "POST", body: JSON.stringify({ input }) });'
    );
    if (on.has('constraints')) {
      lines.push('  return res.ok ? { ok: true, data: await res.text() } : { ok: false, error: `HTTP ${res.status}` };');
    }
  } else {
    lines.push(on.has('constraints') ? '  return { ok: true, data: input.trim() };' : '  return String(input).trim();');
  }
  lines.push('}');

  const code = lines.join('\n');
  const mindFlow = [
    {
      id: 'm1',
      kind: 'intent',
      label: 'Decode Intent',
      status: density.status,
      tokens: Math.max(10, estimateTextTokens(prompt)),
      thought:
        density.verdict === 'too_wordy'
          ? `Filtering ${density.fillerCount} filler phrases from ${density.wordCount} words.`
          : 'Extracted primary coding objective cleanly.',
      pruned: false,
    },
    {
      id: 'm2',
      kind: 'context',
      label: on.has('context') && files.length ? `Read ${primaryFile}` : 'Guess Context',
      status: on.has('context') && files.length ? 'green' : 'gray',
      tokens: on.has('context') && files.length ? 30 : 48,
      thought:
        on.has('context') && files.length
          ? `Matched exports and types from ${files.map((f) => f.name).join(', ')}.`
          : 'No file attached — guessing generic signatures (+extra tokens).',
      pruned: false,
    },
    {
      id: 'm3',
      kind: 'branch',
      label: 'Broad Rewrite',
      status: 'yellow',
      tokens: 64,
      thought: 'Considered full rewrite — pruned to keep diff minimal.',
      pruned: true,
    },
    {
      id: 'm4',
      kind: 'branch',
      label: 'Scoped Patch',
      status: 'green',
      tokens: 38,
      thought: 'Selected targeted handler patch matching active circuit blocks.',
      pruned: false,
    },
    {
      id: 'm5',
      kind: 'guard',
      label: on.has('constraints') ? 'Verify Limits' : 'No Guardrails',
      status: on.has('constraints') ? 'green' : 'red',
      tokens: on.has('constraints') ? 24 : 12,
      thought: on.has('constraints')
        ? 'Verified null guard, AbortSignal, and typed HTTP error return.'
        : 'Constraints bypassed — skipped validation and error guards.',
      pruned: false,
    },
    {
      id: 'm6',
      kind: 'output',
      label: 'Emit Code Diff',
      status: 'green',
      tokens: estimateTextTokens(code),
      thought: `Generated ${lines.length}-line concise output without prose bloat.`,
      pruned: false,
    },
  ];

  const disconnected = nodes.filter((n) => !n.enabled).map((n) => n.title);
  return {
    runtimeMode: 'simulation',
    model: `${defaultModel} (preview)`,
    thinkingLevel,
    language: primaryFile.endsWith('.py') ? 'python' : 'typescript',
    filename: primaryFile,
    code,
    compiledPrompt,
    impactSummary: disconnected.length
      ? `Bypassed ${disconnected.join(', ')} — inspect Mind Flow and Diff shift.`
      : 'Circuit traced — tap any Mind Flow node to inspect its step.',
    mindFlow,
    thoughtTokenCount: mindFlow.reduce((sum, step) => sum + step.tokens, 0),
    usage: {
      inputTokens: estimateTextTokens(compiledPrompt) + 40,
      outputTokens: estimateTextTokens(code),
    },
  };
}
