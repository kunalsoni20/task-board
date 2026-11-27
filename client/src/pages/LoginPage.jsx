// Login and register on one page, with buttons that fill in the demo accounts.
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';

// The demo accounts created by the server seed (see server/src/seed.js and the README).
const DEMO_PASSWORD = 'Demo@123';
const DEMO_USERS = [
  { name: 'Priya', email: 'priya@board.test', note: 'owns Website Redesign' },
  { name: 'Rahul', email: 'rahul@board.test', note: 'owns Mobile App Launch' },
  { name: 'Neha', email: 'neha@board.test', note: 'member only' },
];

export default function LoginPage() {
  const { user, loading, login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login'); // 'login' or 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Already logged in? Go straight to the projects page.
  if (!loading && user) return <Navigate to="/" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') await login(email, password);
      else await register(name, email, password);
      navigate('/');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  function fillDemo(demoEmail) {
    setMode('login');
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    setError('');
  }

  return (
    <div className="login-page">
      <div className="login-box">
        <h1><span className="brand-mark">TB</span> Task Board</h1>
        <p className="muted">Plan your team's work on a simple board.</p>

        <div className="tabs">
          <button className={mode === 'login' ? 'tab tab-active' : 'tab'} onClick={() => setMode('login')}>Log in</button>
          <button className={mode === 'register' ? 'tab tab-active' : 'tab'} onClick={() => setMode('register')}>Register</button>
        </div>

        {error && <p className="alert">{error}</p>}

        <form onSubmit={handleSubmit} className="form">
          {mode === 'register' && (
            <label>
              Name
              <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
            </label>
          )}
          <label>
            Email
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label>
            Password
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} required />
          </label>
          <button type="submit" className="btn btn-block" disabled={busy}>
            {busy ? 'Please wait...' : mode === 'login' ? 'Log in' : 'Create account'}
          </button>
        </form>

        <div className="demo">
          <p className="muted small">Demo accounts (click to fill the form, then press Log in):</p>
          <div className="demo-buttons">
            {DEMO_USERS.map((d) => (
              <button key={d.email} type="button" className="btn btn-light btn-small" onClick={() => fillDemo(d.email)} title={d.note}>
                {d.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
