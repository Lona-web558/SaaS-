const { collection } = require('./store');
const auditLogs = collection('auditLogs');

/**
 * Record an audit trail entry, scoped to a tenant (organization).
 * action examples: 'auth.login', 'auth.register', 'user.invited',
 * 'user.role_changed', 'user.removed', 'org.updated', 'org.plan_changed'
 */
function logAction({ orgId, actorId, actorName, action, details = '', req = null }) {
  auditLogs.insert({
    orgId,
    actorId,
    actorName,
    action,
    details,
    ip: req ? (req.headers['x-forwarded-for'] || req.socket.remoteAddress) : null
  });
}

module.exports = { logAction };
