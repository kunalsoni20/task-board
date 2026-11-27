// API tests. Run with: npm test
// They use a throwaway in-memory database, so they never touch real data.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.PGLITE_DIR = 'memory://';
delete process.env.DATABASE_URL;

const { initDb, closeDb } = await import('../src/db.js');
const { seedIfEmpty, DEMO_PASSWORD } = await import('../src/seed.js');
const { createApp } = await import('../src/app.js');

let server;
let base;
const tokens = {}; // login token per demo user: priya, rahul, neha
const ids = {};    // user id per demo user
let website;       // seeded project: owner Priya, members Priya + Rahul + Neha
let mobile;        // seeded project: owner Rahul, members Rahul + Priya (Neha is NOT a member)

// Small fetch helper: returns the status code and the parsed JSON body.
async function call(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

before(async () => {
  await initDb();
  await seedIfEmpty();
  server = createApp().listen(0); // port 0 = any free port
  base = `http://localhost:${server.address().port}`;
  for (const name of ['priya', 'rahul', 'neha']) {
    const res = await call('/auth/login', { method: 'POST', body: { email: `${name}@board.test`, password: DEMO_PASSWORD } });
    tokens[name] = res.data.token;
    ids[name] = res.data.user.id;
  }
  const projects = (await call('/projects', { token: tokens.priya })).data;
  website = projects.find((p) => p.name === 'Website Redesign');
  mobile = projects.find((p) => p.name === 'Mobile App Launch');
});

after(async () => {
  server.close();
  await closeDb();
});

test('login fails with a wrong password or unknown email', async () => {
  const wrong = await call('/auth/login', { method: 'POST', body: { email: 'priya@board.test', password: 'wrong' } });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.data.error, 'Wrong email or password');
  const unknown = await call('/auth/login', { method: 'POST', body: { email: 'nobody@board.test', password: DEMO_PASSWORD } });
  assert.equal(unknown.status, 401);
});

test('routes need a login token', async () => {
  assert.equal((await call('/projects')).status, 401);
  assert.equal((await call('/projects', { token: 'not-a-real-token' })).status, 401);
  assert.equal((await call(`/projects/${website.id}/tasks`)).status, 401);
  assert.equal((await call('/auth/me')).status, 401);
});

test('register validates input, rejects duplicate emails and logs the new user in', async () => {
  const bad = await call('/auth/register', { method: 'POST', body: { name: 'A', email: 'not-an-email', password: 'secret1' } });
  assert.equal(bad.status, 400);
  const short = await call('/auth/register', { method: 'POST', body: { name: 'A', email: 'a@board.test', password: '123' } });
  assert.equal(short.status, 400);
  const dup = await call('/auth/register', { method: 'POST', body: { name: 'P', email: 'priya@board.test', password: 'secret1' } });
  assert.equal(dup.status, 409);

  const ok = await call('/auth/register', { method: 'POST', body: { name: 'Amit Kumar', email: 'Amit@Board.test', password: 'secret1' } });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.user.email, 'amit@board.test');
  assert.equal(ok.data.user.password_hash, undefined);
  const me = await call('/auth/me', { token: ok.data.token });
  assert.equal(me.data.name, 'Amit Kumar');
  // A brand new user belongs to no projects yet.
  assert.deepEqual((await call('/projects', { token: ok.data.token })).data, []);
});

test('a user sees only the projects they belong to, with task counts', async () => {
  assert.equal(website.task_count, 9);
  assert.equal(website.done_count, 2);
  assert.equal(website.member_count, 3);
  assert.equal(mobile.task_count, 5);

  const neha = (await call('/projects', { token: tokens.neha })).data;
  assert.ok(neha.some((p) => p.id === website.id));
  assert.ok(!neha.some((p) => p.id === mobile.id));
});

test('a non-member gets 403 on another project, its tasks and its comments', async () => {
  const t = tokens.neha;
  assert.equal((await call(`/projects/${mobile.id}`, { token: t })).status, 403);
  assert.equal((await call(`/projects/${mobile.id}/tasks`, { token: t })).status, 403);
  const create = await call(`/projects/${mobile.id}/tasks`, { method: 'POST', token: t, body: { title: 'Sneaky' } });
  assert.equal(create.status, 403);

  const task = (await call(`/projects/${mobile.id}/tasks`, { token: tokens.rahul })).data[0];
  assert.equal((await call(`/tasks/${task.id}`, { token: t })).status, 403);
  assert.equal((await call(`/tasks/${task.id}`, { method: 'PATCH', token: t, body: { status: 'done' } })).status, 403);
  assert.equal((await call(`/tasks/${task.id}`, { method: 'DELETE', token: t })).status, 403);
  assert.equal((await call(`/tasks/${task.id}/comments`, { token: t })).status, 403);
  assert.equal((await call(`/tasks/${task.id}/comments`, { method: 'POST', token: t, body: { body: 'hi' } })).status, 403);

  // Things that do not exist give 404, and a bad id gives 400.
  assert.equal((await call('/projects/99999', { token: t })).status, 404);
  assert.equal((await call('/tasks/99999', { token: t })).status, 404);
  assert.equal((await call('/tasks/abc', { token: t })).status, 400);
});

test('project create validates the name and makes the creator owner and member', async () => {
  assert.equal((await call('/projects', { method: 'POST', token: tokens.neha, body: { name: '  ' } })).status, 400);
  const created = await call('/projects', { method: 'POST', token: tokens.neha, body: { name: 'Neha project', description: 'Test' } });
  assert.equal(created.status, 201);
  assert.equal(created.data.owner_id, ids.neha);

  const detail = await call(`/projects/${created.data.id}`, { token: tokens.neha });
  assert.equal(detail.data.members.length, 1);
  assert.equal(detail.data.members[0].is_owner, true);
  // Nobody else can see it.
  assert.equal((await call(`/projects/${created.data.id}`, { token: tokens.priya })).status, 403);
});

test('only the owner can add members, remove members, rename or delete the project', async () => {
  const p = (await call('/projects', { method: 'POST', token: tokens.priya, body: { name: 'Owner rules' } })).data;
  const url = `/projects/${p.id}`;

  // Owner adds Rahul (email is not case sensitive).
  const added = await call(`${url}/members`, { method: 'POST', token: tokens.priya, body: { email: 'RAHUL@board.test' } });
  assert.equal(added.status, 201);
  assert.equal(added.data.length, 2);
  // Validation on the add-member endpoint.
  assert.equal((await call(`${url}/members`, { method: 'POST', token: tokens.priya, body: {} })).status, 400);
  assert.equal((await call(`${url}/members`, { method: 'POST', token: tokens.priya, body: { email: 'ghost@board.test' } })).status, 404);
  assert.equal((await call(`${url}/members`, { method: 'POST', token: tokens.priya, body: { email: 'rahul@board.test' } })).status, 409);

  // Rahul is a member but not the owner: all owner actions give 403.
  assert.equal((await call(`${url}/members`, { method: 'POST', token: tokens.rahul, body: { email: 'neha@board.test' } })).status, 403);
  assert.equal((await call(`${url}/members/${ids.priya}`, { method: 'DELETE', token: tokens.rahul })).status, 403);
  assert.equal((await call(url, { method: 'PATCH', token: tokens.rahul, body: { name: 'Hacked' } })).status, 403);
  assert.equal((await call(url, { method: 'DELETE', token: tokens.rahul })).status, 403);

  // Owner renames.
  const renamed = await call(url, { method: 'PATCH', token: tokens.priya, body: { name: 'Renamed' } });
  assert.equal(renamed.data.name, 'Renamed');
  assert.equal((await call(url, { method: 'PATCH', token: tokens.priya, body: { name: '' } })).status, 400);

  // Removing a member unassigns their tasks and takes away their access.
  const task = (await call(`${url}/tasks`, { method: 'POST', token: tokens.priya, body: { title: 'For Rahul', assignee_id: ids.rahul } })).data;
  assert.equal(task.assignee_name, 'Rahul Verma');
  assert.equal((await call(`${url}/members/${ids.priya}`, { method: 'DELETE', token: tokens.priya })).status, 400); // owner stays
  const removed = await call(`${url}/members/${ids.rahul}`, { method: 'DELETE', token: tokens.priya });
  assert.equal(removed.status, 200);
  assert.equal(removed.data.length, 1);
  assert.equal((await call(`/tasks/${task.id}`, { token: tokens.priya })).data.assignee_id, null);
  assert.equal((await call(`${url}/tasks`, { token: tokens.rahul })).status, 403);
  assert.equal((await call(`${url}/members/${ids.rahul}`, { method: 'DELETE', token: tokens.priya })).status, 404);

  // Owner deletes. The project and its tasks are gone.
  assert.equal((await call(url, { method: 'DELETE', token: tokens.priya })).status, 200);
  assert.equal((await call(url, { token: tokens.priya })).status, 404);
  assert.equal((await call(`/tasks/${task.id}`, { token: tokens.priya })).status, 404);
});

test('task create validates title, status, priority, due date and assignee', async () => {
  // A separate project so the seeded task counts stay the same for the other tests.
  const p = (await call('/projects', { method: 'POST', token: tokens.rahul, body: { name: 'Validation' } })).data;
  await call(`/projects/${p.id}/members`, { method: 'POST', token: tokens.rahul, body: { email: 'priya@board.test' } });
  const post = (body) => call(`/projects/${p.id}/tasks`, { method: 'POST', token: tokens.rahul, body });

  assert.equal((await post({})).status, 400);
  assert.equal((await post({ title: '   ' })).status, 400);
  assert.equal((await post({ title: 'x'.repeat(151) })).status, 400);
  assert.equal((await post({ title: 'T', status: 'finished' })).status, 400);
  assert.equal((await post({ title: 'T', priority: 'urgent' })).status, 400);
  assert.equal((await post({ title: 'T', due_date: '31-12-2026' })).status, 400);
  assert.equal((await post({ title: 'T', due_date: '2026-02-31' })).status, 400);

  // Neha is not a member of this project, so she cannot be the assignee.
  const notMember = await post({ title: 'T', assignee_id: ids.neha });
  assert.equal(notMember.status, 400);
  assert.equal(notMember.data.error, 'Assignee must be a member of this project');

  // A valid task gets the defaults and remembers who created it.
  const ok = await post({ title: '  Valid task  ', assignee_id: ids.priya, due_date: '2030-01-15' });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.title, 'Valid task');
  assert.equal(ok.data.status, 'todo');
  assert.equal(ok.data.priority, 'medium');
  assert.equal(ok.data.due_date, '2030-01-15');
  assert.equal(ok.data.assignee_name, 'Priya Sharma');
  assert.equal(ok.data.created_by, ids.rahul);
});

test('any member can edit, move and delete a task; bad values are rejected', async () => {
  const p = (await call('/projects', { method: 'POST', token: tokens.priya, body: { name: 'Moving' } })).data;
  await call(`/projects/${p.id}/members`, { method: 'POST', token: tokens.priya, body: { email: 'rahul@board.test' } });
  const created = await call(`/projects/${p.id}/tasks`, {
    method: 'POST', token: tokens.priya, body: { title: 'Move me', priority: 'low', due_date: '2030-03-10' },
  });
  const url = `/tasks/${created.data.id}`;
  // Rahul is a member, not the owner and not the creator. He can still do everything.
  const patch = (body) => call(url, { method: 'PATCH', token: tokens.rahul, body });

  // Move: only the status is sent, everything else stays the same.
  const moved = await patch({ status: 'in_progress' });
  assert.equal(moved.status, 200);
  assert.equal(moved.data.status, 'in_progress');
  assert.equal(moved.data.title, 'Move me');
  assert.equal(moved.data.priority, 'low');
  assert.equal(moved.data.due_date, '2030-03-10');

  assert.equal((await patch({ status: 'archived' })).status, 400);
  assert.equal((await patch({ priority: 'URGENT' })).status, 400);
  assert.equal((await patch({ title: '' })).status, 400);
  assert.equal((await patch({ assignee_id: ids.neha })).status, 400); // not a member
  assert.equal((await patch({ assignee_id: 99999 })).status, 400);
  assert.equal((await patch({ due_date: 'tomorrow' })).status, 400);

  // Edit several fields, then clear the assignee and due date again.
  const edited = await patch({ title: 'Edited', description: 'More detail', assignee_id: ids.rahul, due_date: '2030-05-01', priority: 'high' });
  assert.equal(edited.data.title, 'Edited');
  assert.equal(edited.data.assignee_id, ids.rahul);
  assert.equal(edited.data.due_date, '2030-05-01');
  const cleared = await patch({ assignee_id: null, due_date: null });
  assert.equal(cleared.data.assignee_id, null);
  assert.equal(cleared.data.due_date, null);
  assert.equal(cleared.data.status, 'in_progress');

  assert.equal((await call(url, { method: 'DELETE', token: tokens.rahul })).status, 200);
  assert.equal((await call(url, { token: tokens.priya })).status, 404);
});

test('task filters: assignee, priority, status and text search', async () => {
  // Uses the 5 seeded tasks of the mobile project, which no other test changes.
  const url = `/projects/${mobile.id}/tasks`;
  const list = async (qs) => (await call(`${url}?${qs}`, { token: tokens.priya })).data;

  assert.equal((await list('')).length, 5);
  const high = await list('priority=high');
  assert.equal(high.length, 2);
  assert.ok(high.every((t) => t.priority === 'high'));

  const rahul = await list(`assignee=${ids.rahul}`);
  assert.equal(rahul.length, 2);
  assert.ok(rahul.every((t) => t.assignee_id === ids.rahul));
  assert.equal((await list('assignee=none')).length, 1);

  assert.equal((await list('status=todo')).length, 3);
  assert.equal((await list(`assignee=${ids.priya}&priority=low`)).length, 1);

  const search = await list('search=LOGIN');
  assert.equal(search.length, 1);
  assert.equal(search[0].title, 'Implement login screen');
  assert.equal((await list('search=shared sheet')).length, 1); // matches the description
  assert.equal((await list('search=zzzz')).length, 0);

  assert.equal((await call(`${url}?priority=urgent`, { token: tokens.priya })).status, 400);
  assert.equal((await call(`${url}?assignee=abc`, { token: tokens.priya })).status, 400);
});

test('comments: members can add, only the author or the project owner can delete', async () => {
  // Website project: owner Priya, members Rahul and Neha.
  const task = (await call(`/projects/${website.id}/tasks`, { method: 'POST', token: tokens.priya, body: { title: 'Comment test' } })).data;
  const url = `/tasks/${task.id}/comments`;

  assert.equal((await call(url, { method: 'POST', token: tokens.rahul, body: { body: '   ' } })).status, 400);
  const c1 = await call(url, { method: 'POST', token: tokens.rahul, body: { body: 'First comment' } });
  assert.equal(c1.status, 201);
  assert.equal(c1.data.author_name, 'Rahul Verma');
  const c2 = await call(url, { method: 'POST', token: tokens.neha, body: { body: 'Second comment' } });
  const c3 = await call(url, { method: 'POST', token: tokens.neha, body: { body: 'Third comment' } });

  const list = await call(url, { token: tokens.priya });
  assert.deepEqual(list.data.map((c) => c.body), ['First comment', 'Second comment', 'Third comment']);
  assert.equal((await call(`/tasks/${task.id}`, { token: tokens.priya })).data.comment_count, 3);

  // Neha is a member but neither the author of c1 nor the owner.
  assert.equal((await call(`/comments/${c1.data.id}`, { method: 'DELETE', token: tokens.neha })).status, 403);
  // The author can delete their own comment.
  assert.equal((await call(`/comments/${c1.data.id}`, { method: 'DELETE', token: tokens.rahul })).status, 200);
  // The project owner can delete anyone's comment.
  assert.equal((await call(`/comments/${c2.data.id}`, { method: 'DELETE', token: tokens.priya })).status, 200);
  assert.equal((await call(`/comments/${c2.data.id}`, { method: 'DELETE', token: tokens.priya })).status, 404);

  // A comment in the mobile project cannot be deleted by a non-member.
  const mobileTask = (await call(`/projects/${mobile.id}/tasks`, { token: tokens.rahul })).data[0];
  const mc = await call(`/tasks/${mobileTask.id}/comments`, { method: 'POST', token: tokens.priya, body: { body: 'Mobile comment' } });
  assert.equal((await call(`/comments/${mc.data.id}`, { method: 'DELETE', token: tokens.neha })).status, 403);

  // Deleting the task removes the remaining comments with it.
  assert.equal((await call(`/tasks/${task.id}`, { method: 'DELETE', token: tokens.priya })).status, 200);
  assert.equal((await call(`/comments/${c3.data.id}`, { method: 'DELETE', token: tokens.neha })).status, 404);
});

test('unknown routes and broken JSON return JSON errors', async () => {
  const missing = await call('/nope', { token: tokens.priya });
  assert.equal(missing.status, 404);
  assert.ok(missing.data.error);

  const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{broken' });
  assert.equal(res.status, 400);
  assert.ok((await res.json()).error);
});

test('huge numbers in ids and fields return 400 instead of a server error', async () => {
  assert.equal((await call('/projects/99999999999999999999', { token: tokens.priya })).status, 400);
  assert.equal((await call('/tasks/99999999999999999999', { token: tokens.priya })).status, 400);
  const task = await call(`/projects/${website.id}/tasks`, {
    method: 'POST', token: tokens.priya, body: { title: 'Huge assignee', assignee_id: 99999999999 },
  });
  assert.equal(task.status, 400);
});
