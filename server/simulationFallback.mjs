// made by alienGraphs | Deterministic preview fallback with 4-state health and visual mind-flow graph

import { estimateTextTokens } from './diffEngine.mjs';

// ===== PROMPT COMPILER =====
export function compilePromptFromCircuit({ prompt, files = [], activeNodes = [] }) {
  const parts = [];
  for (const node of activeNodes) {
    if (node.health !== 'gray' && node.detail?.trim()) {
      parts.push(`${node.stage.toUpperCase()}: ${node.detail.trim()}`);
    }
  }
  if (files.length && activeNodes.some((n) => n.stage === 'context')) {
    parts.push(`FILES: ${files.map((f) => f.name).join(', ')}`);
  }
  return parts.length ? parts.join('\n') : prompt;
}

// ===== CONCISENESS & SIGNAL ANALYZER =====
export function evaluateSignalDensity(prompt = '') {
  const words = prompt.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const fillerMatches = (
    prompt.match(/\b(actually|basically|really|just|kind of|sort of|you know|like|very|thing|stuff|maybe|okay|so yeah)\b/gi) ||
    []
  ).length;

  if (wordCount < 6) {
    return {
      verdict: 'too_short',
      status: 'red',
      label: 'Too short (forces blind guesses)',
      wordCount,
      fillerCount: fillerMatches,
      score: 28,
    };
  }
  if (wordCount > 90 || fillerMatches >= 5) {
    return {
      verdict: 'too_wordy',
      status: 'red',
      label: 'Wordy / bloated (burns extra tokens)',
      wordCount,
      fillerCount: fillerMatches,
      score: 46,
    };
  }
  if (wordCount > 55 || fillerMatches >= 3) {
    return {
      verdict: 'verbose',
      status: 'yellow',
      label: 'Slightly verbose (can compress)',
      wordCount,
      fillerCount: fillerMatches,
      score: 70,
    };
  }
  return {
    verdict: 'optimal',
    status: 'green',
    label: 'Concise & context-rich',
    wordCount,
    fillerCount: fillerMatches,
    score: 92,
  };
}

// ===== SIMULATION ANALYSIS (4-STATE: GREEN / YELLOW / RED / GRAY) =====
export function buildSimulationAnalysis({ prompt, files, defaultModel }) {
  const lower = prompt.toLowerCase();
  const density = evaluateSignalDensity(prompt);
  const hasFiles = files.length > 0;
  const hasAction = /(fix|build|add|create|refactor|optimize|design|write|implement|analyze|visual|convert|debug)/.test(lower);
  const hasConstraints = /(must|without|only|limit|timeout|mobile|strict|error|type|safe|edge|under|max|concise|zero)/.test(lower);
  const hasTools = /(api|fetch|file|sql|test|hook|middleware|retry|diff|endpoint|component|svg|cloud|mcp|tab)/.test(lower);
  const hasOutputFormat = /(json|diff|table|graph|svg|component|code|function|return|ui|tab|card)/.test(lower);
  const fileNames = files.map((f) => f.name).join(', ');

  const intentHealth = !prompt.trim()
    ? 'gray'
    : density.verdict === 'too_short' || density.verdict === 'too_wordy'
      ? 'red'
      : hasAction
        ? 'green'
        : 'yellow';

  const contextHealth = hasFiles
    ? 'green'
    : /(this|that|it|the app|the code)/.test(lower)
      ? 'yellow'
      : 'gray';

  const constraintsHealth = hasConstraints
    ? 'green'
    : density.wordCount < 6
      ? 'red'
      : 'gray';

  const toolsHealth = hasTools ? 'green' : 'gray';
  const outputHealth = hasOutputFormat ? 'green' : 'yellow';

  const compressedGoal = prompt
    .replace(/\b(okay|so yeah|actually|basically|you know|kind of|sort of|really)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);

  const nodes = [
    {
      id: 'node-intent',
      stage: 'intent',
      title: 'Goal',
      summary:
        intentHealth === 'red'
          ? density.verdict === 'too_short'
            ? 'Too vague (2-5 words)'
            : `Wordy (${density.wordCount}w) — compress to save tokens`
          : intentHealth === 'green'
            ? 'Clear action & goal'
            : 'Clarify exact action',
      detail: compressedGoal || prompt.trim(),
      health: intentHealth,
      suggestion:
        density.verdict === 'too_wordy'
          ? `Trim filler words: "${compressedGoal}"`
          : 'State target + desired outcome in 1 crisp sentence.',
      tokenWeight: Math.max(8, estimateTextTokens(prompt)),
      enabled: true,
    },
    {
      id: 'node-context',
      stage: 'context',
      title: 'Context / Files',
      summary: hasFiles ? `${files.length} file(s): ${fileNames}` : 'Missing file or code snippet',
      detail: hasFiles
        ? `Ground changes in ${fileNames}.`
        : 'Attach target snippet so AI does not invent symbols.',
      health: contextHealth,
      suggestion: 'Attach the target file snippet or schema.',
      tokenWeight: hasFiles ? files.reduce((acc, f) => acc + estimateTextTokens(f.content), 10) : 0,
      enabled: hasFiles,
    },
    {
      id: 'node-constraints',
      stage: 'constraints',
      title: 'Constraints',
      summary: hasConstraints ? 'Guardrails present' : 'Missing limits or edge cases',
      detail: hasConstraints
        ? 'Enforce strict edge cases, types, and minimal diff.'
        : 'Add error handling, limits, and non-goals.',
      health: constraintsHealth,
      suggestion: 'Add edge-case guardrails and max scope.',
      tokenWeight: hasConstraints ? 28 : 0,
      enabled: hasConstraints,
    },
    {
      id: 'node-tools',
      stage: 'tools',
      title: 'Tools / Scope',
      summary: hasTools ? 'Target boundary named' : 'No specific API or file scope',
      detail: hasTools
        ? 'Modify only named modules/endpoints cleanly.'
        : 'Name exact function, API, or component to touch.',
      health: toolsHealth,
      suggestion: 'Name the exact target module or endpoint.',
      tokenWeight: hasTools ? 22 : 0,
      enabled: hasTools,
    },
    {
      id: 'node-output',
      stage: 'output',
      title: 'Output Format',
      summary: hasOutputFormat ? 'Output shape specified' : 'Format unspecified (risks prose bloat)',
      detail: hasOutputFormat
        ? 'Return concise code/diff only without filler.'
        : 'Request compact diff or runnable snippet only.',
      health: outputHealth,
      suggestion: 'Ask for concise code diff only (no filler text).',
      tokenWeight: 18,
      enabled: true,
    },
  ];

  const refinedPrompt = compilePromptFromCircuit({
    prompt: compressedGoal || prompt,
    files,
    activeNodes: nodes.map((n) => ({ ...n, health: n.health === 'gray' ? 'yellow' : n.health })),
  });
  const rawPromptTokens =
    estimateTextTokens(prompt) + files.reduce((s, f) => s + estimateTextTokens(f.content), 0);

  return {
    runtimeMode: 'simulation',
    model: `${defaultModel} (preview)`,
    refinedPrompt,
    optimizationNote:
      density.verdict === 'too_wordy'
        ? `Compressed ${density.wordCount} words into a tighter structured prompt.`
        : density.verdict === 'too_short'
          ? 'Prompt is too short — missing blocks will cause wasted retry loops.'
          : 'Pre-flight circuit ready — inspect yellow/gray/red nodes before sending.',
    density,
    nodes,
    rawPromptTokens,
    usage: { inputTokens: rawPromptTokens + 35, outputTokens: 140 },
  };
}

// ===== SIMULATION EXECUTION + VISUAL MIND FLOW =====
export function buildSimulationExecution({ prompt, files, nodes, compiledPrompt, defaultModel }) {
  const on = new Set(nodes.filter((n) => n.enabled).map((n) => n.stage));
  const density = evaluateSignalDensity(prompt);
  const primaryFile = files[0]?.name || 'handler.ts';
  const lines = [];

  lines.push(
    on.has('context') && files.length
      ? `// Grounded in: ${files.map((f) => f.name).join(', ')}`
      : '// Generic output (context missing/disconnected)'
  );
  lines.push(on.has('constraints') ? 'export interface Result<T> { ok: boolean; data?: T; error?: string; }' : 'export function run(input: any) {');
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
      tokens: Math.max(12, estimateTextTokens(prompt)),
      thought:
        density.verdict === 'too_wordy'
          ? `Filtering ${density.fillerCount} filler phrases from ${density.wordCount} words to isolate core goal.`
          : 'Extracted primary coding objective cleanly.',
      pruned: false,
    },
    {
      id: 'm2',
      kind: 'context',
      label: on.has('context') && files.length ? `Read ${primaryFile}` : 'Guess Context',
      status: on.has('context') && files.length ? 'green' : 'gray',
      tokens: on.has('context') && files.length ? 34 : 52,
      thought:
        on.has('context') && files.length
          ? `Matched exports and types from ${files.map((f) => f.name).join(', ')}.`
          : 'No file attached — guessing generic function signatures (+extra tokens).',
      pruned: false,
    },
    {
      id: 'm3',
      kind: 'branch',
      label: 'Broad Rewrite',
      status: 'yellow',
      tokens: 68,
      thought: 'Considered rewriting full module — pruned to keep diff minimal.',
      pruned: true,
    },
    {
      id: 'm4',
      kind: 'branch',
      label: 'Scoped Patch',
      status: 'green',
      tokens: 41,
      thought: 'Selected targeted handler patch matching active circuit blocks.',
      pruned: false,
    },
    {
      id: 'm5',
      kind: 'guard',
      label: on.has('constraints') ? 'Verify Guardrails' : 'No Guardrails',
      status: on.has('constraints') ? 'green' : 'red',
      tokens: on.has('constraints') ? 26 : 14,
      thought: on.has('constraints')
        ? 'Checked null input, AbortSignal, and typed HTTP error return.'
        : 'Constraints bypassed — skipped validation & error handling.',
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
    language: primaryFile.endsWith('.py') ? 'python' : 'typescript',
    filename: primaryFile,
    code,
    compiledPrompt,
    impactSummary: disconnected.length
      ? `Bypassed ${disconnected.join(', ')} — inspect how the Mind Flow and Diff shifted.`
      : 'Full circuit traced — tap any Mind Flow node to inspect why each step fired.',
    mindFlow,
    thoughtTokenCount: mindFlow.reduce((sum, step) => sum + step.tokens, 0),
    usage: {
      inputTokens: estimateTextTokens(compiledPrompt) + 45,
      outputTokens: estimateTextTokens(code),
    },
  };
}
