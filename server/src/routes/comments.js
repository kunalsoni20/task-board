// Comments on a task. Mounted at /api (login required).
import { Router } from 'express';
import { query } from '../db.js';
import { isMember, loadTask } from '../middleware/access.js';
import { cleanText, httpError, positiveInt } from '../utils.js';

const router = Router();

// GET /api/tasks/:taskId/comments - oldest first, with the author's name.
router.get('/tasks/:taskId/comments', loadTask, async (req, res) => {
  const { rows } = await query(
    `SELECT c.id, c.task_id, c.user_id, u.name AS author_name, c.body, c.created_at
     FROM comments c JOIN users u ON u.id = c.user_id
     WHERE c.task_id = $1
     ORDER BY c.created_at, c.id`,
    [req.task.id]
  );
  res.json(rows);
});

// POST /api/tasks/:taskId/comments - any project member can comment.
router.post('/tasks/:taskId/comments', loadTask, async (req, res) => {
  const body = cleanText(req.body?.body, 'Comment', { required: true, max: 1000 });
  const { rows } = await query(
    `INSERT INTO comments (task_id, user_id, body) VALUES ($1, $2, $3)
     RETURNING id, task_id, user_id, body, created_at`,
    [req.task.id, req.user.id, body]
  );
  res.status(201).json({ ...rows[0], author_name: req.user.name });
});

// DELETE /api/comments/:commentId - only the comment's author or the project owner.
router.delete('/comments/:commentId', async (req, res) => {
  const commentId = positiveInt(req.params.commentId, 'Comment id');
  // Follow the chain comment -> task -> project to learn which project this belongs to.
  const { rows } = await query(
    `SELECT c.id, c.user_id, p.id AS project_id, p.owner_id
     FROM comments c
     JOIN tasks t ON t.id = c.task_id
     JOIN projects p ON p.id = t.project_id
     WHERE c.id = $1`,
    [commentId]
  );
  const comment = rows[0];
  if (!comment) throw httpError(404, 'Comment not found');
  if (!(await isMember(comment.project_id, req.user.id))) {
    throw httpError(403, 'You are not a member of this project');
  }
  if (comment.user_id !== req.user.id && comment.owner_id !== req.user.id) {
    throw httpError(403, 'Only the author or the project owner can delete this comment');
  }
  await query('DELETE FROM comments WHERE id = $1', [commentId]);
  res.json({ ok: true });
});

export default router;
