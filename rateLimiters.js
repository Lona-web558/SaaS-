const rateLimit = require('express-rate-limit');

// Tight limiter on auth endpoints — these are brute-force targets
// (login, register, verify). Keyed by IP.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' }
});

// Looser limiter for the general authenticated API surface, protecting
// against runaway scripts/loops rather than malicious brute force.
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Rate limit exceeded. Slow down and try again shortly.' }
});

module.exports = { authLimiter, apiLimiter };
