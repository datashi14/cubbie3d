// Optional project backup and share links served by the owner's Python instance.
export async function requestJSON(path, method = 'GET', data) {
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Start the Cubbie3D Python server to use private storage and share links.');
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'The server could not complete this request.');
  return result;
}

const e = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const date = (value) =>
  new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const bindingsKey = 'cubbie3d.private-library.v1';

function bindings() {
  try {
    return JSON.parse(localStorage.getItem(bindingsKey)) || {};
  } catch {
    return {};
  }
}

function bindProject(project, owner, id, version) {
  if (!project?.id) return;
  const map = bindings();
  map[owner + '/' + project.id] = { id, version };
  localStorage.setItem(bindingsKey, JSON.stringify(map));
}

function formField(label, name, type, props = '') {
  return `<label>${label}<input name="${name}" type="${type}" required ${props}></label>`;
}

export async function mountAccount(el, ctx) {
  // Each render owns its own subtree so a slow request cannot replace a newer route.
  el.innerHTML =
    '<section class="bw-account"><h1>Private library</h1><p role="status">Connecting to your Cubbie3D server…</p></section>';
  const root = el.firstElementChild;
  let user,
    inviteRequired = false,
    message = '',
    registering = false,
    busy = false,
    historyFor = null;
  async function load() {
    try {
      ({ user, inviteRequired } = await requestJSON('/api/me'));
      await draw();
    } catch (error) {
      root.innerHTML = `<h1>Private library</h1><p>${e(error.message)}</p><p>You can keep designing and save projects in this browser.</p>`;
    }
  }
  function output(text, bad = false) {
    message = text;
    const live = root.querySelector('[data-feedback]');
    if (live) {
      live.textContent = text;
      live.classList.toggle('error', bad);
    }
  }
  async function draw() {
    const feedback = `<p data-feedback role="status" aria-live="polite">${e(message)}</p>`;
    if (!user) {
      root.innerHTML = `<h1>Private library</h1><p>Save versioned copies and share read-only snapshots on your own Cubbie3D server.</p>
        <section class="account-card"><h2>${registering ? 'Create a local account' : 'Sign in to this server'}</h2>
        <form data-auth>${registering ? formField('Your name', 'name', 'text', 'maxlength="100" autocomplete="name"') : ''}
        ${registering && inviteRequired ? formField('Server invitation code', 'invite', 'password', 'autocomplete="off"') : ''}
        ${formField('Email', 'email', 'email', 'maxlength="254" autocomplete="username"')}
        ${formField('Password', 'password', 'password', registering ? 'minlength="12" maxlength="256" autocomplete="new-password" placeholder="At least 12 characters"' : 'maxlength="256" autocomplete="current-password"')}
        <div class="account-actions"><button type="submit">${registering ? 'Create account' : 'Sign in'}</button>
        <button type="button" data-action="toggle">${registering ? 'Use existing account' : 'Create local account'}</button></div></form></section>${feedback}`;
      return;
    }
    const [library, published] = await Promise.all([
      requestJSON('/api/projects'),
      requestJSON('/api/shares'),
    ]);
    const revisions = historyFor
      ? (await requestJSON('/api/projects/' + historyFor + '/history')).history
      : [];
    const binding = bindings()[user.id + '/' + ctx.project.id];
    const hasBinding = binding && library.projects.some((p) => p.id === binding.id);
    const history = (id) =>
      id === historyFor
        ? `<ul class="history-list">${revisions.map((r) => `<li>Revision ${r.version} · ${e(date(r.created))}<button data-action="revision" data-id="${e(id)}" data-version="${r.version}">Open revision</button></li>`).join('')}</ul>`
        : '';
    root.innerHTML = `<div class="account-heading"><div><h1>Private library</h1><p>Signed in as ${e(user.name)} · ${e(user.email)}</p></div><button data-action="logout">Sign out</button></div>
      <section class="account-card"><h2 translate="no">${e(ctx.project.name)}</h2><p>Save the current project to this server or publish a fixed, read-only copy of its design.</p>
      <div class="account-actions"><button data-action="save">${hasBinding ? 'Save new revision' : 'Save to private library'}</button>
      ${hasBinding ? '<button data-action="copy">Save separate copy</button>' : ''}
      <button data-action="share">Create design link</button></div></section>
      ${feedback}
      <section class="account-card"><h2>Saved projects</h2>
      ${
        library.projects.length
          ? library.projects
              .map(
                (
                  p,
                ) => `<article class="library-item"><div><strong>${e(p.name)}</strong><small>Revision ${p.version} · ${e(date(p.modified))}</small></div>
      <div class="account-actions"><button data-action="open" data-id="${e(p.id)}">Open</button><button data-action="history" data-id="${e(p.id)}">${p.id === historyFor ? 'Hide history' : 'History'}</button>
      <button data-action="delete" data-id="${e(p.id)}">Delete</button></div>${history(p.id)}</article>`,
              )
              .join('')
          : '<p>Your saved project copies will appear here.</p>'
      }</section>
      <section class="account-card"><h2>Shared snapshots</h2>
      ${
        published.shares.length
          ? published.shares
              .map(
                (
                  s,
                ) => `<article class="library-item"><div><strong>${e(s.name)}</strong><small>${e(s.kind)} · ${e(date(s.createdAt))}</small></div>
      <div class="account-actions"><a href="${e(s.url)}" target="_blank" rel="noreferrer">View</a><button data-action="link" data-token="${e(s.token)}">Copy link</button><button data-action="revoke" data-token="${e(s.token)}">Revoke</button></div></article>`,
              )
              .join('')
          : '<p>Published design and proposal links will appear here.</p>'
      }
      </section>`;
  }
  async function run(action) {
    if (busy) return;
    busy = true;
    root.setAttribute('aria-busy', 'true');
    try {
      await action();
    } catch (error) {
      output(error.message, true);
    } finally {
      busy = false;
      root.removeAttribute('aria-busy');
    }
  }
  root.addEventListener('submit', (event) => {
    if (!event.target.matches('[data-auth]')) return;
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.target));
    run(async () => {
      ({ user } = await requestJSON('/api/auth/' + (registering ? 'register' : 'login'), 'POST', fields));
      message = '';
      await draw();
    });
  });
  root.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const { action, id, version, token } = button.dataset;
    run(async () => {
      if (action === 'toggle') {
        registering = !registering;
        message = '';
        return draw();
      }
      if (action === 'logout') {
        await requestJSON('/api/auth/logout', 'POST', {});
        user = null;
        message = 'Signed out.';
        historyFor = null;
        return draw();
      }
      if (action === 'history') {
        historyFor = historyFor === id ? null : id;
        return draw();
      }
      if (action === 'open' || action === 'revision') {
        const head = await requestJSON('/api/projects/' + id);
        const snapshot =
          action === 'revision' ? await requestJSON('/api/projects/' + id + '/history/' + version) : head;
        if (typeof ctx.loadProject !== 'function') throw new Error('This editor cannot open saved projects.');
        bindProject(snapshot.project, user.id, id, head.version);
        await ctx.loadProject(snapshot.project);
        ctx.notify?.(action === 'revision' ? 'Opened historical revision.' : 'Opened saved project.');
        return;
      }
      if (action === 'save' || action === 'copy') {
        const binding = action === 'save' ? bindings()[user.id + '/' + ctx.project.id] : null;
        const known =
          binding && (await requestJSON('/api/projects')).projects.some((p) => p.id === binding.id);
        const saved = known
          ? await requestJSON('/api/projects/' + binding.id, 'PUT', {
              project: ctx.project,
              version: binding.version,
            })
          : await requestJSON('/api/projects', 'POST', { project: ctx.project });
        bindProject(ctx.project, user.id, saved.id, saved.version);
        message = 'Saved revision ' + saved.version + '.';
      }
      if (action === 'delete') {
        if (!confirm('Delete this private copy and its complete revision history?')) return;
        await requestJSON('/api/projects/' + id, 'DELETE');
        if (historyFor === id) historyFor = null;
        message = 'Private copy deleted.';
      }
      if (action === 'share') {
        if (!ctx.project.modules?.length)
          throw new Error('Add a cabinet in the designer before sharing a design.');
        const { customerSnapshot } = await import('./ops-proposal.js');
        await requestJSON('/api/shares', 'POST', { kind: 'design', project: customerSnapshot(ctx.project) });
        message = 'Snapshot link created. Anyone with the link can view it on this server.';
      }
      if (action === 'revoke') {
        await requestJSON('/api/shares/' + token, 'DELETE');
        message = 'Link revoked.';
      }
      if (action === 'link') {
        const url = new URL('/?share=' + token, location.href).href;
        try {
          await navigator.clipboard.writeText(url);
          output('Snapshot link copied.');
        } catch {
          output(url);
        }
        return;
      }
      await draw();
    });
  });
  await load();
}
