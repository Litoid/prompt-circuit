// made by alienGraphs | 4-color visual vertical circuit renderer (Green, Yellow, Red, Gray)

import { esc } from './escape.js';
import { icon } from './icons.js';

const STAGE_META = {
  intent: { label: 'Goal', iconName: 'target' },
  context: { label: 'Context', iconName: 'folder' },
  constraints: { label: 'Limits', iconName: 'shield' },
  tools: { label: 'Scope', iconName: 'wrench' },
  output: { label: 'Output', iconName: 'code' },
};

const STATE_LABELS = {
  green: 'OK',
  yellow: 'Fix',
  red: 'Bad',
  gray: 'Missing',
};

// ===== VERTICAL CIRCUIT RENDERER =====
export function renderVerticalCircuit({ nodes, expandedId, isBusy }) {
  const legend = `
    <div class="color-legend" aria-label="Block color guide">
      <span><i class="dot-green"></i>OK</span>
      <span><i class="dot-yellow"></i>Warn</span>
      <span><i class="dot-red"></i>Bad</span>
      <span><i class="dot-gray"></i>Missing</span>
    </div>
  `;

  if (!nodes.length) {
    return `${legend}<div class="impact-callout">Start typing to light up the 5-block circuit at 0 tokens.</div>`;
  }

  const blocks = nodes
    .map((node, index) => {
      const meta = STAGE_META[node.stage] || STAGE_META.intent;
      const health = ['green', 'yellow', 'red', 'gray'].includes(node.health) ? node.health : 'gray';
      const isExpanded = expandedId === node.id;
      const nextNode = nodes[index + 1];
      const wireActive = node.enabled && health !== 'gray' && (!nextNode || (nextNode.enabled && nextNode.health !== 'gray'));

      const drawerHtml = isExpanded
        ? `
          <div class="node-drawer">
            <textarea
              class="code-textarea"
              rows="2"
              data-action="edit-node-detail"
              data-node-id="${esc(node.id)}"
              aria-label="${esc(node.title)} detail"
              placeholder="Add concise ${esc(meta.label.toLowerCase())}..."
            >${esc(node.detail)}</textarea>
            ${
              node.suggestion
                ? `
                  <div class="suggestion-row">
                    <span>${esc(node.suggestion)}</span>
                    <button
                      type="button"
                      class="elastic-btn compact-btn"
                      data-action="apply-suggestion"
                      data-node-id="${esc(node.id)}"
                      ${isBusy ? 'disabled' : ''}
                    >
                      ${icon('wand', 13)}
                      <span>Fix</span>
                    </button>
                  </div>
                `
                : ''
            }
          </div>
        `
        : '';

      const wireHtml =
        index < nodes.length - 1
          ? `
            <div class="wire-segment" aria-hidden="true">
              <svg class="wire-svg" viewBox="0 0 40 20">
                <line
                  x1="20" y1="0" x2="20" y2="20"
                  class="${wireActive ? `wire-active wire-${health}` : 'wire-bypassed'}"
                />
                <circle cx="20" cy="10" r="2.8" class="wire-dot-${wireActive ? health : 'gray'}" />
              </svg>
            </div>
          `
          : '';

      return `
        <div class="circuit-item">
          <article class="circuit-node state-${health} ${node.enabled ? 'energized' : 'bypassed'}">
            <div class="node-header">
              <div class="node-icon-box icon-${health}" aria-hidden="true">
                ${icon(meta.iconName, 16)}
              </div>

              <div
                class="node-meta"
                role="button"
                tabindex="0"
                data-action="expand-node"
                data-node-id="${esc(node.id)}"
              >
                <div class="node-title-row">
                  <span class="node-title">${esc(meta.label)}</span>
                  <span class="health-pill pill-${health}">${STATE_LABELS[health]}</span>
                  <span class="tok-pill">${Number(node.tokenWeight) || 0}t</span>
                </div>
                <p class="node-summary">${esc(node.summary)}</p>
              </div>

              <button
                type="button"
                class="power-toggle ${node.enabled ? `toggle-${health}` : 'off'}"
                data-action="toggle-node"
                data-node-id="${esc(node.id)}"
                ${isBusy ? 'disabled' : ''}
                aria-label="${node.enabled ? 'Disconnect' : 'Reconnect'} ${esc(meta.label)}"
                title="${node.enabled ? 'Disconnect block' : 'Enable block'}"
              >
                ${icon('power', 16)}
              </button>
            </div>
            ${drawerHtml}
          </article>
          ${wireHtml}
        </div>
      `;
    })
    .join('');

  return `${legend}<section class="circuit-stack" aria-label="Prompt completeness circuit">${blocks}</section>`;
}
