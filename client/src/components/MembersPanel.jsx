// Project settings popup: member list for everyone,
// plus rename, add / remove members and delete project for the owner.
import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { initials } from '../utils.js';
import Modal from './Modal.jsx';

// Props:
//   project   - the project with its members
//   onClose   - close the popup
//   onChanged - called after a rename or a member change so the board can reload
//   onDeleted - called after the project is deleted
export default function MembersPanel({ project, onClose, onChanged, onDeleted }) {
  const { user } = useAuth();
  const isOwner = project.owner_id === user.id;

  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Runs one API call and shows either a success message or the error from the server.
  async function run(action, successMessage) {
    setError('');
    setMessage('');
    try {
      await action();
      setMessage(successMessage);
      onChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  function saveDetails(event) {
    event.preventDefault();
    run(() => api(`/projects/${project.id}`, { method: 'PATCH', body: { name, description } }), 'Project details saved.');
  }

  function addMember(event) {
    event.preventDefault();
    run(async () => {
      await api(`/projects/${project.id}/members`, { method: 'POST', body: { email } });
      setEmail('');
    }, 'Member added.');
  }

  function removeMember(member) {
    if (!window.confirm(`Remove ${member.name} from this project? Their tasks will become unassigned.`)) return;
    run(() => api(`/projects/${project.id}/members/${member.id}`, { method: 'DELETE' }), 'Member removed.');
  }

  async function deleteProject() {
    if (!window.confirm(`Delete "${project.name}" with all its tasks and comments? This cannot be undone.`)) return;
    try {
      await api(`/projects/${project.id}`, { method: 'DELETE' });
      onDeleted();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Modal title={isOwner ? 'Project settings' : 'Project members'} onClose={onClose}>
      {error && <p className="alert">{error}</p>}
      {message && <p className="alert alert-ok">{message}</p>}

      {isOwner && (
        <form onSubmit={saveDetails} className="form">
          <label>
            Project name
            <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
          </label>
          <label>
            Description
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={2} maxLength={500} />
          </label>
          <div className="form-actions">
            <span className="spacer" />
            <button type="submit" className="btn">Save details</button>
          </div>
        </form>
      )}

      <h3>Members ({project.members.length})</h3>
      <ul className="member-list">
        {project.members.map((m) => (
          <li key={m.id}>
            <span className="avatar">{initials(m.name)}</span>
            <div className="member-info">
              <strong>{m.name}{m.id === user.id ? ' (you)' : ''}</strong>
              <span className="muted small">{m.email}</span>
            </div>
            {m.is_owner
              ? <span className="badge badge-owner">Owner</span>
              : isOwner && <button className="btn btn-light btn-small" onClick={() => removeMember(m)}>Remove</button>}
          </li>
        ))}
      </ul>

      {isOwner ? (
        <>
          <form onSubmit={addMember} className="comment-form">
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Email of a registered user"
              aria-label="Email of the user to add"
              required
            />
            <button type="submit" className="btn">Add member</button>
          </form>

          <div className="danger-zone">
            <div>
              <strong>Delete project</strong>
              <p className="muted small">Removes the project with all its tasks and comments.</p>
            </div>
            <button className="btn btn-danger" onClick={deleteProject}>Delete project</button>
          </div>
        </>
      ) : (
        <p className="muted small">Only the project owner can add or remove members.</p>
      )}
    </Modal>
  );
}
