#!/usr/bin/env node
// Minimal JSON-RPC client for the Forge MCP server (SSE transport).
// usage: node mcp.mjs <toolName> [jsonArgs]
const ENDPOINT = 'https://mcp.atlassian.com/v1/forge/mcp';

async function rpc(method, params) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const text = await res.text();
  const payload = text
    .split('\n')
    .filter((l) => l.startsWith('data: '))
    .map((l) => l.slice(6))
    .join('');
  if (!payload) throw new Error('no data frame in response:\n' + text.slice(0, 500));
  const j = JSON.parse(payload);
  if (j.error) throw new Error(JSON.stringify(j.error));
  return j.result;
}

const [tool, args] = process.argv.slice(2);

if (!tool) {
  const r = await rpc('tools/list', {});
  for (const t of r.tools) {
    console.log(`### ${t.name}`);
    console.log((t.description || '').split('\n')[0].slice(0, 200));
    console.log('schema:', JSON.stringify(t.inputSchema).slice(0, 600));
    console.log();
  }
} else {
  const r = await rpc('tools/call', {
    name: tool,
    arguments: JSON.parse(args || '{}'),
  });
  for (const c of r.content || []) {
    console.log(c.type === 'text' ? c.text : JSON.stringify(c));
  }
}
