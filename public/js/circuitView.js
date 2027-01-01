// made by alienGraphs | Sleek slim single-row 4-color circuit pills with token icons and executable Fix actions

import { esc } from './escape.js';
import { formatTokens, icon } from './icons.js';
import { getNodePointContribution } from './liveHeuristic.js';

const STAGE_META = {
  intent: { label: 'Goal', iconName: 'target' },
  context: { label: 'Context', iconName: 'folder' },
  constraints: { label: 'Limits', iconName: 'shield' },
  tools: { label: 'Scope', iconName: 'wrench' },
  output: { label: 'Output', iconName: 'code' },
};

const STATE_LABELS = {
  green: 'OK',
  yellow: 'Warn',
  red: 'Bad',
  gray: 'Missing',
};

function getFixButtonLabel(node) {
  const type = node.fixAction?.type;
  if (type === 'remove_file') return 'Remove File';
  if (type === 'rephrase') return 'Rephrase';
  if (type === 'open_file_modal') return 'Attach File';
  return 'Add to Prompt';
}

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
    return `${legend}<div class="impact-callout">Type a prompt to illuminate the 5-block circuit at 0 tokens.</div>`;
  }

  const blocks = nodes
    .map((node, index) => {
      const meta = STAGE_META[node.stage] || STAGE_META.intent;
      const health = ['green', 'yellow', 'red', 'gray'].includes(node.health) ? node.health : 'gray';
      const isExpanded = expandedId === node.id;
      const nextNode = nodes[index + 1];
      const wireActive =
        node.enabled && health !== 'gray' && (!nextNode || (nextNode.enabled && nextNode.health !== 'gray'));
      const pts = getNodePointContribution(node);
      const showFix = !node.fixed && health !== 'green' && Boolean(node.suggestion || node.fixAction);

      const drawerHtml = isExpanded
        ? `
          <div class="node-drawer">
            <div class="node-drawer-head">
              <span class="node-drawer-note">${esc(node.summary)}</span>
              <span class="info-pill">+${pts} pts</span>
            </div>
            <textarea
              class="code-textarea"
              rows="2"
              data-action="edit-node-detail"
              data-node-id="${esc(node.id)}"
              aria-label="${esc(meta.label)} detail"
              placeholder="Add concise ${esc(meta.label.toLowerCase())}..."
            >${esc(node.detail)}</textarea>
            ${
              showFix
                ? `
                  <div class="suggestion-row">
                    <span>${esc(node.suggestion)}</span>
                    <button
                      type="button"
                      class="elastic-btn compact-btn primary"
                      data-action="apply-suggestion"
                      data-node-id="${esc(node.id)}"
                      ${isBusy ? 'disabled' : ''}
                    >
                      ${icon('wand', 12)}
                      <span>${esc(getFixButtonLabel(node))}</span>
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
              <svg class="wire-svg" width="24" height="14" viewBox="0 0 24 14">
                <line
                  x1="12" y1="0" x2="12" y2="14"
                  class="${wireActive ? `wire-active wire-${health}` : 'wire-bypassed'}"
                />
                ${wireActive ? `<line x1="12" y1="0" x2="12" y2="14" class="wire-pulse wire-${health}" />` : ''}
              </svg>
            </div>
          `
          : '';

      return `
        <div class="circuit-item">
          <article class="circuit-node state-${health} ${node.enabled ? 'energized' : 'bypassed'} ${isExpanded ? 'expanded' : ''}">
            <div class="node-header">
              <div class="node-icon-box icon-${health}" aria-hidden="true">
                ${icon(meta.iconName, 14)}
              </div>

              <div
                class="node-meta"
                role="button"
                tabindex="0"
                data-action="expand-node"
                data-node-id="${esc(node.id)}"
              >
                <span class="node-title">${esc(meta.label)}</span>
                <span class="health-pill pill-${health}">${STATE_LABELS[health]}</span>
                <span class="node-hint">${esc(node.summary)}</span>
                <span class="tok-chip" title="${Number(node.tokenWeight) || 0} tokens">
                  ${icon('tokens', 11, '#38d9f5')}
                  <span>${formatTokens(node.tokenWeight)}</span>
                </span>
              </div>

              <button
                type="button"
                class="power-toggle ${node.enabled ? 'on' : 'off'}"
                data-action="toggle-node"
                data-node-id="${esc(node.id)}"
                ${isBusy ? 'disabled' : ''}
                aria-label="${node.enabled ? 'Disconnect' : 'Enable'} ${esc(meta.label)}"
                title="${node.enabled ? 'Disconnect block from Prompt Score' : 'Enable block'}"
              >
                ${icon('power', 14)}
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
