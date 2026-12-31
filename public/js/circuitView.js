// made by alienGraphs | Vertical circuit bus renderer with animated SVG traces and disconnect switches

import { esc } from './escape.js';
import { icon } from './icons.js';

const STAGE_META = {
  intent: { label: 'Intent', iconName: 'target' },
  context: { label: 'Context', iconName: 'folder' },
  constraints: { label: 'Constraints', iconName: 'shield' },
  tools: { label: 'Tool / Files', iconName: 'wrench' },
  output: { label: 'Code Diff', iconName: 'code' },
};

// ===== CIRCUIT RENDERER =====
export function renderVerticalCircuit({ nodes, expandedId, isBusy }) {
  if (!nodes.length) {
    return `
      <div class="impact-callout">
        Tap <strong>Trace Circuit</strong> or pick a starter chip to illuminate the 5-stage prompt flow.
      </div>
    `;
  }

  const blocks = nodes
    .map((node, index) => {
      const meta = STAGE_META[node.stage] || STAGE_META.intent;
      const isExpanded = expandedId === node.id;
      const nextNode = nodes[index + 1];
      const wireActive = node.enabled && (!nextNode || nextNode.enabled);

      const drawerHtml = isExpanded
        ? `
          <div class="node-drawer">
            <textarea
              class="code-textarea"
              rows="3"
              data-action="edit-node-detail"
              data-node-id="${esc(node.id)}"
              aria-label="${esc(node.title)} detail"
            >${esc(node.detail)}</textarea>
            ${
              node.suggestion
                ? `
                  <div class="suggestion-row">
                    <span>${esc(node.suggestion)}</span>
                    <button
                      type="button"
                      class="elastic-btn"
                      data-action="apply-suggestion"
                      data-node-id="${esc(node.id)}"
                      ${isBusy ? 'disabled' : ''}
                    >
                      ${icon('wand', 14)}
                      <span>Apply</span>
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
              <svg class="wire-svg" viewBox="0 0 64 28">
                <line
                  x1="32" y1="0" x2="32" y2="28"
                  class="${wireActive ? 'wire-active' : 'wire-bypassed'}"
                />
                <circle
                  cx="32" cy="14"
                  r="${wireActive ? '3.5' : '2.5'}"
                  fill="${wireActive ? '#38bdf8' : '#475569'}"
                />
              </svg>
            </div>
          `
          : '';

      return `
        <div>
          <article class="circuit-node ${node.enabled ? 'energized' : 'bypassed'}">
            <div class="node-header">
              <div class="node-icon-box" aria-hidden="true">
                ${icon(meta.iconName, 17)}
              </div>

              <div
                class="node-meta"
                role="button"
                tabindex="0"
                data-action="expand-node"
                data-node-id="${esc(node.id)}"
              >
                <div class="node-title-row">
                  <span class="node-stage-tag">${esc(meta.label)}</span>
                  <span class="health-pill ${esc(node.health)}">${esc(node.health)}</span>
                  <span class="tok-pill">~${Number(node.tokenWeight) || 0}t</span>
                  ${icon(isExpanded ? 'chevronUp' : 'chevronDown', 14)}
                </div>
                <div class="node-title">${esc(node.title)}</div>
                <p class="node-summary">${esc(node.summary)}</p>
              </div>

              <button
                type="button"
                class="power-toggle ${node.enabled ? '' : 'off'}"
                data-action="toggle-node"
                data-node-id="${esc(node.id)}"
                ${isBusy ? 'disabled' : ''}
                aria-label="${node.enabled ? 'Disconnect' : 'Reconnect'} ${esc(node.title)}"
                title="${node.enabled ? 'Disconnect block & see diff shift' : 'Reconnect block'}"
              >
                ${icon('power', 17)}
              </button>
            </div>
            ${drawerHtml}
          </article>
          ${wireHtml}
        </div>
      `;
    })
    .join('');

  return `<section class="circuit-stack" aria-label="Interactive prompt circuit">${blocks}</section>`;
}
