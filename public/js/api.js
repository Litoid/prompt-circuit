// made by alienGraphs | Browser API client for VisualPrompter backend routes

// ===== HTTP HELPERS =====
function buildHeaders(byokKey) {
  const headers = { 'Content-Type': 'application/json' };
  if (byokKey && byokKey.trim()) {
    headers['x-gemini-api-key'] = byokKey.trim();
  }
  return headers;
}

async function parseJson(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

// ===== PUBLIC API =====
export async function fetchHealth(byokKey) {
  const res = await fetch('/api/health', { headers: buildHeaders(byokKey) });
  return parseJson(res);
}

export async function analyzeCircuit({ prompt, files, byokKey }) {
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: buildHeaders(byokKey),
    body: JSON.stringify({ prompt, files }),
  });
  return parseJson(res);
}

export async function rephrasePrompt({ prompt, files, byokKey }) {
  const res = await fetch('/api/rephrase', {
    method: 'POST',
    headers: buildHeaders(byokKey),
    body: JSON.stringify({ prompt, files }),
  });
  return parseJson(res);
}

export async function runCircuitDiff({
  prompt,
  files,
  nodes,
  baselineCode,
  baselineTokens,
  byokKey,
}) {
  const res = await fetch('/api/run-diff', {
    method: 'POST',
    headers: buildHeaders(byokKey),
    body: JSON.stringify({
      prompt,
      files,
      nodes,
      baselineCode,
      baselineTokens,
    }),
  });
  return parseJson(res);
}
