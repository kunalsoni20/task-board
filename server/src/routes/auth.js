import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { cleanText, httpError } from '../utils.js';

const router = Router();

// POST /api/auth/register - create an account and log in straight away.
router.post('/register', async (req, res) => {
  const name = cleanText(req.body?.name, 'Name', { required: true, max: 80 });
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!/^\S+@\S+\.\S+$/.test(email)) throw httpError(400, 'A valid email is required');
  if (password.length < 6) throw httpError(400, 'Password must be at least 6 characters');

  const existing = await query('SELECT 1 FROM users WHERE email = $1', [email]);
  if (existing.rows.length) throw httpError(409, 'An account with this email already exists');

  // Never store the real password. bcrypt turns it into a one-way hash.
  const hash = await bcrypt.hash(password, 10);
  const { rows } = await query(
    `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
     RETURNING id, name, email`,
    [name, email, hash]
  );
  res.status(201).json({ token: signToken(rows[0]), user: rows[0] });
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const { rows } = await query('SELECT * FROM users WHERE email = $1', [email]);
  const user = rows[0];
  // Same message for wrong email and wrong password, so attackers cannot learn which emails exist.
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw httpError(401, 'Wrong email or password');
  }
  const safeUser = { id: user.id, name: user.name, email: user.email };
  res.json({ token: signToken(safeUser), user: safeUser });
});

// GET /api/auth/me - who is logged in. The client calls this when the page loads.
router.get('/me', requireAuth, async (req, res) => {
  const { rows } = await query('SELECT id, name, email FROM users WHERE id = $1', [req.user.id]);
  if (!rows[0]) throw httpError(401, 'Account no longer exists');
  res.json(rows[0]);
});

export default router;
