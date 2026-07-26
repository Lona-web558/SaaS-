const express = require('express');
const { collection } = require('./store');
const { requireAuth } = require('./auth');
const { requireRole } = require('./rbac');
const { logAction } = require('./audit2');
const { PLANS, planOrDefault } = require('./plans');

const router = express.Router();
const organizations = collection('organizations');
const users = collection('users');

router.use(requireAuth);

// GET /api/org — current org, scoped by req.tenantId (never a client-supplied id)
router.get('/', (req, res) => {
  const org = organizations.findOne((o) => o.id === req.tenantId);
  const seatCount = users.count((u) => u.orgId === req.tenantId);
  const planInfo = PLANS[org.plan] || PLANS.free;

  res.json({
    org: {
      id: org.id,
      name: org.name,
      slug: org.slug,
      plan: org.plan,
      createdAt: org.createdAt
    },
    usage: {
      seatCount,
      seatLimit: planInfo.maxUsers === Infinity ? null : planInfo.maxUsers
    },
    plans: PLANS
  });
});

// PATCH /api/org — rename the org (owner only)
router.patch('/', requireRole('owner'), (req, res) => {
  const { name } = req.body || {};
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Organization name cannot be empty.' });
  }

  const updated = organizations.update(req.tenantId, { name: name.trim() });
  logAction({ orgId: req.tenantId, actorId: req.user.id, actorName: req.user.name, action: 'org.updated', details: `Renamed to "${name.trim()}"`, req });

  res.json({ org: updated });
});

// PATCH /api/org/plan — change subscription plan (owner only)
router.patch('/plan', requireRole('owner'), (req, res) => {
  const { plan } = req.body || {};
  const normalized = planOrDefault(plan);

  if (!PLANS[plan]) {
    return res.status(400).json({ error: `Unknown plan "${plan}". Choose one of: ${Object.keys(PLANS).join(', ')}.` });
  }

  const seatCount = users.count((u) => u.orgId === req.tenantId);
  const newLimit = PLANS[normalized].maxUsers;
  if (seatCount > newLimit) {
    return res.status(409).json({
      error: `Can't downgrade to ${PLANS[normalized].label}: you have ${seatCount} active users, which exceeds its ${newLimit}-seat limit.`
    });
  }

  const updated = organizations.update(req.tenantId, { plan: normalized, maxUsers: newLimit });
  logAction({ orgId: req.tenantId, actorId: req.user.id, actorName: req.user.name, action: 'org.plan_changed', details: `Plan changed to ${PLANS[normalized].label}`, req });

  res.json({ org: updated });
});

module.exports = router;
