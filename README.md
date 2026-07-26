# Tenant CRM

Multi-tenant SaaS CRM starter — Express backend, JWT auth, role-based access
control, tenant isolation, audit logs, seat-limited subscription plans, and a
Bootstrap + vanilla-JS dark-terminal frontend.

## Stack

- **Backend:** Node.js, Express, JWT (`jsonwebtoken`), `bcryptjs`, `express-rate-limit`
- **Storage:** a small file-backed JSON store (`db/store.js`) — zero native
  dependencies, so it deploys cleanly on Render/Netlify-style hosts with no
  native build step. Swap in Postgres + Prisma later without touching route
  logic much, since every route talks to the same `collection()` API.
- **Frontend:** static HTML5 + CSS3 + Bootstrap 5 + vanilla JS (no build step)

## Setup

```bash
npm install
cp .env.example .env     # then edit JWT_SECRET to a long random string
npm start
```

Visit `http://localhost:3000`.

## How the pieces fit together

```
server.js                  → app entrypoint, mounts routers, serves /public
middleware/auth.js         → verifies JWT, loads req.user + req.org + req.tenantId
middleware/rbac.js         → requireRole('admin'|'owner') guards
middleware/rateLimiters.js → authLimiter (login/register), apiLimiter (everything else)
routes/auth.js             → register, verify, resend-verification, login
routes/orgs.js             → view/rename org, change plan
routes/users.js            → list team, invite, change role, remove
routes/audit.js            → paginated audit trail (admin+ only)
db/store.js                → JSON-file collections: organizations, users, auditLogs
utils/plans.js             → free / pro / enterprise seat limits
utils/audit.js             → logAction() helper used by every mutating route
public/                    → landing, register, login, verify, dashboard
```

## Tenant isolation

Every authenticated route reads `req.tenantId`, which is set once in
`middleware/auth.js` from the JWT's `orgId` claim — never from a client-
supplied org id in the URL or body. Every query filters on `orgId ===
req.tenantId`, so there's no code path where one organization's data can be
returned for another.

## Roles

`member` < `admin` < `owner`. Enforced by `requireRole()`:

- **member** — view team, view own org info
- **admin** — invite/remove non-admins, view audit log
- **owner** — rename org, change plan, promote/demote roles, invite admins.
  There is exactly one owner per org (the account that created it); the
  owner's role can't be changed or removed through the API.

## Email verification (demo mode)

No mail provider is wired up. Register or invite flows return a
`devVerifyLink` / `devInvite` object directly in the API response instead of
sending real email — the UI shows it inline so the flow is fully testable.
Swap in SendGrid/SES/Postmark before shipping this for real, and stop
returning those fields once you do.

## Subscription plans

Defined in `utils/plans.js`:

| Plan | Seats | Price |
|---|---|---|
| Free | 3 | $0 |
| Pro | 20 | $49 |
| Enterprise | Unlimited | $199 |

Inviting past the seat limit is rejected with a 409; downgrading to a plan
with fewer seats than your current headcount is also rejected.

## Security notes

- Passwords hashed with bcrypt (10 rounds)
- JWT signed with `JWT_SECRET`, 7-day expiry
- Rate limiting on auth endpoints (20 attempts / 15 min / IP) and the general
  API (120 req / min / IP)
- Basic hardening headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`)
- This is a portfolio/demo-grade build — get a real security review before
  handling real customer data in production.
