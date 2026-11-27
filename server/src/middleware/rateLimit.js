// Login attempt limit.
// Slows down password guessing: after too many FAILED attempts from one address,
// login and register are blocked for 15 minutes. Successful logins are not counted.
import rateLimit from 'express-rate-limit';

// A function (not one shared limiter) so every app built by createApp() gets its own
// counter and reads LOGIN_ATTEMPT_LIMIT at that moment. The tests rely on this.
export function createAttemptLimit() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: Number(process.env.LOGIN_ATTEMPT_LIMIT) || 20,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    statusCode: 429,
    message: { error: 'Too many attempts. Please try again in a few minutes.' },
  });
}
