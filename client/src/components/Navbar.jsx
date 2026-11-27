// Top bar: app name on the left, logged-in user and logout button on the right.
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import { initials } from '../utils.js';

export default function Navbar() {
  const { user, logout } = useAuth();

  return (
    <header className="navbar">
      <Link to="/" className="brand">
        <span className="brand-mark">TB</span> Task Board
      </Link>
      <div className="navbar-user">
        <span className="avatar" title={user.email}>{initials(user.name)}</span>
        <span className="navbar-name">{user.name}</span>
        <button className="btn btn-light btn-small" onClick={logout}>Log out</button>
      </div>
    </header>
  );
}
