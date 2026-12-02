import { mountBuyingPanel } from './buying-panel.js';
import { getUnits } from './units.js';
import { esc, icon, download } from './ui.js';
import { executeCommands, projectContext } from './commands.js';
import { optimize } from './optimizer.js';
const last = new Map();
const examples = [
  'Add a tall kitchen cabinet with pull-out drawers',
  'Add an L-shaped kitchen',
  'Add a bookcase 900 × 1800 × 320 mm',
  'Add 3 shelves 24 3/4 × 12 in',
  'Set kerf to 3.2 mm',
  'Generate cut list',
  'Export drilling cards',
  'Show material buying list',
];
export function mountAssistant(el, ctx) {
  const project = ctx.project;
  let actions = [],
    before = '',
    after = null,
    applied = false;
  const controller = new AbortController();
  el.innerHTML = `<div class="page-title"><div><div class="project-tag">${icon('folder', 15)}${esc(project.name)}</div><h1>Design assistant</h1><p>Preview design changes, prepare shop reports, or estimate your material costs.</p></div><button type="button" id="buying-list">Material buying list</button></div><section class="panel ai-card"><form class="ai-form"><label>Project request<textarea required maxlength="8000" placeholder="Add a dining table"></textarea></label><div class="actions"><span id="provider">Connecting…</span><button class="primary" id="ask">${icon('spark', 16)}Preview edits</button></div></form><div class="ai-examples">${examples.map((e) => '<button>' + esc(e) + '</button>').join('')}</div></section><section id="reply" aria-live="polite"></section><div id="personal-buying-list"></div><div class="actions"><button id="undo-ai">${icon('undo', 16)}Undo last AI edit</button></div><details class="ai-card"><summary>Connect a local model or an external AI client</summary><p>Set <code>CUBBIE_AI_MODEL</code> to a tool-capable model installed on your server and restart Cubbie3D. The default local endpoint is <code>http://127.0.0.1:11434/v1</code>. Quick commands work out of the box. You can also paste a JSON action list from the tools guide. The tools guide includes the MCP setup for external clients.</p><a href="/ai-guide.html">Open AI tools guide</a></details>`;
  const $ = (s) => el.querySelector(s),
    out = $('#reply'),
    ask = $('#ask'),
    undo = $('#undo-ai'),
    text = $('textarea');
  let buyingOpen = false;
  const openBuying = () => {
    buyingOpen = true;
    mountBuyingPanel($('#personal-buying-list'), ctx);
  };
  $('#buying-list').onclick = openBuying;
  undo.disabled = !last.has(project.id);
  const version = () => JSON.stringify(ctx.project);
  const mode = $('#provider');
  fetch('/api/assistant', { signal: controller.signal })
    .then((r) => r.json())
    .then((s) => {
      mode.textContent =
        s.mode === 'model'
          ? 'Model · ' + s.model
          : s.mode === 'commands'
            ? 'Built-in quick commands'
            : s.error || 'Server unavailable';
    })
    .catch(() => {
      mode.textContent = 'Server unavailable';
    });
  el.querySelectorAll('.ai-examples button').forEach(
    (b, i) =>
      (b.onclick = () => {
        text.value = examples[i];
        text.focus();
      }),
  );
  undo.onclick = () => {
    const entry = last.get(project.id);
    if (!entry || version() !== entry.after) {
      ctx.notify('The project has changed since the AI edit. Undo is unavailable.');
      return;
    }
    ctx.replaceProject(entry.before);
    last.delete(project.id);
    ctx.refresh();
    ctx.notify('AI edit undone');
  };
  $('.ai-form').onsubmit = async (e) => {
    e.preventDefault();
    ask.disabled = true;
    ask.textContent = 'Preparing preview…';
    out.textContent = '';
    before = version();
    applied = false;
    try {
      const response = await fetch('/api/assistant/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: text.value,
          units: getUnits(),
          context: projectContext(project, ctx.state.stock, ctx.state),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'Server unavailable');
      actions = result.actions;
      if (!actions.length) {
        out.innerHTML = '<div class="panel ai-card"><p>' + esc(result.message) + '</p></div>';
        return;
      }
      const run = executeCommands(project, actions, ctx.state);
      after = run.project;
      if (
        !run.changed &&
        actions.some((a) => a.tool === 'generate_report' && a.args.kind === 'shopping_list' && !a.args.id)
      )
        openBuying();
      const newPlan = optimize(after.parts, after.settings, ctx.state.stock);
      out.innerHTML = `<div class="panel ai-card"><h2>${run.changed ? 'Proposed changes' : 'Project output'}</h2><p>${esc(result.message)}</p><ol class="ai-actions">${actions
        .map(
          (a) =>
            '<li><strong>' +
            esc(a.tool.replaceAll('_', ' ')) +
            '</strong><br><code>' +
            esc(
              Object.entries(a.args)
                .map(([k, v]) => k + ' = ' + v)
                .join(' · '),
            ) +
            '</code></li>',
        )
        .join(
          '',
        )}</ol><p>${after.modules.length} cabinets · ${newPlan.placed} pieces placed · ${newPlan.fullSheets} full sheets · ${newPlan.offcutsUsed} offcuts</p>${run.reports.map((r, i) => '<button type="button" data-report="' + i + '">Download ' + esc(r.name) + '</button>').join(' ')} ${run.changed ? '<button class="primary" id="apply-ai">Apply ' + (actions.length === 1 ? 'change' : actions.length + ' actions') + '</button>' : ''}</div>`;
      for (const b of out.querySelectorAll('[data-report]'))
        b.onclick = () => {
          const r = run.reports[Number(b.dataset.report)];
          download(r.name, r.content, r.type);
        };
      if (run.changed)
        $('#apply-ai').onclick = () => {
          if (applied || before !== version()) {
            ctx.notify('Project changed. Generate a fresh preview.');
            return;
          }
          applied = true;
          ctx.replaceProject(after);
          last.set(project.id, { before: JSON.parse(before), after: version() });
          ctx.refresh();
          ctx.notify('Project updated');
        };
    } catch (err) {
      if (err.name !== 'AbortError') out.innerHTML = '<p class="ai-error">' + esc(err.message) + '</p>';
    } finally {
      ask.disabled = false;
      ask.innerHTML = icon('spark', 16) + 'Preview edits';
    }
  };
  const cleanup = () => controller.abort();
  cleanup.refreshUnits = () => {
    if (buyingOpen) openBuying();
  };
  return cleanup;
}
