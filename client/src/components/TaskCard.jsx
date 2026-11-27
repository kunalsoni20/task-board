// One card on the board. It can be dragged to another column,
// or moved with the small status dropdown (needed on phones, where drag and drop does not work).
import { STATUSES, formatDate, initials, isOverdue } from '../utils.js';

export default function TaskCard({ task, onOpen, onMove }) {
  const overdue = isOverdue(task);

  return (
    <article
      className="card"
      draggable
      onDragStart={(event) => {
        // Remember which task is being dragged. The column reads this id when the card is dropped.
        event.dataTransfer.setData('text/plain', String(task.id));
        event.dataTransfer.effectAllowed = 'move';
      }}
    >
      <button className="card-title" onClick={() => onOpen(task)}>{task.title}</button>

      <div className="card-meta">
        <span className={`badge badge-${task.priority}`}>{task.priority}</span>
        {task.due_date && (
          <span className={overdue ? 'due due-overdue' : 'due'} title={overdue ? 'Overdue' : 'Due date'}>
            {overdue ? 'Overdue: ' : 'Due '}{formatDate(task.due_date)}
          </span>
        )}
        {task.comment_count > 0 && (
          <span className="muted" title="Comments">{task.comment_count} comment{task.comment_count > 1 ? 's' : ''}</span>
        )}
      </div>

      <div className="card-foot">
        <select
          className="card-status"
          value={task.status}
          onChange={(event) => onMove(task.id, event.target.value)}
          aria-label="Move task to another column"
        >
          {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        {task.assignee_name
          ? <span className="avatar avatar-small" title={`Assigned to ${task.assignee_name}`}>{initials(task.assignee_name)}</span>
          : <span className="avatar avatar-small avatar-empty" title="Unassigned">?</span>}
      </div>
    </article>
  );
}
