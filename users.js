const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { collection } = require('./store');
const { requireAuth } = require('./auth');
const { requireRole } = require('./rbac');
const { logAction } = require('./audit2');
const { PLANS } = require('./plans');

const router = express.Router();
const users = collection('users');
const organizations = collection('organizations');

router.use(requireAuth);

function publicUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    verified: u.verified,
    lastActiveAt: u.lastActiveAt,
    createdAt: u.createdAt
  };
}

function isEmail(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v || '');
}

// GET /api/users — everyone in the org can see their teammates
router.get('/', (req, res) => {
  const team = users.find((u) => u.orgId === req.tenantId).map(publicUser);
  res.json({ users: team });
});

// GET /api/users/activity — recent activity ordering (activity tracking)
router.get('/activity', (req, res) => {
  const team = users
    .find((u) => u.orgId === req.tenantId)
    .map(publicUser)
    .sort((a, b) => new Date(b.lastActiveAt || 0) - new Date(a.lastActiveAt || 0));
  res.json({ users: team });
});

// POST /api/users/invite — admin+ only. No real email is sent in this
// demo; a one-time password + verification link are returned directly
// so the flow is testable. Swap for a real invite-email provider later.
router.post('/invite', requireRole('admin'), (req, res) => {
  const { name, email, role } = req.body || {};

  if (!name || !email) {
    return res.status(400).json({ error: 'name and email are required.' });
  }
  if (!isEmail(email)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }
  const targetRole = ['member', 'admin'].includes(role) ? role : 'member';
  if (targetRole === 'admin' && req.user.role !== 'owner') {
    return res.status(403).json({ error: 'Only the owner can invite new admins.' });
  }
  if (users.findOne((u) => u.email.toLowerCase() === email.toLowerCase())) {
    return res.status(409).json({ error: 'That email is already part of a workspace.' });
  }

  const org = organizations.findOne((o) => o.id === req.tenantId);
  const seatCount = users.count((u) => u.orgId === req.tenantId);
  const planInfo = PLANS[org.plan] || PLANS.free;
  if (seatCount >= planInfo.maxUsers) {
    return res.status(409).json({
      error: `Seat limit reached for the ${planInfo.label} plan (${planInfo.maxUsers} users). Upgrade to invite more people.`
    });
  }

  const tempPassword = crypto.randomBytes(6).toString('base64url');
  const verifyToken = crypto.randomBytes(20).toString('hex');

  const newUser = users.insert({
    orgId: req.tenantId,
    name,
    email: email.toLowerCase(),
    passwordHash: bcrypt.hashSync(tempPassword, 10),
    role: targetRole,
    verified: false,
    verifyToken,
    lastActiveAt: null
  });

  logAction({ orgId: req.tenantId, actorId: req.user.id, actorName: req.user.name, action: 'user.invited', details: `Invited ${email} as ${targetRole}`, req });

  res.status(201).json({
    message: `${name} has been invited as ${targetRole}.`,
    user: publicUser(newUser),
    devInvite: {
      tempPassword,
      verifyLink: `/verify.html?email=${encodeURIComponent(newUser.email)}&token=${verifyToken}`
    }
  });
});

// PATCH /api/users/:id/role — owner only
router.patch('/:id/role', requireRole('owner'), (req, res) => {
  const target = users.findOne((u) => u.id === req.params.id && u.orgId === req.tenantId);
  if (!target) return res.status(404).json({ error: 'User not found in your organization.' });
  if (target.role === 'owner') {
    return res.status(403).json({ error: "The owner's role can't be changed. Transfer ownership first." });
  }

  const { role } = req.body || {};
  if (!['member', 'admin'].includes(role)) {
    return res.status(400).json({ error: "Role must be 'member' or 'admin'." });
  }

  const updated = users.update(target.id, { role });
  logAction({ orgId: req.tenantId, actorId: req.user.id, actorName: req.user.name, action: 'user.role_changed', details: `${target.name} → ${role}`, req });

  res.json({ user: publicUser(updated) });
});

// DELETE /api/users/:id — admin+ only, can't remove the owner or yourself
router.delete('/:id', requireRole('admin'), (req, res) => {
  const target = users.findOne((u) => u.id === req.params.id && u.orgId === req.tenantId);
  if (!target) return res.status(404).json({ error: 'User not found in your organization.' });
  if (target.role === 'owner') {
    return res.status(403).json({ error: 'The organization owner cannot be removed.' });
  }
  if (target.id === req.user.id) {
    return res.status(403).json({ error: "You can't remove your own account here." });
  }

  users.remove(target.id);
  logAction({ orgId: req.tenantId, actorId: req.user.id, actorName: req.user.name, action: 'user.removed', details: `Removed ${target.name} (${target.email})`, req });

  res.json({ message: `${target.name} has been removed from the workspace.` });
});

module.exports = router;
