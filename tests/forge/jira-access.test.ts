import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The access rule (SPEC §7.2) rests on how the adapter reads Jira's answer to
 * GET /rest/api/3/mypermissions. These tests pin that mapping against a fake Forge API.
 */

const calls = vi.hoisted(() => ({ paths: [] as string[], respond: (_path: string) => ({ status: 200, body: {} as unknown }) }));

vi.mock('@forge/api', () => {
  const requestJira = async (path: string) => {
    calls.paths.push(path);
    const { status, body } = calls.respond(path);
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  return {
    default: { asUser: () => ({ requestJira }), asApp: () => ({ requestJira }) },
    route: (strings: TemplateStringsArray, ...values: unknown[]) =>
      strings.reduce((path, part, index) => path + part + (index < values.length ? encodeURIComponent(String(values[index])) : ''), ''),
  };
});

const jira = await import('../../src/forge/jira');

const browse = (havePermission: boolean) => ({ status: 200, body: { permissions: { BROWSE_PROJECTS: { havePermission } } } });

beforeEach(() => {
  calls.paths.length = 0;
});

describe('canBrowseIssue', () => {
  it('asks Jira for BROWSE_PROJECTS on that issue as the user', async () => {
    calls.respond = () => browse(true);
    expect(await jira.canBrowseIssue('CC-108')).toBe(true);
    expect(calls.paths).toEqual(['/rest/api/3/mypermissions?issueKey=CC-108&permissions=BROWSE_PROJECTS']);
  });

  it('denies when Jira says the user lacks the permission', async () => {
    calls.respond = () => browse(false);
    expect(await jira.canBrowseIssue('CC-108')).toBe(false);
  });

  it('denies when Jira hides the issue behind a 404, 403 or 401', async () => {
    for (const status of [404, 403, 401]) {
      calls.respond = () => ({ status, body: {} });
      expect(await jira.canBrowseIssue('CC-108'), String(status)).toBe(false);
    }
  });

  it('reports Jira being unavailable instead of guessing', async () => {
    calls.respond = () => ({ status: 503, body: {} });
    await expect(jira.canBrowseIssue('CC-108')).rejects.toMatchObject({ code: 'JIRA_UNAVAILABLE' });
  });
});

describe('browsableProjects', () => {
  it('checks each distinct project once and keeps only the browsable ones', async () => {
    calls.respond = (path) => browse(path.includes('projectKey=CC&'));
    const allowed = await jira.browsableProjects(['CC', 'QA', 'CC', 'CC']);
    expect([...allowed]).toEqual(['CC']);
    expect(calls.paths).toHaveLength(2);
  });
});
