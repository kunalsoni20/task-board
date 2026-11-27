// Access control: who may see or change what.
// Rule 1: you must be a member of a project to touch the project, its tasks or its comments.
// Rule 2: some actions (members, rename, delete) are for the project owner only.
// These run after requireAuth, so req.user is always set here.
import { query } from '../db.js';
import { httpError, positiveInt } from '../utils.js';

// True when the user has a row in project_members for this project.
export async function isMember(projectId, userId) {
  const { rows } = await query(
    'SELECT 1 FROM project_members WHERE project_id = $1 AND user_id = $2',
    [projectId, userId]
  );
  return rows.length > 0;
}

// Shared check: 404 if the project does not exist, 403 if the user is not a member.
async function getProjectForUser(projectId, userId) {
  const { rows } = await query(
    'SELECT id, name, description, owner_id, created_at FROM projects WHERE id = $1',
    [projectId]
  );
  if (!rows[0]) throw httpError(404, 'Project not found');
  if (!(await isMember(projectId, userId))) {
    throw httpError(403, 'You are not a member of this project');
  }
  return rows[0];
}

// For routes with :projectId in the URL. Puts the project on req.project.
export async function loadProject(req, res, next) {
  const projectId = positiveInt(req.params.projectId, 'Project id');
  req.project = await getProjectForUser(projectId, req.user.id);
  next();
}

// Use after loadProject. Only the owner gets through.
export function requireOwner(req, res, next) {
  if (req.project.owner_id !== req.user.id) {
    throw httpError(403, 'Only the project owner can do this');
  }
  next();
}

// For routes with :taskId in the URL. Finds the task, then checks membership of its project.
export async function loadTask(req, res, next) {
  const taskId = positiveInt(req.params.taskId, 'Task id');
  // due_date is read as plain text (YYYY-MM-DD) so time zones can never shift the day.
  const { rows } = await query(
    `SELECT id, project_id, title, description, status, priority, assignee_id,
            to_char(due_date, 'YYYY-MM-DD') AS due_date
     FROM tasks WHERE id = $1`,
    [taskId]
  );
  if (!rows[0]) throw httpError(404, 'Task not found');
  req.task = rows[0];
  req.project = await getProjectForUser(rows[0].project_id, req.user.id);
  next();
}
