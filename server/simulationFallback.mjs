// made by alienGraphs | Deterministic preview fallback when Gemini API key is not configured

import { estimateTextTokens } from './diffEngine.mjs';

// ===== PROMPT COMPILER =====
export function compilePromptFromCircuit({ prompt, files = [], activeNodes = [], targetApp = 'gemini' }) {
  const sections = [`[TARGET: ${targetApp.toUpperCase()}]`];
  for (const node of activeNodes) {
    sections.push(`${node.stage.toUpperCase()}: ${node.detail}`);
  }
  if (files.length && activeNodes.some((n) => n.stage === 'context')) {
    sections.push(`FILES: ${files.map((f) => f.name).join(', ')}`);
  }
  if (sections.length === 1) sections.push(prompt);
  return sections.join('\n');
}

// ===== SIMULATION ANALYSIS =====
export function buildSimulationAnalysis({ prompt, files, targetApp, defaultModel }) {
  const lower = prompt.toLowerCase();
  const hasFiles = files.length > 0;
  const hasConstraints = /(must|without|only|limit|timeout|mobile|accessible|strict|error|type|safe|edge)/.test(lower);
  const hasTools = /(api|fetch|file|sql|test|hook|middleware|retry|diff|endpoint|component)/.test(lower);
  const fileNames = files.map((f) => f.name).join(', ');

  const nodes = [
    {
      id: 'node-intent',
      stage: 'intent',
      title: 'Core Coding Goal',
      summary: prompt.trim().slice(0, 72) || 'Define the primary code change.',
      detail: prompt.trim(),
      health: prompt.trim().length > 28 ? 'strong' : 'weak',
      suggestion: 'State the exact input, output, and failure behavior in one crisp sentence.',
      tokenWeight: Math.max(16, estimateTextTokens(prompt)),
      enabled: true,
    },
    {
      id: 'node-context',
      stage: 'context',
      title: 'Attached Context',
      summary: hasFiles ? `${files.length} file(s) wired: ${fileNames}` : 'No file snippets attached yet',
      detail: hasFiles
        ? `Reference attached snippets (${fileNames}) and match their signatures.`
        : 'No source context attached — model may invent incompatible types or imports.',
      health: hasFiles ? 'strong' : 'missing',
      suggestion: 'Attach at least one target file snippet so Gemini grounds imports and types.',
      tokenWeight: hasFiles ? files.reduce((acc, f) => acc + estimateTextTokens(f.content), 12) : 14,
      enabled: true,
    },
    {
      id: 'node-constraints',
      stage: 'constraints',
      title: 'Guardrails & Limits',
      summary: hasConstraints ? 'Explicit boundaries detected in prompt' : 'No guardrails or edge-case limits set',
      detail: hasConstraints
        ? 'Preserve strict error handling, edge-case validation, and minimal diff surface.'
        : 'Add strict TypeScript types, null guards, and explicit failure states.',
      health: hasConstraints ? 'strong' : 'weak',
      suggestion: 'Lock error handling, complexity bounds, and no-breaking-change constraints.',
      tokenWeight: 32,
      enabled: true,
    },
    {
      id: 'node-tools',
      stage: 'tools',
      title: 'Tool & File Calls',
      summary: hasTools ? 'Scoped module edits and runtime checks' : 'Unscoped execution path',
      detail: hasTools
        ? 'Read referenced file symbols, update only targeted functions, and return testable logic.'
        : 'Restrict edits to a single pure function or component with explicit exports.',
      health: hasTools ? 'strong' : 'weak',
      suggestion: 'Name the exact target file or API boundary to avoid sprawling rewrites.',
      tokenWeight: 26,
      enabled: true,
    },
    {
      id: 'node-output',
      stage: 'output',
      title: `${targetApp.toUpperCase()} Output Contract`,
      summary: `Structured code diff tuned for ${targetApp.toUpperCase()}`,
      detail: `Return clean, production-ready code diff optimized for ${targetApp.toUpperCase()} with zero filler prose.`,
      health: 'strong',
      suggestion: 'Request unified diff or single drop-in file to cut output token bloat.',
      tokenWeight: 22,
      enabled: true,
    },
  ];

  const refinedPrompt = compilePromptFromCircuit({ prompt, files, activeNodes: nodes, targetApp });
  const rawPromptTokens =
    estimateTextTokens(prompt) + files.reduce((s, f) => s + estimateTextTokens(f.content), 0);

  return {
    runtimeMode: 'simulation',
    model: `${defaultModel} (preview)`,
    refinedPrompt,
    optimizationNote: hasFiles
      ? 'Grounded with attached files; tighten weak blocks before sending to cut retries.'
      : 'Attach a file snippet or tighten constraints to prevent blind follow-up prompts.',
    nodes,
    rawPromptTokens,
    usage: { inputTokens: rawPromptTokens + 45, outputTokens: 165 },
  };
}

// ===== SIMULATION EXECUTION =====
export function buildSimulationExecution({ files, nodes, targetApp, compiledPrompt, defaultModel }) {
  const on = new Set(nodes.filter((n) => n.enabled).map((n) => n.stage));
  const primaryFile = files[0]?.name || 'handler.ts';
  const lines = [];

  if (on.has('context') && files.length) {
    lines.push(`// Grounded in attached context: ${files.map((f) => f.name).join(', ')}`);
  } else {
    lines.push('// Generic standalone output (context block disconnected)');
  }

  lines.push(
    on.has('constraints') ? 'export interface ExecutionResult<T> {' : 'export function runTask(input: any) {'
  );
  if (on.has('constraints')) {
    lines.push('  ok: boolean;');
    lines.push('  data?: T;');
    lines.push('  error?: string;');
    lines.push('}');
    lines.push('');
    lines.push(
      'export async function executeSteeredTask(input: string, signal?: AbortSignal): Promise<ExecutionResult<string>> {'
    );
    lines.push('  if (!input || !input.trim()) {');
    lines.push('    return { ok: false, error: "Input cannot be empty" };');
    lines.push('  }');
  } else {
    lines.push('  // Guardrails bypassed: no input validation or typed error contract');
  }

  if (on.has('tools')) {
    if (on.has('constraints')) {
      lines.push('  try {');
      lines.push('    const res = await fetch("/api/target", {');
      lines.push('      method: "POST",');
      lines.push('      headers: { "Content-Type": "application/json" },');
      lines.push('      body: JSON.stringify({ input: input.trim() }),');
      lines.push('      signal,');
      lines.push('    });');
      lines.push('    if (!res.ok) return { ok: false, error: `Upstream HTTP ${res.status}` };');
      lines.push('    return { ok: true, data: await res.text() };');
      lines.push('  } catch (err) {');
      lines.push('    return { ok: false, error: err instanceof Error ? err.message : "Request failed" };');
      lines.push('  }');
    } else {
      lines.push('  const res = fetch("/api/target", { method: "POST", body: JSON.stringify({ input }) });');
      lines.push('  return res;');
    }
  } else if (on.has('constraints')) {
    lines.push('  // Tool/file calls bypassed: pure local transform only');
    lines.push('  return { ok: true, data: input.trim() };');
  } else {
    lines.push('  return String(input).trim();');
  }

  lines.push('}');

  const code = lines.join('\n');
  const disconnected = nodes.filter((n) => !n.enabled).map((n) => n.title);
  const impactSummary = disconnected.length
    ? `Bypassed ${disconnected.join(', ')} — observe removed guards/wiring in the code diff.`
    : `All ${nodes.length} circuit blocks energized for ${targetApp.toUpperCase()} output.`;

  return {
    runtimeMode: 'simulation',
    model: `${defaultModel} (preview)`,
    language: primaryFile.endsWith('.py') ? 'python' : 'typescript',
    filename: primaryFile,
    code,
    compiledPrompt,
    impactSummary,
    trace: nodes.map((n) => ({
      nodeId: n.id,
      stage: n.stage,
      status: n.enabled ? 'energized' : 'bypassed',
      note: n.enabled ? `Applied ${n.title}` : `Disconnected ${n.title}`,
    })),
    usage: {
      inputTokens: estimateTextTokens(compiledPrompt) + 60,
      outputTokens: estimateTextTokens(code),
    },
  };
}
