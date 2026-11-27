// Home page: the projects the user belongs to, with progress, and a form to create a new one.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';

export default function ProjectsPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  async function loadProjects() {
    try {
      setProjects(await api('/projects'));
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  // Load the list once when the page opens.
  useEffect(() => {
    loadProjects();
  }, []);

  async function createProject(event) {
    event.preventDefault();
    setFormError('');
    try {
      await api('/projects', { method: 'POST', body: { name, description } });
      setName('');
      setDescription('');
      setShowForm(false);
      loadProjects();
    } catch (err) {
      setFormError(err.message);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Projects</h1>
          <p className="muted">Projects you own or are a member of.</p>
        </div>
        <button className="btn" onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : '+ New project'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={createProject} className="form panel">
          {formError && <p className="alert">{formError}</p>}
          <label>
            Project name
            <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required autoFocus />
          </label>
          <label>
            Description (optional)
            <input value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} />
          </label>
          <div className="form-actions">
            <span className="spacer" />
            <button type="submit" className="btn">Create project</button>
          </div>
        </form>
      )}

      {loading && <p className="state">Loading projects...</p>}
      {error && <p className="alert">{error} <button className="link-btn" onClick={loadProjects}>Try again</button></p>}
      {!loading && !error && projects.length === 0 && (
        <div className="state">
          <h3>No projects yet</h3>
          <p className="muted">Create your first project, or ask a project owner to add you by email.</p>
        </div>
      )}

      <div className="project-grid">
        {projects.map((p) => {
          // Progress = finished tasks out of all tasks, as a percentage for the bar width.
          const percent = p.task_count ? Math.round((p.done_count / p.task_count) * 100) : 0;
          return (
            <Link key={p.id} to={`/projects/${p.id}`} className="project-card">
              <div className="project-card-head">
                <h3>{p.name}</h3>
                {p.owner_id === user.id && <span className="badge badge-owner">Owner</span>}
              </div>
              <p className="muted project-desc">{p.description || 'No description'}</p>
              <div className="progress" aria-label={`${percent}% done`}>
                <div className="progress-bar" style={{ width: `${percent}%` }} />
              </div>
              <div className="project-card-foot">
                <span>{p.done_count} / {p.task_count} tasks done</span>
                <span className="muted">
                  {p.member_count} member{p.member_count === 1 ? '' : 's'}
                  {p.owner_id !== user.id && `, owner ${p.owner_name}`}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
