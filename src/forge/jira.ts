/**
 * Jira REST adapter. Reads run as the user who opened the panel, so Jira applies that
 * person's permission before the app sees any issue text. Writes (labels, comments)
 * run as the app so the hourly escalation works with no user in context.
 * Routes and payloads confirmed against the Jira Cloud REST v3 OpenAPI spec.
 */

import api, { route } from '@forge/api';

export interface IssueText {
  key: string;
  summary: string;
  description: string;
  created: string;
  labels: string[];
}

export interface CommentText {
  id: string;
  authorId: string;
  created: string;
  body: string;
}

export type JiraErrorCode = 'ISSUE_NOT_FOUND' | 'JIRA_FORBIDDEN' | 'JIRA_UNAVAILABLE';

export class JiraError extends Error {
  constructor(
    readonly code: JiraErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'JiraError';
  }
}

interface AdfNode {
  type?: string;
  text?: string;
  content?: AdfNode[];
  attrs?: Record<string, unknown>;
}

/** Plain text from Atlassian Document Format, with one newline per block. */
export const adfToText = (node: unknown): string => {
  const walk = (value: unknown): string => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value;
    if (Array.isArray(value)) return value.map(walk).join('');
    const input = value as AdfNode;
    if (input.type === 'text') return input.text ?? '';
    if (input.type === 'hardBreak') return '\n';
    if (input.type === 'mention') return String(input.attrs?.text ?? '');
    if (input.type === 'inlineCard') return String(input.attrs?.url ?? '');
    if (input.type === 'emoji') return String(input.attrs?.text ?? '');
    const children = walk(input.content);
    if (input.type === 'paragraph' || input.type === 'heading' || input.type === 'listItem' || input.type === 'codeBlock') {
      return `${children}\n`;
    }
    return children;
  };
  return walk(node).replace(/\n{3,}/g, '\n\n').trim();
};

/** Minimal ADF document for a comment: one paragraph per non-empty line. */
export const textToAdf = (text: string): unknown => {
  const lines = text.split('\n').filter((line) => line.trim().length > 0);
  return {
    type: 'doc',
    version: 1,
    content: (lines.length > 0 ? lines : [' ']).map((line) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: line }],
    })),
  };
};

const errorFor = (status: number, what: string): JiraError => {
  if (status === 404) return new JiraError('ISSUE_NOT_FOUND', `${what} was not found.`);
  if (status === 401 || status === 403) return new JiraError('JIRA_FORBIDDEN', `Jira refused access to ${what}.`);
  return new JiraError('JIRA_UNAVAILABLE', `Jira returned ${status} for ${what}.`);
};

const readJson = async (
  response: { ok: boolean; status: number; json: () => Promise<unknown> },
  what: string,
): Promise<Record<string, unknown>> => {
  if (!response.ok) throw errorFor(response.status, what);
  return (await response.json()) as Record<string, unknown>;
};

export const fetchIssue = async (issueKey: string): Promise<IssueText> => {
  const response = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description,created,labels`, {
      headers: { Accept: 'application/json' },
    });
  const payload = await readJson(response, issueKey);
  const fields = (payload.fields ?? {}) as Record<string, unknown>;
  return {
    key: String(payload.key ?? issueKey),
    summary: String(fields.summary ?? ''),
    description: typeof fields.description === 'string' ? fields.description : adfToText(fields.description),
    created: String(fields.created ?? new Date().toISOString()),
    labels: Array.isArray(fields.labels) ? fields.labels.map(String) : [],
  };
};

export const fetchComments = async (issueKey: string): Promise<CommentText[]> => {
  const response = await api
    .asUser()
    .requestJira(route`/rest/api/3/issue/${issueKey}/comment?maxResults=100&orderBy=created`, {
      headers: { Accept: 'application/json' },
    });
  const payload = await readJson(response, `${issueKey} comments`);
  const comments = Array.isArray(payload.comments) ? payload.comments : [];
  return comments.map((raw) => {
    const comment = raw as Record<string, unknown>;
    const body = comment.body;
    return {
      id: String(comment.id ?? ''),
      authorId: String((comment.author as Record<string, unknown> | undefined)?.accountId ?? ''),
      created: String(comment.created ?? ''),
      body: typeof body === 'string' ? body : adfToText(body),
    };
  });
};

const hasBrowsePermission = async (
  response: { ok: boolean; status: number; json: () => Promise<unknown> },
  what: string,
): Promise<boolean> => {
  // 404 is how Jira says "does not exist or you cannot see it"; both mean no access.
  if (response.status === 401 || response.status === 403 || response.status === 404) return false;
  const payload = await readJson(response, what);
  const permissions = (payload.permissions ?? {}) as Record<string, { havePermission?: boolean } | undefined>;
  return permissions.BROWSE_PROJECTS?.havePermission === true;
};

/**
 * Whether the calling user can browse this issue, checked by Jira itself
 * (GET /rest/api/3/mypermissions, read:jira-work). Records live in app storage, so
 * this is what stops one user reading or changing the record of an issue they cannot see.
 */
export const canBrowseIssue = async (issueKey: string): Promise<boolean> => {
  const response = await api
    .asUser()
    .requestJira(route`/rest/api/3/mypermissions?issueKey=${issueKey}&permissions=BROWSE_PROJECTS`, {
      headers: { Accept: 'application/json' },
    });
  return hasBrowsePermission(response, `permissions on ${issueKey}`);
};

/** The subset of these projects the calling user can browse: one check per distinct project. */
export const browsableProjects = async (projectKeys: readonly string[]): Promise<Set<string>> => {
  const distinct = [...new Set(projectKeys)];
  const checks = await Promise.all(
    distinct.map(async (projectKey) => {
      const response = await api
        .asUser()
        .requestJira(route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=BROWSE_PROJECTS`, {
          headers: { Accept: 'application/json' },
        });
      return (await hasBrowsePermission(response, `permissions on ${projectKey}`)) ? projectKey : undefined;
    }),
  );
  return new Set(checks.filter((projectKey): projectKey is string => projectKey !== undefined));
};

export const addLabel = async (issueKey: string, label: string): Promise<void> => {
  const response = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ update: { labels: [{ add: label }] } }),
  });
  if (!response.ok) throw errorFor(response.status, `label on ${issueKey}`);
};

export const removeLabel = async (issueKey: string, label: string): Promise<void> => {
  const response = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ update: { labels: [{ remove: label }] } }),
  });
  if (!response.ok) throw errorFor(response.status, `label on ${issueKey}`);
};

export const addComment = async (issueKey: string, text: string): Promise<string> => {
  const response = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ body: textToAdf(text) }),
  });
  const payload = await readJson(response, `comment on ${issueKey}`);
  return String(payload.id ?? '');
};
