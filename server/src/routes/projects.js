// Projects and their members. Mounted at /api/projects (login required).
import { Router } from 'express';
import { query, transaction } from '../db.js';
import { loadProject, requireOwner } from '../middleware/access.js';
import { cleanText, httpError, positiveInt } from '../utils.js';

const router = Router();

// All members of a project, owner first.
async function listMembers(projectId) {
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, (u.id = p.owner_id) AS is_owner
     FROM project_members m
     JOIN users u ON u.id = m.user_id
     JOIN projects p ON p.id = m.project_id
     WHERE m.project_id = $1
     ORDER BY is_owner DESC, u.name`,
    [projectId]
  );
  return rows;
}

// GET /api/projects - only the projects the logged-in user belongs to, with task counts.
// The JOIN on project_members is what hides other people's projects.
router.get('/', async (req, res) => {
  const { rows } = await query(
    `SELECT p.id, p.name, p.description, p.owner_id, u.name AS owner_name, p.created_at,
            (SELECT COUNT(*)::int FROM tasks t WHERE t.project_id = p.id) AS task_count,
            (SELECT COUNT(*)::int FROM tasks t WHERE t.project_id = p.id AND t.status = 'done') AS done_count,
            (SELECT COUNT(*)::int FROM project_members pm WHERE pm.project_id = p.id) AS member_count
     FROM projects p
     JOIN project_members m ON m.project_id = p.id AND m.user_id = $1
     JOIN users u ON u.id = p.owner_id
     ORDER BY p.created_at DESC, p.id DESC`,
    [req.user.id]
  );
  res.json(rows);
});

// POST /api/projects - create a project. The creator becomes the owner and the first member.
router.post('/', async (req, res) => {
  const name = cleanText(req.body?.name, 'Project name', { required: true, max: 80 });
  const description = cleanText(req.body?.description, 'Description', { max: 500 });

  // Two inserts that must both happen, so they run in one transaction.
  const project = await transaction(async (tx) => {
    const { rows } = await tx.query(
      `INSERT INTO projects (name, description, owner_id) VALUES ($1, $2, $3)
       RETURNING id, name, description, owner_id, created_at`,
      [name, description, req.user.id]
    );
    await tx.query('INSERT INTO project_members (project_id, user_id) VALUES ($1, $2)', [rows[0].id, req.user.id]);
    return rows[0];
  });
  res.status(201).json(project);
});

// GET /api/projects/:projectId - one project with its member list (members only).
router.get('/:projectId', loadProject, async (req, res) => {
  res.json({ ...req.project, members: await listMembers(req.project.id) });
});

// PATCH /api/projects/:projectId - rename or change the description (owner only).
router.patch('/:projectId', loadProject, requireOwner, async (req, res) => {
  const body = req.body || {};
  // Fields that were not sent keep their current value.
  const name = cleanText(body.name ?? req.project.name, 'Project name', { required: true, max: 80 });
  const description = cleanText(body.description ?? req.project.description, 'Description', { max: 500 });
  const { rows } = await query(
    `UPDATE projects SET name = $1, description = $2 WHERE id = $3
     RETURNING id, name, description, owner_id, created_at`,
    [name, description, req.project.id]
  );
  res.json(rows[0]);
});

// DELETE /api/projects/:projectId - owner only. Tasks, comments and members go with it (CASCADE).
router.delete('/:projectId', loadProject, requireOwner, async (req, res) => {
  await query('DELETE FROM projects WHERE id = $1', [req.project.id]);
  res.json({ ok: true });
});

// POST /api/projects/:projectId/members - add an existing user by email (owner only).
router.post('/:projectId/members', loadProject, requireOwner, async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) throw httpError(400, 'Email is required');

  const found = await query('SELECT id FROM users WHERE email = $1', [email]);
  if (!found.rows[0]) throw httpError(404, 'No user is registered with this email');

  const already = await query(
    'SELECT 1 FROM project_members WHERE project_id = $1 AND user_id = $2',
    [req.project.id, found.rows[0].id]
  );
  if (already.rows.length) throw httpError(409, 'This user is already a member');

  await query('INSERT INTO project_members (project_id, user_id) VALUES ($1, $2)', [req.project.id, found.rows[0].id]);
  res.status(201).json(await listMembers(req.project.id));
});

// DELETE /api/projects/:projectId/members/:userId - remove a member (owner only).
router.delete('/:projectId/members/:userId', loadProject, requireOwner, async (req, res) => {
  const userId = positiveInt(req.params.userId, 'User id');
  if (userId === req.project.owner_id) throw httpError(400, 'The owner cannot be removed from the project');

  await transaction(async (tx) => {
    const removed = await tx.query(
      'DELETE FROM project_members WHERE project_id = $1 AND user_id = $2 RETURNING user_id',
      [req.project.id, userId]
    );
    if (!removed.rows.length) throw httpError(404, 'This user is not a member of the project');
    // Their tasks stay on the board but become unassigned.
    await tx.query(
      'UPDATE tasks SET assignee_id = NULL WHERE project_id = $1 AND assignee_id = $2',
      [req.project.id, userId]
    );
  });
  res.json(await listMembers(req.project.id));
});

export default router;
