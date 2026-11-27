// Demo data. Runs automatically the first time the server starts with an empty database,
// so the app has something to show. Demo logins are listed in the README.
import bcrypt from 'bcryptjs';
import { query, transaction } from './db.js';

export const DEMO_PASSWORD = 'Demo@123';

// [name, email]
const USERS = [
  ['Priya Sharma', 'priya@board.test'],
  ['Rahul Verma', 'rahul@board.test'],
  ['Neha Patel', 'neha@board.test'],
];

// [name, description, owner (index in USERS), members (indexes in USERS, owner included)]
const PROJECTS = [
  ['Website Redesign', 'New marketing site with a fresh look and faster pages.', 0, [0, 1, 2]],
  ['Mobile App Launch', 'Everything needed to ship version 1.0 of the mobile app.', 1, [1, 0]],
];

// [project index, title, description, status, priority, assignee index or null,
//  due date in days from today (negative = overdue, null = no date), creator index]
const TASKS = [
  [0, 'Design new homepage layout', 'Hero section, feature grid and footer. Share the Figma link when ready.', 'done', 'high', 2, -6, 0],
  [0, 'Set up project repository', 'Create the repo, add a README and branch rules.', 'done', 'medium', 1, -10, 0],
  [0, 'Build responsive navbar', 'Collapses into a menu button below 768px.', 'in_progress', 'high', 1, 2, 0],
  [0, 'Write copy for About page', 'Around 300 words. Keep the tone friendly.', 'in_progress', 'low', 2, -2, 0],
  [0, 'Contact form with validation', 'Name, email and message. Show clear error messages.', 'todo', 'medium', 1, 5, 1],
  [0, 'Optimise images for faster loading', 'Convert large PNG files to WebP and add lazy loading.', 'todo', 'low', null, null, 2],
  [0, 'Fix broken links in footer', 'Privacy and Terms links return 404.', 'todo', 'high', 0, -1, 2],
  [0, 'Add SEO meta tags', 'Title, description and Open Graph tags on every page.', 'todo', 'medium', null, 9, 0],
  [0, 'Cross-browser testing', 'Check Chrome, Firefox, Safari and Edge.', 'todo', 'medium', 2, 12, 0],
  [1, 'Finalise app icon and splash screen', 'Export all the sizes the stores ask for.', 'done', 'medium', 0, -4, 1],
  [1, 'Implement login screen', 'Email and password login with a "forgot password" link.', 'in_progress', 'high', 1, 1, 1],
  [1, 'Push notification setup', 'Ask for permission on first launch.', 'todo', 'high', 1, -3, 1],
  [1, 'Write Play Store description', 'Short description, long description and five screenshots.', 'todo', 'low', 0, 7, 1],
  [1, 'Beta test with 10 users', 'Collect feedback in a shared sheet.', 'todo', 'medium', null, 14, 0],
];

// [task index in TASKS, author index, text]
const COMMENTS = [
  [0, 2, 'Homepage design is approved. Figma link is in the team channel.'],
  [0, 0, 'Looks great, thanks Neha!'],
  [2, 1, 'Desktop version is done. Working on the mobile menu now.'],
  [3, 0, 'This is past the due date. Can we finish it this week?'],
  [3, 2, 'Yes, the draft will be ready by tomorrow.'],
  [10, 1, 'API is ready, only the UI is pending.'],
  [11, 0, 'Do we need this for the first release?'],
];

export async function seedIfEmpty() {
  const { rows } = await query('SELECT COUNT(*)::int AS n FROM users');
  if (rows[0].n > 0) return;

  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // One transaction: either the whole demo data set is saved or nothing is.
  await transaction(async (tx) => {
    const userIds = [];
    for (const [name, email] of USERS) {
      const r = await tx.query(
        'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id',
        [name, email, hash]
      );
      userIds.push(r.rows[0].id);
    }

    const projectIds = [];
    for (const [name, description, owner, members] of PROJECTS) {
      const r = await tx.query(
        'INSERT INTO projects (name, description, owner_id) VALUES ($1, $2, $3) RETURNING id',
        [name, description, userIds[owner]]
      );
      projectIds.push(r.rows[0].id);
      for (const m of members) {
        await tx.query('INSERT INTO project_members (project_id, user_id) VALUES ($1, $2)', [r.rows[0].id, userIds[m]]);
      }
    }

    const taskIds = [];
    for (const [project, title, description, status, priority, assignee, dueInDays, creator] of TASKS) {
      // CURRENT_DATE + a number of days gives a date relative to today,
      // so the demo always has some overdue and some upcoming tasks.
      const r = await tx.query(
        `INSERT INTO tasks (project_id, title, description, status, priority, assignee_id, due_date, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, CURRENT_DATE + $7::int, $8) RETURNING id`,
        [projectIds[project], title, description, status, priority,
          assignee === null ? null : userIds[assignee], dueInDays, userIds[creator]]
      );
      taskIds.push(r.rows[0].id);
    }

    for (const [task, author, body] of COMMENTS) {
      await tx.query(
        'INSERT INTO comments (task_id, user_id, body) VALUES ($1, $2, $3)',
        [taskIds[task], userIds[author], body]
      );
    }
  });
  console.log('Seeded demo data (3 users, 2 projects, 14 tasks)');
}
