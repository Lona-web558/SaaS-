const jwt = require('jsonwebtoken');
const { collection } = require('./store');

const users = collection('users');
const organizations = collection('organizations');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me-in-production';

/**
 * requireAuth verifies the bearer token, then re-loads the user and org
 * fresh from the store on every request (not just trusting the token
 * payload) so a deactivated user or deleted org is rejected immediately
 * rather than staying valid until the token expires.
 */
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Missing or malformed Authorization header.' });
  }

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session. Please log in again.' });
  }

  const user = users.findOne((u) => u.id === payload.sub);
  if (!user) {
    return res.status(401).json({ error: 'Account no longer exists.' });
  }
  if (!user.verified) {
    return res.status(403).json({ error: 'Please verify your email before continuing.' });
  }

  const org = organizations.findOne((o) => o.id === user.orgId);
  if (!org) {
    return res.status(401).json({ error: 'Organization no longer exists.' });
  }

  // Tenant isolation anchor: every downstream handler reads req.tenantId,
  // never a client-supplied org id, so a user can never act outside
  // the organization their account belongs to.
  req.user = user;
  req.org = org;
  req.tenantId = org.id;

  users.update(user.id, { lastActiveAt: new Date().toISOString() });

  next();
}

function signToken(user) {
  return jwt.sign({ sub: user.id, orgId: user.orgId, role: user.role }, JWT_SECRET, {
    expiresIn: '7d'
  });
}

module.exports = { requireAuth, signToken, JWT_SECRET };
