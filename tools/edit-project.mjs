import { readFile, writeFile, rename, unlink, stat, open } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { executeCommands, commands, projectContext } from '../public/commands.js';
const [method, file] = process.argv.slice(2);
async function run() {
  if (method === 'schema') return commands;
  if (!['read', 'preview', 'apply'].includes(method) || !file)
    throw Error('Usage: edit-project.mjs schema | read|preview|apply FILE');
  const path = resolve(file),
    lock = path + '.cubbie-lock';
  let handle;
  if (method === 'apply') handle = await open(lock, 'wx', 0o600);
  try {
    const source = await readFile(path, 'utf8');
    if (source.length > 8000000) throw Error('Project file exceeds 8 MB.');
    const document = JSON.parse(source),
      p = document.project ?? document;
    if (!p.name || !Array.isArray(p.parts) || !Array.isArray(p.modules))
      throw Error('Choose an exported project JSON file.');
    if (method === 'read') return projectContext(p);
    let input = '';
    for await (const chunk of process.stdin) {
      input += chunk;
      if (input.length > 262144) throw Error('Too many input bytes');
    }
    const { project: result, reports, changed } = executeCommands(p, JSON.parse(input));
    if (method === 'apply' && changed) {
      const tmp = path + '.' + randomUUID() + '.tmp';
      try {
        await writeFile(
          tmp,
          JSON.stringify(document.project ? { ...document, project: result } : result, null, 2) + '\n',
          { flag: 'wx', mode: (await stat(path)).mode },
        );
        if ((await readFile(path, 'utf8')) !== source) throw Error('Project changed while applying edits.');
        await rename(tmp, path);
      } finally {
        await unlink(tmp).catch(() => {});
      }
    }
    return {
      applied: method === 'apply' && changed,
      project: result,
      reports,
      summary: projectContext(result).plan,
    };
  } finally {
    if (handle) {
      await handle.close();
      await unlink(lock);
    }
  }
}
try {
  console.log(JSON.stringify(await run()));
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
