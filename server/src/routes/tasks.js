// Tasks. Mounted at /api (login required). Any project member can create, edit, move and delete.
import { Router } from 'express';
import { query } from '../db.js';
import { isMember, loadProject, loadTask } from '../middleware/access.js';
import { cleanText, httpError, oneOf, optionalDate, positiveInt } from '../utils.js';

const router = Router();

const STATUSES = ['todo', 'in_progress', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];

// One SELECT used everywhere, so every endpoint returns a task in the same shape.
// LEFT JOIN because the assignee and the creator can be empty.
const TASK_SELECT = `
  SELECT t.id, t.project_id, t.title, t.description, t.status, t.priority,
         t.assignee_id, a.name AS assignee_name,
         to_char(t.due_date, 'YYYY-MM-DD') AS due_date,
         t.created_by, c.name AS created_by_name, t.created_at, t.updated_at,
         (SELECT COUNT(*)::int FROM comments cm WHERE cm.task_id = t.id) AS comment_count
  FROM tasks t
  LEFT JOIN users a ON a.id = t.assignee_id
  LEFT JOIN users c ON c.id = t.created_by`;

async function getTask(id) {
  const { rows } = await query(`${TASK_SELECT} WHERE t.id = $1`, [id]);
  return rows[0];
}

// Validate the task fields in a request body.
// "current" holds the values to keep for fields that were not sent:
// the defaults when creating, the saved task when updating.
async function readTaskFields(body, current, projectId) {
  const pick = (key) => (body[key] !== undefined ? body[key] : current[key]);

  const fields = {
    title: cleanText(pick('title'), 'Title', { required: true, max: 150 }),
    description: cleanText(pick('description'), 'Description', { max: 2000 }),
    status: oneOf(pick('status'), STATUSES, 'Status'),
    priority: oneOf(pick('priority'), PRIORITIES, 'Priority'),
    due_date: optionalDate(pick('due_date'), 'Due date'),
    assignee_id: null,
  };

  // The assignee is optional, but if given it must be a member of this project.
  const assignee = pick('assignee_id');
  if (assignee !== null && assignee !== '') {
    fields.assignee_id = positiveInt(assignee, 'Assignee');
    if (!(await isMember(projectId, fields.assignee_id))) {
      throw httpError(400, 'Assignee must be a member of this project');
    }
  }
  return fields;
}

// GET /api/projects/:projectId/tasks?assignee=&priority=&status=&search=
// Each filter adds one more condition and one more $n placeholder.
router.get('/projects/:projectId/tasks', loadProject, async (req, res) => {
  const { assignee, priority, status, search } = req.query;
  const where = ['t.project_id = $1'];
  const params = [req.project.id];

  if (assignee === 'none') {
    where.push('t.assignee_id IS NULL');
  } else if (assignee) {
    params.push(positiveInt(assignee, 'Assignee filter'));
    where.push(`t.assignee_id = $${params.length}`);
  }
  if (priority) {
    params.push(oneOf(priority, PRIORITIES, 'Priority filter'));
    where.push(`t.priority = $${params.length}`);
  }
  if (status) {
    params.push(oneOf(status, STATUSES, 'Status filter'));
    where.push(`t.status = $${params.length}`);
  }
  if (search && String(search).trim()) {
    params.push(`%${String(search).trim()}%`);
    where.push(`(t.title ILIKE $${params.length} OR t.description ILIKE $${params.length})`);
  }

  const { rows } = await query(`${TASK_SELECT} WHERE ${where.join(' AND ')} ORDER BY t.id`, params);
  res.json(rows);
});

// POST /api/projects/:projectId/tasks
router.post('/projects/:projectId/tasks', loadProject, async (req, res) => {
  const defaults = { title: '', description: '', status: 'todo', priority: 'medium', assignee_id: null, due_date: null };
  const f = await readTaskFields(req.body || {}, defaults, req.project.id);
  const { rows } = await query(
    `INSERT INTO tasks (project_id, title, description, status, priority, assignee_id, due_date, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [req.project.id, f.title, f.description, f.status, f.priority, f.assignee_id, f.due_date, req.user.id]
  );
  res.status(201).json(await getTask(rows[0].id));
});

// GET /api/tasks/:taskId
router.get('/tasks/:taskId', loadTask, async (req, res) => {
  res.json(await getTask(req.task.id));
});

// PATCH /api/tasks/:taskId - send only the fields you want to change.
// Moving a card on the board is just this call with { "status": "done" }.
router.patch('/tasks/:taskId', loadTask, async (req, res) => {
  const f = await readTaskFields(req.body || {}, req.task, req.task.project_id);
  await query(
    `UPDATE tasks
     SET title = $1, description = $2, status = $3, priority = $4,
         assignee_id = $5, due_date = $6, updated_at = now()
     WHERE id = $7`,
    [f.title, f.description, f.status, f.priority, f.assignee_id, f.due_date, req.task.id]
  );
  res.json(await getTask(req.task.id));
});

// DELETE /api/tasks/:taskId
router.delete('/tasks/:taskId', loadTask, async (req, res) => {
  await query('DELETE FROM tasks WHERE id = $1', [req.task.id]);
  res.json({ ok: true });
});

export default router;
