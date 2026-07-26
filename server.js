require('dotenv').config();
const express = require('express');
const path = require('path');
const { authLimiter, apiLimiter } = require('./rateLimiters');

const authRoutes = require('./auth1');
const orgRoutes = require('./orgs');
const userRoutes = require('./users');
const auditRoutes = require('./audit');

const app = express();
const PORT = process.env.PORT || 3000;

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Basic hardening headers — a step up from nothing, not a substitute
// for a real security review before going to production.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/org', apiLimiter, orgRoutes);
app.use('/api/users', apiLimiter, userRoutes);
app.use('/api/audit', apiLimiter, auditRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

app.use(express.static(path.join(__dirname, 'public')));

app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Route not found.' });
  }
  res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our end.' });
});

app.listen(PORT, () => {
  console.log(`Tenant CRM running on http://localhost:${PORT}`);
});
