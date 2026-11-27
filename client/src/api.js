// One small helper for every call to the backend.
// It adds the login token, sends and reads JSON, and turns error responses into thrown errors.

// Empty in development (the Vite proxy forwards /api). Set VITE_API_URL when the API is hosted elsewhere.
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export async function api(path, { method = 'GET', body } = {}) {
  const token = localStorage.getItem('token');

  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  // The server always answers with JSON. The catch covers the rare case where it does not.
  const data = await res.json().catch(() => ({}));

  // 401 while we had a token means the token expired: forget it and go back to the login page.
  if (res.status === 401 && token) {
    localStorage.removeItem('token');
    window.location.assign('/login');
  }

  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}
