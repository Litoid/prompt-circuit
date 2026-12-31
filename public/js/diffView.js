// made by alienGraphs | Diff output, token telemetry strip, and pre-flight prompt panel renderer

import { esc } from './escape.js';
import { icon } from './icons.js';

// ===== OUTPUT PANEL RENDERER =====
export function renderDiffOutput({
  runResult,
  refinedPrompt,
  optimizationNote,
  targetApp,
  activeTab,
  isBusy,
  copiedOutput,
  fallbackTelemetry,
}) {
  const telemetry = runResult?.telemetry || fallbackTelemetry;
  const diffStats = runResult?.diff?.stats;

  const telemetryHtml = telemetry
    ? `
      <section class="telemetry-grid" aria-label="Token impact telemetry">
        <div class="metric-tile">
          <span class="metric-label">Run Tokens</span>
          <span class="metric-value">${telemetry.totalTokens}</span>
        </div>
        <div class="metric-tile">
          <span class="metric-label">Est. Saved</span>
          <span class="metric-value good">-${telemetry.savingsPercent}%</span>
        </div>
        <div class="metric-tile">
          <span class="metric-label">Retries Avoided</span>
          <span class="metric-value good">~${telemetry.estimatedRetriesAvoided}x</span>
        </div>
        <div class="metric-tile">
          <span class="metric-label">Diff Shift</span>
          <span class="metric-value ${diffStats && diffStats.changedPercent > 0 ? 'warn' : ''}">
            ${diffStats ? `${diffStats.changedPercent}%` : '0%'}
          </span>
        </div>
      </section>
    `
    : '';

  const calloutText = isBusy
    ? 'Re-energizing circuit...'
    : runResult?.impactSummary || optimizationNote || '';
  const calloutHtml = calloutText
    ? `<div class="impact-callout">${esc(calloutText)}</div>`
    : '';

  let frameBody = '';
  if (!runResult && activeTab !== 'preflight') {
    frameBody =
      '<pre class="code-pre">Run a prompt circuit, then disconnect any block to watch the code diff shift live.</pre>';
  } else if (runResult && activeTab === 'diff') {
    const lines = runResult.diff?.lines || [];
    frameBody = lines
      .map((line) => {
        const prefix = line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' ';
        const ln = line.newLine ?? line.oldLine ?? '';
        return `
          <div class="diff-line ${esc(line.type)}">
            <span class="diff-ln">${esc(ln)}</span>
            <span>${prefix}</span>
            <span>${esc(line.text || ' ')}</span>
          </div>
        `;
      })
      .join('');
  } else if (runResult && activeTab === 'code') {
    frameBody = `<pre class="code-pre">${esc(runResult.code)}</pre>`;
  } else {
    frameBody = `<pre class="code-pre">${esc(runResult?.compiledPrompt || refinedPrompt || 'No pre-flight prompt yet.')}</pre>`;
  }

  return `
    ${telemetryHtml}
    ${calloutHtml}
    <div class="output-tabs">
      <div class="tab-group" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected="${activeTab === 'diff'}"
          class="elastic-btn ${activeTab === 'diff' ? 'primary' : ''}"
          data-action="set-output-tab"
          data-tab="diff"
        >
          ${icon('diff', 15)}
          <span>Diff</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected="${activeTab === 'code'}"
          class="elastic-btn ${activeTab === 'code' ? 'primary' : ''}"
          data-action="set-output-tab"
          data-tab="code"
        >
          ${icon('code', 15)}
          <span>Code</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected="${activeTab === 'preflight'}"
          class="elastic-btn ${activeTab === 'preflight' ? 'primary' : ''}"
          data-action="set-output-tab"
          data-tab="preflight"
        >
          ${icon('sparkles', 15)}
          <span>${esc(targetApp.toUpperCase())} Prompt</span>
        </button>
      </div>

      <div class="tab-group">
        <button
          type="button"
          class="elastic-btn icon-only"
          data-action="pin-baseline"
          ${!runResult ? 'disabled' : ''}
          title="Pin current output as diff baseline"
          aria-label="Pin current output as diff baseline"
        >
          ${icon('pin', 16)}
        </button>
        <button
          type="button"
          class="elastic-btn icon-only"
          data-action="copy-output"
          ${!runResult && !refinedPrompt ? 'disabled' : ''}
          title="Copy current panel text"
          aria-label="Copy current panel text"
        >
          ${copiedOutput ? icon('check', 16, '#34d399') : icon('copy', 16)}
        </button>
      </div>
    </div>

    <div class="diff-frame">${frameBody}</div>
  `;
}
