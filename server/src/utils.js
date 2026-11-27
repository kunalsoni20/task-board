// Small helpers shared by the routes.

// Create an error that the central error handler (app.js) turns into an HTTP response.
export function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// Read a whole number greater than zero (used for ids), or throw a 400 error.
export function positiveInt(value, label) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw httpError(400, `${label} must be a whole number above 0`);
  // Ids are INTEGER columns in the database. A bigger number would overflow it and crash
  // the request with a server error, so it is refused here instead.
  if (n > 2147483647) throw httpError(400, `${label} is too large`);
  return n;
}

// Read a text field: trims spaces and checks "required" and the maximum length.
export function cleanText(value, label, { required = false, max = 200 } = {}) {
  const text = String(value ?? '').trim();
  if (required && !text) throw httpError(400, `${label} is required`);
  if (text.length > max) throw httpError(400, `${label} must be at most ${max} characters`);
  return text;
}

// Check that a value is one of the allowed options, or throw a 400 error.
export function oneOf(value, allowed, label) {
  if (!allowed.includes(value)) throw httpError(400, `${label} must be one of: ${allowed.join(', ')}`);
  return value;
}

// Read an optional date in YYYY-MM-DD format. Empty means "no date" (null).
export function optionalDate(value, label) {
  if (value === null || value === undefined || value === '') return null;
  const text = String(value);
  // The regex checks the shape. The Date round trip rejects impossible dates such as 2026-02-31.
  const isReal = /^\d{4}-\d{2}-\d{2}$/.test(text)
    && !Number.isNaN(Date.parse(text))
    && new Date(text).toISOString().slice(0, 10) === text;
  if (!isReal) throw httpError(400, `${label} must be a valid date in YYYY-MM-DD format`);
  return text;
}
