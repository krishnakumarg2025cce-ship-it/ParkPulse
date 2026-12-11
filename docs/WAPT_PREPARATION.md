# WAPT Preparation

## Implemented controls

- Helmet security headers and a disabled `X-Powered-By` header
- Explicit CORS allowlist with credential support
- HttpOnly session cookie; `Secure` and `SameSite=None` in production
- bcrypt password hashing and login rate limiting/temporary lockout
- Server-validated request bodies and booking ownership checks
- Session records checked on every authenticated API request and removed on logout
- Role checks for admin routes
- Activity logs and centralized error responses

## Still required before public launch

- Rotate any credentials that were present in tracked environment examples or shared outside the team.
- Run `npm audit` and review any remaining advisories; do not force major dependency downgrades.
- Inspect the repository's full Git history for previously committed secrets and remove/purge them if present.
- Run authentication, booking, and role-access manual tests against HTTPS staging with test accounts.
- Confirm production MongoDB Atlas network access is restricted to the deployed backend.
- Verify cookies in the target browser with the actual frontend/backend HTTPS origins.
- Run OWASP ZAP/Burp only against an authorized staging deployment.

The local automated tests use mocked models for auth and booking route behavior; they do not prove a live production security assessment.
