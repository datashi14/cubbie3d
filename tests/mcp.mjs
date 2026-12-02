import test from 'node:test';
import assert from 'node:assert/strict';
import { protocol } from '../tools/mcp.mjs';

test('MCP negotiates, lists project tools, and preserves action order', () => {
  const calls = [];
  const dispatch = protocol((mode, actions) => {
    calls.push([mode, actions]);
    return { mode };
  });
  let id = 0;
  const send = (method, params) => dispatch({ jsonrpc: '2.0', id: id++, method, params });
  assert.ok(send('tools/list').error);
  assert.equal(send('initialize', { protocolVersion: '2025-06-18' }).result.protocolVersion, '2025-06-18');
  assert.equal(dispatch({ jsonrpc: '2.0', method: 'notifications/initialized' }), undefined);
  assert.deepEqual(
    send('tools/list').result.tools.map((t) => t.name),
    ['describe_actions', 'read_project', 'preview_edits', 'apply_edits'],
  );
  const actions = [{ op: 'one' }, { op: 'two' }];
  assert.equal(send('tools/call', { name: 'preview_edits', arguments: { actions } }).result.isError, false);
  assert.equal(send('tools/call', { name: 'apply_edits', arguments: { actions } }).result.isError, false);
  assert.equal(send('tools/call', { name: 'read_project', arguments: {} }).result.isError, false);
  assert.deepEqual(calls, [
    ['preview', actions],
    ['apply', actions],
    ['read', undefined],
  ]);
});
test('MCP rejects caller-chosen files, commands, and malformed payloads', () => {
  const dispatch = protocol(() => {
    throw new Error('Invalid project edit');
  });
  dispatch({ jsonrpc: '2.0', id: 1, method: 'initialize' });
  const call = (name, args) =>
    dispatch({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } });
  for (const [tool, args] of [
    ['constructor', {}],
    ['read_project', { file: '/tmp/other' }],
    ['apply_edits', { actions: [] }],
    ['apply_edits', { actions: [{}], file: 'other' }],
  ]) {
    assert.equal(call(tool, args).error.code, -32602);
  }
  assert.equal(call('apply_edits', { actions: [{}] }).result.isError, true);
});

import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('stdio read, schema, preview and apply use the same project CLI', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'cubbie3d-mcp-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'shop design.json');
  const initial = { name: 'Wardrobe', modules: [], parts: [], room: { features: [] } };
  writeFileSync(file, JSON.stringify(initial));
  const tool = (id, name, args = {}) => ({
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: { name, arguments: args },
  });
  const session = (requests) => {
    const lines = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      ...requests,
    ];
    const result = spawnSync(
      process.execPath,
      [fileURLToPath(new URL('../tools/mcp.mjs', import.meta.url)), '--project', file],
      { encoding: 'utf8', input: lines.map((l) => JSON.stringify(l)).join('\n') + '\n' },
    );
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l))
      .slice(1)
      .map((r) => {
        assert.equal(r.result?.isError, false, JSON.stringify(r));
        return JSON.parse(r.result.content[0].text);
      });
  };
  const actions = [
    { tool: 'add_cabinet', args: { type: 'base', width: 600 } },
    { tool: 'generate_cut_list', args: {} },
  ];
  const [schema, before, preview] = session([
    tool(2, 'describe_actions'),
    tool(3, 'read_project'),
    tool(4, 'preview_edits', { actions }),
  ]);
  assert.ok(schema.edit_cabinet.parameters);
  assert.equal(before.name, 'Wardrobe');
  assert.equal(preview.applied, false);
  assert.ok(preview.project.parts.length > 0);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), initial);
  const [applied, after] = session([tool(5, 'apply_edits', { actions }), tool(6, 'read_project')]);
  assert.equal(applied.applied, true);
  assert.ok(after.plan.placed > 0);
  assert.equal(after.modules.length, 1);
});
