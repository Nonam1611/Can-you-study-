import http from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../server/app.ts';
import { openDatabase, type EduQuestDatabase } from '../server/db/database.ts';

describe('EduQuest MCP Server (Streamable HTTP + RBAC Tokens)', () => {
  let db: EduQuestDatabase;
  let server: http.Server;
  let baseUrl = '';
  let studentToken = '';
  let teacherToken = '';
  let adminToken = '';

  beforeAll(async () => {
    db = openDatabase(':memory:');
    const app = createApiApp({
      db,
      authRateLimitMax: 200,
      seed: true,
    });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });

    const regStudent = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'mcp-student@eduquest.vn',
        password: 'Password123!',
        displayName: 'Học sinh MCP',
      }),
    });
    studentToken = ((await regStudent.json()) as { data: { token: string } }).data.token;

    const regAdmin = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'mcp-admin@eduquest.vn',
        password: 'Password123!',
        displayName: 'Admin MCP',
      }),
    });
    adminToken = ((await regAdmin.json()) as { data: { token: string } }).data.token;
    await fetch(`${baseUrl}/api/auth/claim-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({}),
    });

    const regTeacher = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'mcp-teacher@eduquest.vn',
        password: 'Password123!',
        displayName: 'Teacher MCP',
      }),
    });
    const teacherJson = (await regTeacher.json()) as {
      data: { token: string; user: { id: string } };
    };
    teacherToken = teacherJson.data.token;
    await fetch(`${baseUrl}/api/admin/users/${teacherJson.data.user.id}/role`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ role: 'TEACHER' }),
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  it('rejects unauthenticated requests to /api/mcp and blocks STUDENT from requesting author scope', async () => {
    const unauth = await fetch(`${baseUrl}/api/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' }),
    });
    expect(unauth.status).toBe(401);
    expect(unauth.headers.get('www-authenticate')).toContain('Bearer');

    const forbiddenScope = await fetch(`${baseUrl}/api/mcp/tokens`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ name: 'Sneaky Client', scopes: ['read', 'author'] }),
    });
    expect(forbiddenScope.status).toBe(403);
  });

  it('connects an official MCP client with student token, executes tools/resources, and honors revocation', async () => {
    const createRes = await fetch(`${baseUrl}/api/mcp/tokens`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ name: 'Claude Desktop Test', scopes: ['read'] }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      ok: true;
      data: { token: { id: string; tokenPrefix: string }; rawToken: string };
    };
    expect(created.data.rawToken.startsWith('eq_mcp_')).toBe(true);

    // Connect official MCP SDK Client over StreamableHTTPClientTransport
    const client = new Client({ name: 'vitest-mcp-client', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/api/mcp`), {
      requestInit: {
        headers: {
          Authorization: `Bearer ${created.data.rawToken}`,
        },
      },
    });
    await client.connect(transport);

    const toolsList = await client.listTools();
    const toolNames = toolsList.tools.map((t) => t.name);
    expect(toolNames).toContain('list_subjects');
    expect(toolNames).toContain('get_course_curriculum');
    expect(toolNames).toContain('get_my_learning_progress');
    expect(toolNames).not.toContain('list_authoring_questions');
    expect(toolNames).not.toContain('create_draft_lesson');

    const subjectsResult = await client.callTool({ name: 'list_subjects', arguments: {} });
    const subjectsPayload = JSON.parse(
      (subjectsResult.content as Array<{ type: string; text: string }>)[0].text,
    ) as { subjects: Array<{ slug: string }> };
    expect(subjectsPayload.subjects.length).toBe(4);

    const curriculumResult = await client.callTool({
      name: 'get_course_curriculum',
      arguments: { courseSlug: 'hoa-hoc-10-kntt' },
    });
    const curriculumPayload = JSON.parse(
      (curriculumResult.content as Array<{ type: string; text: string }>)[0].text,
    ) as { course: { slug: string }; units: Array<{ lessons: unknown[] }> };
    expect(curriculumPayload.course.slug).toBe('hoa-hoc-10-kntt');
    expect(curriculumPayload.units.length).toBeGreaterThan(0);

    const resourceRead = await client.readResource({ uri: 'eduquest://user/overview' });
    expect(resourceRead.contents[0].mimeType).toBe('application/json');

    await transport.close();

    // Revoke token and confirm immediate rejection
    const revokeRes = await fetch(`${baseUrl}/api/mcp/tokens/${created.data.token.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    expect(revokeRes.status).toBe(200);

    const rejectedAfterRevoke = await fetch(`${baseUrl}/api/mcp`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${created.data.rawToken}` },
    });
    expect(rejectedAfterRevoke.status).toBe(401);
  });

  it('exposes teacher authoring tools with author scope and forces DRAFT status on create_draft_lesson', async () => {
    const createRes = await fetch(`${baseUrl}/api/mcp/tokens`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({ name: 'Teacher Cursor', scopes: ['read', 'author'] }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { data: { rawToken: string } };

    const client = new Client({ name: 'teacher-mcp-client', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/api/mcp`), {
      requestInit: {
        headers: {
          Authorization: `Bearer ${created.data.rawToken}`,
        },
      },
    });
    await client.connect(transport);

    const toolsList = await client.listTools();
    const toolNames = toolsList.tools.map((t) => t.name);
    expect(toolNames).toContain('list_authoring_questions');
    expect(toolNames).toContain('create_draft_lesson');

    const unitRow = db.prepare('SELECT id FROM units LIMIT 1').get() as { id: string };
    const draftRes = await client.callTool({
      name: 'create_draft_lesson',
      arguments: {
        unitId: unitRow.id,
        slug: 'bai-hoc-mcp-draft',
        title: 'Bài học nháp tạo qua MCP',
        summary: 'Bài học thử nghiệm được trợ lý AI tạo dưới trạng thái bản nháp.',
        lessonType: 'CONCEPT',
        estimatedMinutes: 12,
        learningObjectives: ['Nắm được cấu trúc bài học MCP'],
        sortOrder: 99,
      },
    });
    const draftPayload = JSON.parse(
      (draftRes.content as Array<{ type: string; text: string }>)[0].text,
    ) as { created: boolean; lesson: { publicationStatus: string; isPublished: boolean } };
    expect(draftPayload.created).toBe(true);
    expect(draftPayload.lesson.publicationStatus).toBe('DRAFT');
    expect(draftPayload.lesson.isPublished).toBe(false);

    await transport.close();
  });
});
