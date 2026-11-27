// Popup used both to create a new task and to edit an existing one.
// For an existing task it also shows the comments thread.
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { PRIORITIES, STATUSES, formatDateTime } from '../utils.js';
import Modal from './Modal.jsx';

// Props:
//   project  - the project with its members (for the assignee dropdown)
//   task     - the task to edit, or null when creating a new one
//   onClose  - close without doing anything
//   onSaved  - called after a create, save or delete so the board can reload
//   onCommentsChanged - called after a comment is added or deleted (the card shows a count)
export default function TaskModal({ project, task, onClose, onSaved, onCommentsChanged }) {
  const { user } = useAuth();
  const isNew = !task;

  // The form starts with the task's values, or with sensible defaults for a new task.
  const [form, setForm] = useState({
    title: task?.title || '',
    description: task?.description || '',
    status: task?.status || 'todo',
    priority: task?.priority || 'medium',
    assignee_id: task?.assignee_id || '',
    due_date: task?.due_date || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(!isNew);
  const [newComment, setNewComment] = useState('');

  // Load the comments once when an existing task is opened.
  useEffect(() => {
    if (isNew) return;
    api(`/tasks/${task.id}/comments`)
      .then(setComments)
      .catch((err) => setError(err.message))
      .finally(() => setCommentsLoading(false));
  }, [isNew, task?.id]);

  // One change handler for every input: the input's "name" says which field to update.
  function handleChange(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    // Empty assignee / due date are sent as null, which means "none".
    const body = {
      ...form,
      assignee_id: form.assignee_id ? Number(form.assignee_id) : null,
      due_date: form.due_date || null,
    };
    try {
      if (isNew) await api(`/projects/${project.id}/tasks`, { method: 'POST', body });
      else await api(`/tasks/${task.id}`, { method: 'PATCH', body });
      onSaved();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm('Delete this task and its comments?')) return;
    try {
      await api(`/tasks/${task.id}`, { method: 'DELETE' });
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  async function addComment(event) {
    event.preventDefault();
    if (!newComment.trim()) return;
    try {
      const created = await api(`/tasks/${task.id}/comments`, { method: 'POST', body: { body: newComment } });
      setComments([...comments, created]);
      setNewComment('');
      onCommentsChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteComment(id) {
    try {
      await api(`/comments/${id}`, { method: 'DELETE' });
      setComments(comments.filter((c) => c.id !== id));
      onCommentsChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Modal title={isNew ? 'New task' : 'Edit task'} onClose={onClose}>
      {error && <p className="alert">{error}</p>}

      <form onSubmit={handleSubmit} className="form">
        <label>
          Title
          <input name="title" value={form.title} onChange={handleChange} maxLength={150} required autoFocus={isNew} />
        </label>
        <label>
          Description
          <textarea name="description" value={form.description} onChange={handleChange} rows={3} maxLength={2000} />
        </label>

        <div className="form-row">
          <label>
            Status
            <select name="status" value={form.status} onChange={handleChange}>
              {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
          <label>
            Priority
            <select name="priority" value={form.priority} onChange={handleChange}>
              {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </label>
        </div>

        <div className="form-row">
          <label>
            Assignee
            <select name="assignee_id" value={form.assignee_id} onChange={handleChange}>
              <option value="">Unassigned</option>
              {project.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
          <label>
            Due date
            <input type="date" name="due_date" value={form.due_date} onChange={handleChange} />
          </label>
        </div>

        {!isNew && (
          <p className="muted small">
            Created by {task.created_by_name || 'a removed user'} on {formatDateTime(task.created_at)}
          </p>
        )}

        <div className="form-actions">
          {!isNew && <button type="button" className="btn btn-danger" onClick={handleDelete}>Delete</button>}
          <span className="spacer" />
          <button type="button" className="btn btn-light" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Saving...' : isNew ? 'Create task' : 'Save changes'}
          </button>
        </div>
      </form>

      {!isNew && (
        <section className="comments">
          <h3>Comments ({comments.length})</h3>
          {commentsLoading && <p className="muted">Loading comments...</p>}
          {!commentsLoading && comments.length === 0 && <p className="muted">No comments yet. Start the discussion.</p>}

          <ul className="comment-list">
            {comments.map((c) => (
              <li key={c.id} className="comment">
                <div className="comment-head">
                  <strong>{c.author_name}</strong>
                  <span className="muted small">{formatDateTime(c.created_at)}</span>
                  {/* Only the author or the project owner sees the delete button. The server checks this too. */}
                  {(c.user_id === user.id || project.owner_id === user.id) && (
                    <button className="link-btn" onClick={() => deleteComment(c.id)}>Delete</button>
                  )}
                </div>
                <p>{c.body}</p>
              </li>
            ))}
          </ul>

          <form onSubmit={addComment} className="comment-form">
            <input
              value={newComment}
              onChange={(event) => setNewComment(event.target.value)}
              placeholder="Write a comment..."
              maxLength={1000}
              aria-label="New comment"
            />
            <button type="submit" className="btn" disabled={!newComment.trim()}>Add</button>
          </form>
        </section>
      )}
    </Modal>
  );
}
