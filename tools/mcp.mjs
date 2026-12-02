// A stdio MCP client launches one process for one operator-selected project file.
import { spawnSync } from 'node:child_process';
import { realpathSync, statSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const version = '2025-06-18';
const editCLI = fileURLToPath(new URL('./edit-project.mjs', import.meta.url));
const empty = { type: 'object', properties: {}, additionalProperties: false };
const actionItem = {
  type: 'object',
  required: ['tool', 'args'],
  additionalProperties: false,
  properties: { tool: { type: 'string' }, args: { type: 'object' } },
};
const actionInput = {
  type: 'object',
  required: ['actions'],
  additionalProperties: false,
  properties: {
    actions: {
      type: 'array',
      minItems: 1,
      maxItems: 60,
      items: actionItem,
      description: 'Use describe_actions for available tool names and argument schemas.',
    },
  },
};
const commands = {
  describe_actions: {
    command: 'schema',
    description: 'Get the action catalogue and JSON argument schemas supported by this editor.',
  },
  read_project: {
    command: 'read',
    description: 'Read the project file chosen by the operator, including module IDs and model state.',
  },
  preview_edits: {
    command: 'preview',
    description: 'Validate and preview the effects of an ordered action list on the chosen file.',
  },
  apply_edits: {
    command: 'apply',
    description: 'Apply ordered edits to the chosen project file and save the updated design.',
  },
};

function response(id, result) {
  return { jsonrpc: '2.0', id, result };
}
function error(id, code, message) {
  return { jsonrpc: '2.0', id, error: { code, message } };
}
function toolText(value, isError = false) {
  return {
    content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }],
    isError,
  };
}

export function protocol(
  execute,
  actionHelp = 'Call describe_actions to inspect action names and parameters.',
) {
  let initialized = false;
  return (request) => {
    if (
      !request ||
      typeof request !== 'object' ||
      Array.isArray(request) ||
      request.jsonrpc !== '2.0' ||
      typeof request.method !== 'string'
    ) {
      return error(null, -32600, 'Invalid JSON-RPC request.');
    }
    const { id, method, params = {} } = request;
    if (id === undefined) return;
    if (method === 'ping') return response(id, {});
    if (method === 'initialize') {
      if (initialized) return error(id, -32600, 'Session already initialized.');
      initialized = true;
      return response(id, {
        protocolVersion: version,
        capabilities: { tools: {} },
        serverInfo: { name: 'cubbie3d', version: '0.1.0' },
        instructions:
          'This session edits one project file selected at launch. Read its state before proposing changes. Preview or apply actions using the same editor as the browser. ' +
          actionHelp,
      });
    }
    if (!initialized) return error(id, -32002, 'Initialize the connection first.');
    if (method === 'tools/list') {
      const tools = Object.entries(commands).map(([name, { command, description }]) => ({
        name,
        description,
        inputSchema: ['read', 'schema'].includes(command) ? empty : actionInput,
        annotations: {
          readOnlyHint: command !== 'apply',
          openWorldHint: false,
          destructiveHint: command === 'apply',
        },
      }));
      return response(id, { tools });
    }
    if (method !== 'tools/call') return error(id, -32601, 'Method unavailable.');
    if (!params || !Object.hasOwn(commands, params.name)) return error(id, -32602, 'Unknown tool.');
    const { command } = commands[params.name],
      args = params.arguments ?? {};
    if (!args || typeof args !== 'object' || Array.isArray(args))
      return error(id, -32602, 'Expected an arguments object.');
    const keys = Object.keys(args);
    const noArgs = command === 'read' || command === 'schema';
    if (
      noArgs
        ? keys.length !== 0
        : keys.length !== 1 ||
          !Array.isArray(args.actions) ||
          !args.actions.length ||
          !args.actions.every((a) => a && typeof a === 'object' && !Array.isArray(a))
    ) {
      return error(
        id,
        -32602,
        noArgs ? 'This tool has no parameters.' : 'Provide an array of edits under actions.',
      );
    }
    try {
      return response(id, toolText(execute(command, args.actions)));
    } catch (err) {
      return response(id, toolText(err.message, true));
    }
  };
}

export function bindEditor(file) {
  const target = realpathSync(resolve(file));
  if (!statSync(target).isFile()) throw new Error('Select a project JSON file.');
  return (mode, actions) => {
    if (realpathSync(target) !== target) throw new Error('The configured path now points to another file.');
    const result = spawnSync(process.execPath, [editCLI, mode, target], {
      input: actions === undefined ? '' : JSON.stringify(actions),
      encoding: 'utf8',
      maxBuffer: 24 * 1024 * 1024,
      timeout: 60000,
    });
    if (result.error) throw result.error;
    if (result.status !== 0)
      throw new Error(result.stderr.trim() || result.stdout.trim() || 'Project command failed.');
    return JSON.parse(result.stdout);
  };
}

export async function serve(file, help) {
  const dispatch = protocol(bindEditor(file), help);
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity, terminal: false });
  for await (const line of input) {
    if (!line.trim()) continue;
    let output;
    try {
      output = dispatch(JSON.parse(line));
    } catch {
      output = error(null, -32700, 'Could not parse JSON-RPC message.');
    }
    if (output) process.stdout.write(JSON.stringify(output) + '\n');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.length !== 4 || process.argv[2] !== '--project') {
    process.stderr.write('Usage: node tools/mcp.mjs --project /absolute/path/to/design.json\n');
    process.exitCode = 2;
  } else {
    try {
      await serve(process.argv[3]);
    } catch (err) {
      process.stderr.write(err.message + '\n');
      process.exitCode = 1;
    }
  }
}
