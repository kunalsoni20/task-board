// Tests for the built-in assistant (no API key) and the login attempt limit.
// Kept in its own file so it gets its own app and its own failed-login counter.
// They use a throwaway in-memory database, so they never touch real data.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.PGLITE_DIR = 'memory://';
process.env.LOGIN_ATTEMPT_LIMIT = '5'; // small limit so the last test can reach it quickly
delete process.env.DATABASE_URL;
delete process.env.ANTHROPIC_API_KEY; // the tests check the built-in assistant, never a paid AI service

const { initDb, closeDb } = await import('../src/db.js');
const { seedIfEmpty, DEMO_PASSWORD } = await import('../src/seed.js');
const { createApp } = await import('../src/app.js');

let server;
let base;
const tokens = {};
let website; // seeded project: owner Priya, members Priya + Rahul + Neha
let mobile;  // seeded project: owner Rahul, members Rahul + Priya (Neha is NOT a member)

async function call(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

// Ask the assistant of the Website Redesign project as the given user.
const ask = (who, question, project = website) =>
  call(`/projects/${project.id}/ai/ask`, { method: 'POST', token: tokens[who], body: { question } });

before(async () => {
  await initDb();
  await seedIfEmpty();
  server = createApp().listen(0);
  base = `http://localhost:${server.address().port}`;
  for (const name of ['priya', 'rahul', 'neha']) {
    const res = await call('/auth/login', { method: 'POST', body: { email: `${name}@board.test`, password: DEMO_PASSWORD } });
    tokens[name] = res.data.token;
  }
  const projects = (await call('/projects', { token: tokens.priya })).data;
  website = projects.find((p) => p.name === 'Website Redesign');
  mobile = projects.find((p) => p.name === 'Mobile App Launch');
});

after(async () => {
  server.close();
  await closeDb();
});

test('assistant works without an API key and reports its mode', async () => {
  const status = await call('/ai/status', { token: tokens.priya });
  assert.deepEqual(status.data, { enabled: true, mode: 'builtin' });

  const res = await ask('priya', 'Give me a summary of the project');
  assert.equal(res.status, 200);
  assert.equal(res.data.source, 'builtin');
  assert.match(res.data.answer, /2 of 9|22%/); // seed: 2 of the 9 Website Redesign tasks are done
});

test('assistant answers overdue, unassigned, priority and workload questions from the data', async () => {
  // Seed: overdue open tasks are "Write copy for About page" and "Fix broken links in footer".
  const overdue = (await ask('priya', 'Which tasks are overdue?')).data.answer;
  assert.match(overdue, /Write copy for About page/);
  assert.match(overdue, /Fix broken links in footer/);
  assert.doesNotMatch(overdue, /Design new homepage layout/); // overdue date, but already done

  // Seed: two tasks have nobody assigned.
  const unassigned = (await ask('priya', 'Which tasks are unassigned?')).data.answer;
  assert.match(unassigned, /Optimise images/);
  assert.match(unassigned, /Add SEO meta tags/);

  const high = (await ask('priya', 'Which high priority tasks are not done?')).data.answer;
  assert.match(high, /Build responsive navbar/);
  assert.match(high, /Fix broken links in footer/);
  assert.doesNotMatch(high, /Design new homepage layout/); // high priority but done

  assert.match((await ask('priya', 'Who has the most open tasks?')).data.answer, /Rahul/);
  assert.match((await ask('priya', 'What is in progress?')).data.answer, /Build responsive navbar/);
});

test('assistant answers about a person, about "me" and about a task by its title', async () => {
  // "Working on" means in progress: only Rahul's task that is in progress.
  const rahul = (await ask('priya', 'What is Rahul working on?')).data.answer;
  assert.match(rahul, /Build responsive navbar/);
  assert.doesNotMatch(rahul, /Contact form with validation/); // to do, not started yet
  assert.doesNotMatch(rahul, /Write copy for About page/);    // that one is Neha's

  // Without "working on", all of Rahul's open tasks are listed.
  const all = (await ask('priya', 'Show tasks for Rahul')).data.answer;
  assert.match(all, /Build responsive navbar/);
  assert.match(all, /Contact form with validation/);

  // "What should I work on?" is about the person asking: Priya has one open task.
  const mine = (await ask('priya', 'What should I work on?')).data.answer;
  assert.match(mine, /Fix broken links in footer/);
  assert.doesNotMatch(mine, /Build responsive navbar/);

  assert.match((await ask('neha', 'what about the navbar?')).data.answer, /Build responsive navbar/);
  assert.match((await ask('priya', 'what is due this week?')).data.answer, /Build responsive navbar|Contact form/);
});

test('assistant says so when it does not understand, and validates input', async () => {
  assert.match((await ask('priya', 'What is the weather today?')).data.answer, /did not understand/);
  assert.equal((await ask('priya', '')).status, 400);
  assert.equal((await ask('priya', 'x'.repeat(501))).status, 400);
  assert.equal((await call(`/projects/${website.id}/ai/ask`, { method: 'POST', body: { question: 'hi' } })).status, 401);
});

test('a non-member cannot ask about another project, and answers stay inside one project', async () => {
  // Neha is not a member of Mobile App Launch.
  assert.equal((await ask('neha', 'Give me a summary of the project', mobile)).status, 403);

  // Priya is a member of both projects. Each assistant only knows its own project.
  const mobileOverdue = (await ask('priya', 'Which tasks are overdue?', mobile)).data.answer;
  assert.match(mobileOverdue, /Push notification setup/);
  assert.doesNotMatch(mobileOverdue, /Fix broken links in footer/);
});

// Keep this test last: once the limit is reached, further logins are blocked.
test('login is blocked after too many failed attempts', async () => {
  const wrong = () => call('/auth/login', { method: 'POST', body: { email: 'priya@board.test', password: 'wrong' } });
  let last;
  for (let i = 0; i < 6; i++) last = await wrong();
  assert.equal(last.status, 429);
  assert.match(last.data.error, /Too many attempts/);
});
