import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Manifest drift guard. `forge lint` proves the manifest is valid; this proves it still
 * declares the modules and scopes the SPEC froze (docs/SPEC.md §7.1, §7.3).
 */
const manifest = readFileSync(`${process.cwd()}/manifest.yml`, 'utf8');

const modules = [
  'jira:issuePanel',
  'jira:globalPage',
  'scheduledTrigger',
  'rovo:agent',
  'rovo:mcp',
  'action',
  'function',
];

const actionKeys = [
  'get-complaint-clock',
  'list-clocks-at-risk',
  'get-blocking-gaps',
  'get-complaint-record',
];

describe('manifest.yml', () => {
  it('declares every module in SPEC §7.1', () => {
    for (const module of modules) {
      expect(manifest, `missing module ${module}`).toMatch(new RegExp(`^\\s{2}${module}:`, 'm'));
    }
  });

  it('declares exactly the three scopes in SPEC §7.3', () => {
    const declared = [...manifest.matchAll(/^\s{4}- (\S+)$/gm)].map((match) => match[1]);
    expect(declared.sort()).toEqual(['read:jira-work', 'storage:app', 'write:jira-work']);
  });

  it('keeps the four Rovo actions GET-only', () => {
    for (const key of actionKeys) {
      expect(manifest, `missing action ${key}`).toContain(`- key: ${key}`);
    }
    const verbs = [...manifest.matchAll(/actionVerb: (\w+)/g)].map((match) => match[1]);
    expect(verbs).toHaveLength(actionKeys.length);
    expect(new Set(verbs)).toEqual(new Set(['GET']));
  });

  it('exposes exactly the four GET actions as MCP tools, with valid app.rovo metadata', () => {
    const mcp = /^ {2}rovo:mcp:\n([\s\S]*?)\n\n/m.exec(manifest)?.[1] ?? '';
    const tools = [...mcp.matchAll(/^ {8}- (\S+)$/gm)].map((match) => match[1]);
    expect(tools).toEqual(actionKeys);
    const mcpName = /^ {6}name: (.+)$/m.exec(mcp)?.[1] ?? '';
    expect(mcpName.length).toBeLessThanOrEqual(30);

    const rovo = /^ {2}rovo:\n([\s\S]*?)\n {2}id:/m.exec(manifest)?.[1] ?? '';
    const tag = /tag: (\S+)/.exec(rovo)?.[1] ?? '';
    const description = /description: (.+)/.exec(rovo)?.[1] ?? '';
    const keywords = [...rovo.matchAll(/^ {6}- (\S+)$/gm)].map((match) => match[1]);
    expect(tag.length).toBeGreaterThan(0);
    expect(tag.length).toBeLessThanOrEqual(8);
    expect(description.length).toBeGreaterThan(0);
    expect(description.length).toBeLessThanOrEqual(100);
    expect(keywords.length).toBeGreaterThan(0);
    expect(keywords.join('').length).toBeLessThanOrEqual(50);
  });

  it('keeps the Rovo agent name within the 30 character limit', () => {
    const name = /^\s{6}name: (.+)$/m.exec(manifest)?.[1] ?? '';
    expect(name).toBe('Complaint Clock Analyst');
    expect(name.length).toBeLessThanOrEqual(30);
  });

  it('keeps every UI Kit module resource key within the 23 character limit', () => {
    const resourceKeys = [...manifest.matchAll(/^ {2}- key: (\S+)$/gm)].map((match) => match[1]);
    for (const key of resourceKeys) {
      expect(key.length, `${key} is too long`).toBeLessThanOrEqual(23);
    }
  });
});
