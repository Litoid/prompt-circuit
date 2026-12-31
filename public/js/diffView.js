// made by alienGraphs | Compact Diff, Code, and Compressed Prompt viewer panel

import { esc } from './escape.js';
import { icon } from './icons.js';

// ===== DIFF PANEL RENDERER =====
export function renderDiffOutput({
  runResult,
  refinedPrompt,
  activeTab,
  copiedOutput,
}) {
  if (!runResult && !refinedPrompt) return '';

  let frameBody = '';
  if (runResult && activeTab === 'diff') {
    const lines = runResult.diff?.lines || [];
    frameBody = lines
      .map((line) => {
        const prefix = line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' ';
        const ln = line.newLine ?? line.oldLine ?? '';
        return `
          <div class="diff-line ${esc(line.type)}">
            <span class="diff-ln">${esc(ln)}</span>
            <span>${prefix}</span>
            <span class="diff-code">${esc(line.text || ' ')}</span>
          </div>
        `;
      })
      .join('');
  } else if (runResult && activeTab === 'code') {
    frameBody = `<pre class="code-pre">${esc(runResult.code)}</pre>`;
  } else {
    frameBody = `<pre class="code-pre">${esc(runResult?.compiledPrompt || refinedPrompt || '')}</pre>`;
  }

  return `
    <section class="diff-drawer">
      <div class="output-tabs">
        <div class="tab-group" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected="${activeTab === 'diff'}"
            class="elastic-btn compact-btn ${activeTab === 'diff' ? 'primary' : ''}"
            data-action="set-output-tab"
            data-tab="diff"
          >
            ${icon('diff', 14)}
            <span>Diff</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected="${activeTab === 'code'}"
            class="elastic-btn compact-btn ${activeTab === 'code' ? 'primary' : ''}"
            data-action="set-output-tab"
            data-tab="code"
          >
            ${icon('code', 14)}
            <span>Code</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected="${activeTab === 'preflight'}"
            class="elastic-btn compact-btn ${activeTab === 'preflight' ? 'primary' : ''}"
            data-action="set-output-tab"
            data-tab="preflight"
          >
            ${icon('sparkles', 14)}
            <span>Concise</span>
          </button>
        </div>

        <div class="tab-group">
          <button
            type="button"
            class="elastic-btn icon-only"
            data-action="pin-baseline"
            ${!runResult ? 'disabled' : ''}
            title="Pin current output as diff baseline"
            aria-label="Pin baseline"
          >
            ${icon('pin', 15)}
          </button>
          <button
            type="button"
            class="elastic-btn icon-only"
            data-action="copy-output"
            title="Copy output"
            aria-label="Copy output"
          >
            ${copiedOutput ? icon('check', 15, '#34d399') : icon('copy', 15)}
          </button>
        </div>
      </div>
      <div class="diff-frame">${frameBody}</div>
    </section>
  `;
}
