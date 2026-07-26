// Role hierarchy: owner > admin > member.
// Every org has exactly one owner (its creator). Admins can manage the
// team and settings but can't delete the org or demote the owner.
// Members have read/write access to CRM data but not team management.
const ROLE_RANK = { member: 1, admin: 2, owner: 3 };

/**
 * requireRole(minRole) — use after requireAuth. Blocks the request
 * unless req.user.role meets or exceeds the given rank.
 */
function requireRole(minRole) {
  const minRank = ROLE_RANK[minRole] ?? 99;
  return (req, res, next) => {
    const userRank = ROLE_RANK[req.user.role] ?? 0;
    if (userRank < minRank) {
      return res.status(403).json({
        error: `This action requires the '${minRole}' role or higher.`
      });
    }
    next();
  };
}

module.exports = { requireRole, ROLE_RANK };
