const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { collection } = require('./store');
const { signToken } = require('./auth');
const { logAction } = require('./audit2');
const { PLANS } = require('./plans');

const router = express.Router();
const organizations = collection('organizations');
const users = collection('users');

function slugify(name) {
  const base = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  let slug = base || 'org';
  let n = 1;
  while (organizations.findOne((o) => o.slug === slug)) {
    slug = `${base}-${n++}`;
  }
  return slug;
}

function genToken() {
  return crypto.randomBytes(20).toString('hex');
}

function isEmail(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v || '');
}

// POST /api/auth/register — creates a brand-new organization plus its
// first user, who becomes that org's 'owner'. This is the only way an
// organization gets created; everyone after this is invited into it.
router.post('/register', (req, res) => {
  const { orgName, name, email, password } = req.body || {};

  if (!orgName || !name || !email || !password) {
    return res.status(400).json({ error: 'orgName, name, email, and password are all required.' });
  }
  if (!isEmail(email)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }
  if (users.findOne((u) => u.email.toLowerCase() === email.toLowerCase())) {
    return res.status(409).json({ error: 'An account with that email already exists.' });
  }

  const org = organizations.insert({
    name: orgName,
    slug: slugify(orgName),
    plan: 'free',
    maxUsers: PLANS.free.maxUsers
  });

  const verifyToken = genToken();
  const passwordHash = bcrypt.hashSync(password, 10);

  const user = users.insert({
    orgId: org.id,
    name,
    email: email.toLowerCase(),
    passwordHash,
    role: 'owner',
    verified: false,
    verifyToken,
    lastActiveAt: null
  });

  logAction({ orgId: org.id, actorId: user.id, actorName: user.name, action: 'auth.register', details: `Organization "${org.name}" created`, req });

  // No outbound email in this demo build — the "sent" verification link
  // is returned directly so the flow is testable end to end. Swap this
  // for a real mail provider (SendGrid, SES, Postmark) in production and
  // stop returning devVerifyLink in the response.
  res.status(201).json({
    message: 'Account created. Verify your email to finish setting up your workspace.',
    org: { id: org.id, name: org.name, slug: org.slug },
    devVerifyLink: `/verify.html?email=${encodeURIComponent(user.email)}&token=${verifyToken}`
  });
});

// POST /api/auth/verify
router.post('/verify', (req, res) => {
  const { email, token } = req.body || {};
  const user = users.findOne((u) => u.email === (email || '').toLowerCase());

  if (!user || user.verifyToken !== token) {
    return res.status(400).json({ error: 'Invalid or expired verification link.' });
  }

  users.update(user.id, { verified: true, verifyToken: null });
  logAction({ orgId: user.orgId, actorId: user.id, actorName: user.name, action: 'auth.email_verified', req });

  res.json({ message: 'Email verified. You can now log in.' });
});

// POST /api/auth/resend-verification
router.post('/resend-verification', (req, res) => {
  const { email } = req.body || {};
  const user = users.findOne((u) => u.email === (email || '').toLowerCase());

  if (!user) {
    // Don't reveal whether the account exists.
    return res.json({ message: 'If that account exists, a new verification link has been issued.' });
  }
  if (user.verified) {
    return res.json({ message: 'That account is already verified — you can log in.' });
  }

  const verifyToken = genToken();
  users.update(user.id, { verifyToken });

  res.json({
    message: 'New verification link issued.',
    devVerifyLink: `/verify.html?email=${encodeURIComponent(user.email)}&token=${verifyToken}`
  });
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = users.findOne((u) => u.email === (email || '').toLowerCase());

  if (!user || !bcrypt.compareSync(password || '', user.passwordHash)) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }
  if (!user.verified) {
    return res.status(403).json({ error: 'Please verify your email before logging in.', unverified: true });
  }

  const org = organizations.findOne((o) => o.id === user.orgId);
  const token = signToken(user);

  users.update(user.id, { lastActiveAt: new Date().toISOString() });
  logAction({ orgId: user.orgId, actorId: user.id, actorName: user.name, action: 'auth.login', req });

  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
    org: { id: org.id, name: org.name, slug: org.slug, plan: org.plan }
  });
});

module.exports = router;
