// The board of one project: three columns of task cards, filters, and the popups.
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { PRIORITIES, STATUSES, initials } from '../utils.js';
import TaskCard from '../components/TaskCard.jsx';
import TaskModal from '../components/TaskModal.jsx';
import MembersPanel from '../components/MembersPanel.jsx';
import Modal from '../components/Modal.jsx';
import AssistantChat from '../components/AssistantChat.jsx';

// Questions shown as buttons in the assistant window.
const ASSISTANT_EXAMPLES = [
  'Give me a summary of the project',
  'Which tasks are overdue?',
  'What should I work on?',
  'What is due this week?',
  'Which tasks are unassigned?',
  'Who has the most open tasks?',
];

export default function BoardPage() {
  const { projectId } = useParams(); // the :projectId part of the address
  const { user } = useAuth();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState(''); // project could not be loaded at all
  const [error, setError] = useState('');         // a single action failed

  // Filters. "searchText" is what the user is typing, "search" is what we send to the server.
  const [assignee, setAssignee] = useState('');
  const [priority, setPriority] = useState('');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');

  // Which popup is open: null, { task } to edit, or { task: null } to create.
  const [taskModal, setTaskModal] = useState(null);
  const [showMembers, setShowMembers] = useState(false);
  const [showAssistant, setShowAssistant] = useState(false);
  // The column the dragged card is currently over (used only for the highlight).
  const [dragOver, setDragOver] = useState('');

  // Wait until the user stops typing for 300ms before searching,
  // so we do not call the server on every key press.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const loadProject = useCallback(async () => {
    try {
      setProject(await api(`/projects/${projectId}`));
    } catch (err) {
      setPageError(err.message);
    }
  }, [projectId]);

  // The filters are sent to the server as a query string, for example ?priority=high&search=nav
  const loadTasks = useCallback(async () => {
    const params = new URLSearchParams();
    if (assignee) params.set('assignee', assignee);
    if (priority) params.set('priority', priority);
    if (search) params.set('search', search);
    try {
      setTasks(await api(`/projects/${projectId}/tasks?${params}`));
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [projectId, assignee, priority, search]);

  useEffect(() => { loadProject(); }, [loadProject]);
  // Runs again every time a filter changes, because loadTasks is rebuilt when they change.
  useEffect(() => { loadTasks(); }, [loadTasks]);

  // Move a task to another column. Used by both drag and drop and the dropdown on the card.
  async function moveTask(taskId, newStatus) {
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === newStatus) return;

    // Update the screen first so the card moves instantly ("optimistic update")...
    setTasks(tasks.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t)));
    try {
      // ...then save it. Only the status is sent, the server keeps the other fields.
      await api(`/tasks/${taskId}`, { method: 'PATCH', body: { status: newStatus } });
      setError('');
    } catch (err) {
      // Saving failed: show the reason and reload so the card goes back to where it really is.
      setError(err.message);
      loadTasks();
    }
  }

  function handleDrop(event, status) {
    event.preventDefault();
    setDragOver('');
    // The card stored its task id here when the drag started (see TaskCard.jsx).
    const taskId = Number(event.dataTransfer.getData('text/plain'));
    if (taskId) moveTask(taskId, status);
  }

  function clearFilters() {
    setAssignee('');
    setPriority('');
    setSearchText('');
  }

  if (pageError) {
    return (
      <div className="state">
        <h3>Cannot open this project</h3>
        <p className="muted">{pageError}</p>
        <Link to="/" className="btn">Back to projects</Link>
      </div>
    );
  }
  if (!project) return <p className="state">Loading board...</p>;

  const isOwner = project.owner_id === user.id;
  const hasFilters = Boolean(assignee || priority || searchText);

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/" className="back-link">&larr; All projects</Link>
          <h1>{project.name}</h1>
          {project.description && <p className="muted">{project.description}</p>}
        </div>
        <div className="head-actions">
          <div className="avatar-stack" title={project.members.map((m) => m.name).join(', ')}>
            {project.members.map((m) => <span key={m.id} className="avatar avatar-small">{initials(m.name)}</span>)}
          </div>
          <button className="btn btn-light" onClick={() => setShowMembers(true)}>
            {isOwner ? 'Settings' : 'Members'}
          </button>
          <button className="btn btn-light" onClick={() => setShowAssistant(true)}>Ask assistant</button>
          <button className="btn" onClick={() => setTaskModal({ task: null })}>+ New task</button>
        </div>
      </div>

      <div className="filters">
        <input
          type="search"
          placeholder="Search tasks..."
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
          aria-label="Search tasks"
        />
        <select value={assignee} onChange={(event) => setAssignee(event.target.value)} aria-label="Filter by assignee">
          <option value="">All assignees</option>
          <option value="none">Unassigned</option>
          {project.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <select value={priority} onChange={(event) => setPriority(event.target.value)} aria-label="Filter by priority">
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
        {hasFilters && <button className="link-btn" onClick={clearFilters}>Clear filters</button>}
      </div>

      {error && <p className="alert">{error} <button className="link-btn" onClick={loadTasks}>Reload</button></p>}

      {loading ? (
        <p className="state">Loading tasks...</p>
      ) : (
        <div className="board">
          {STATUSES.map((column) => {
            const columnTasks = tasks.filter((t) => t.status === column.value);
            return (
              <section
                key={column.value}
                className={dragOver === column.value ? 'column column-over' : 'column'}
                // preventDefault on dragover tells the browser "dropping here is allowed".
                onDragOver={(event) => { event.preventDefault(); setDragOver(column.value); }}
                onDragLeave={() => setDragOver('')}
                onDrop={(event) => handleDrop(event, column.value)}
              >
                <h2 className={`column-head column-${column.value}`}>
                  {column.label} <span className="count">{columnTasks.length}</span>
                </h2>
                {columnTasks.map((task) => (
                  <TaskCard key={task.id} task={task} onOpen={(t) => setTaskModal({ task: t })} onMove={moveTask} />
                ))}
                {columnTasks.length === 0 && (
                  <p className="column-empty">{hasFilters ? 'No tasks match the filters' : 'No tasks here yet'}</p>
                )}
              </section>
            );
          })}
        </div>
      )}

      {taskModal && (
        <TaskModal
          project={project}
          task={taskModal.task}
          onClose={() => setTaskModal(null)}
          onSaved={() => { setTaskModal(null); loadTasks(); }}
          onCommentsChanged={loadTasks}
        />
      )}

      {showAssistant && (
        <Modal title="Project assistant" onClose={() => setShowAssistant(false)}>
          <AssistantChat askPath={`/projects/${projectId}/ai/ask`} examples={ASSISTANT_EXAMPLES} />
        </Modal>
      )}

      {showMembers && (
        <MembersPanel
          project={project}
          onClose={() => setShowMembers(false)}
          // A removed member's tasks become unassigned, so reload the tasks too.
          onChanged={() => { loadProject(); loadTasks(); }}
          onDeleted={() => navigate('/')}
        />
      )}
    </>
  );
}
