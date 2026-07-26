const express = require('express');
const { collection } = require('./store');
const { requireAuth } = require('./auth');
const { requireRole } = require('./rbac');

const router = express.Router();
const auditLogs = collection('auditLogs');

router.use(requireAuth, requireRole('admin'));

// GET /api/audit?action=user.invited&page=1&pageSize=25
router.get('/', (req, res) => {
  const { action, page = '1', pageSize = '25' } = req.query;

  let entries = auditLogs
    .find((l) => l.orgId === req.tenantId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  if (action) {
    entries = entries.filter((l) => l.action === action);
  }

  const p = Math.max(1, parseInt(page, 10) || 1);
  const size = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 25));
  const start = (p - 1) * size;
  const paged = entries.slice(start, start + size);

  res.json({
    total: entries.length,
    page: p,
    pageSize: size,
    entries: paged
  });
});

module.exports = router;
