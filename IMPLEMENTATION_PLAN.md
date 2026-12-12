# ParkPulse Complete Upgrade Implementation Plan

## Branch and backup

- Repository: `krishnakumarg2025cce-ship-it/ParkPulse`
- Backup branch: `feature/admin-dashboard`
- `main` remains unchanged
- No source, schema, environment, or database changes have been made
- Existing working tree was clean before branch creation

## 1. Repository inspection summary

### Existing architecture

- React 19 and Vite frontend in `frontend/`
- Express 5 and Mongoose backend in `backend/`
- MongoDB Atlas-backed models for users, sessions, vehicles, locations, slots, bookings, notifications, and activity logs
- JWT authentication stored in HttpOnly cookies
- Server-side session records and activity logs
- Existing CORS allowlist, Helmet, rate limiting, Zod validation, and bcrypt password hashing
- Existing normal-user registration and login flows
- Existing `User.role` supports `user` and `admin`

### Existing functionality found

- Public location listing and active-location detail pages
- Vehicle management
- Two-hour booking workflow
- Booking overlap and ownership checks
- Booking cancellation and slot release
- User profile and session logout
- Existing protected admin dashboard at `/admin`
- Existing admin APIs for locations, slots, users, bookings, dashboard counts, and audit logs
- Existing one-time `create-admin` command and development seed command
- Existing Jest/Supertest coverage using mocked models

### Gaps and risks to address

- There is no separate admin login experience; `/login` accepts any role and redirects all users to `/dashboard`
- The existing admin dashboard is a monolithic page rather than a clearly navigable role-specific interface
- The dashboard has incomplete status counts: occupied slots and reservation status totals are not returned
- Location deletion permanently deletes its slots and does not guard active reservations
- Slot deletion and updates do not currently guard active reservations
- Admin user updates do not prevent an administrator from disabling their own account
- Location and reservation APIs lack complete search, filtering, and pagination
- Location creation and slot management are not automated as one workflow
- Reservation status updates allow arbitrary status transitions that could corrupt booking history
- Public location listing currently lacks name/address search and price/availability filters
- Automated tests do not validate live MongoDB persistence or deployment behavior
- Frontend state and loading/error handling need a focused admin redesign rather than unrelated changes

## 2. Implementation constraints

- Preserve the existing API response shape and route names where frontend code depends on them
- Preserve the existing user registration, login, logout, vehicle, location, booking, and profile flows
- Keep `User.role` as the trusted backend authorization source
- Never accept an admin role from public registration or frontend state
- Preserve existing MongoDB documents and do not run destructive seed or reset scripts
- Use transactions or atomic database operations for operations that could affect booking integrity
- Protect active reservations when locations or slots are deleted or modified
- Add no public admin-registration endpoint
- Do not expose passwords, password hashes, JWTs, or session tokens
- Do not change deployment hosts or production environment variables except where explicitly required and approved
- Run focused tests after each stage before proceeding
- Do not merge or deploy without explicit approval

## 3. Stage-by-stage workflow

### Stage 3: Admin account initialization

- Verify and refine the existing `create-admin` command
- Require `ADMIN_EMAIL` and `ADMIN_PASSWORD`
- Reject missing, weak, duplicate, or conflicting account states
- Keep passwords out of logs and API responses
- Add focused tests for creation, duplicate rejection, and non-admin email conflicts
- Exit criteria: a fresh disposable database can initialize one admin once, and the command never overwrites an account

### Stage 4: Admin authentication and authorization

- Retain the existing JWT cookie and server-side session architecture
- Add an admin-only login path such as `POST /api/auth/admin/login`
- Reject normal users by checking the stored database role
- Preserve existing normal-user login behavior
- Strengthen authentication and authorization tests
- Add an admin-only logout or reuse the existing logout endpoint without weakening session handling
- Exit criteria: admin login succeeds only for stored admins; normal users and invalid credentials are rejected

### Stage 5: Test admin authentication

- Test valid admin login, invalid password, inactive admin, normal-user rejection, missing session, and forged JWT/role attempts
- Test all admin-only endpoints as anonymous, normal-user, inactive-user, and admin identities
- Exit criteria: all authentication/RBAC tests pass locally

### Stage 6: Admin dashboard

- Add a separate `/admin/login` frontend route
- Add or expand a responsive admin layout and navigation
- Replace or supplement the monolithic dashboard with dashboard summary cards
- Return real totals for locations, slots, available slots, occupied slots, maintenance slots, and reservation status totals
- Add recent reservations, location overview, and slot availability views
- Preserve loading, empty, success, and error states
- Exit criteria: real MongoDB data appears for every displayed metric and unauthorized access redirects or is denied

### Stage 7: Location management

- Add complete backend search, filtering, pagination, edit, detail, activate/deactivate, and safe-delete operations
- Prevent duplicate active or inactive locations only when the chosen duplicate rule is confirmed from existing data
- Preserve existing location fields and response shapes
- Support existing database fields and optional image URL only if already present
- Add confirmation handling and clear success/error feedback in the frontend
- Exit criteria: locations can be created, viewed, searched, edited, activated, and safely deleted without breaking public browsing or active reservations

### Stage 8: Parking slot management

- Add backend list/detail/update operations and frontend management controls
- Support location filtering and slot status/type filtering
- Prevent slot deletion or status changes that invalidate an active reservation
- Use database checks for uniqueness and active reservations
- Keep slot status synchronized with reservation lifecycle
- Exit criteria: slot operations preserve availability consistency and active reservations remain intact

### Stage 9: User management

- Add paginated search and detail endpoints for registered users
- Add booking history by user to existing admin data
- Prevent deactivating or removing the current administrator
- Keep password fields excluded from every response
- Exit criteria: admins can inspect and safely activate/deactivate users

### Stage 10: Reservation management

- Add paginated search and filters for status, date range, location, customer, and slot
- Add reservation detail/customer detail responses
- Define a limited set of allowed status transitions
- Preserve owner cancellation and prevent arbitrary corruption
- Add frontend filters, booking detail, and read-only monitoring
- Exit criteria: admins can monitor, filter, and cancel/manage reservations through validated workflows only

### Stage 11: Existing user interface improvements

- Add show/hide password to normal and admin login forms
- Improve validation and loading/connection states
- Preserve existing routes and navigation
- Add a clearly labeled admin entry without confusing normal users
- Improve location search and filters only through compatible backend query parameters
- Add appropriate success notifications and cancellation confirmations
- Exit criteria: existing customer flows retain their behavior and regressions are covered

### Stage 12: Regression testing

- Run backend Jest/Supertest suite
- Run frontend lint and production build
- Run focused live-API tests on a disposable MongoDB database
- Re-test registration, login, logout, locations, vehicles, booking, double-booking prevention, cancellation, profile, and admin flows
- Verify CORS and HttpOnly cookie behavior locally
- Exit criteria: no FAIL results in affected areas and every new feature is covered or explicitly marked NOT TESTED

### Stage 13: Documentation and deployment preparation

- Create `PROJECT_STATUS.md`
- Record files created/modified, API endpoints, environment variables, database changes, test results, and remaining issues
- Verify frontend API configuration and backend CORS settings
- Document the one-time admin initialization process
- Prepare but do not execute merge or deployment
- Exit criteria: review and local testing complete; explicit approval is required for merge/deploy

## 4. Testing strategy

Targeted tests will be added beside existing Jest files where behavior changes:

- Admin initialization
- Admin login and normal-user rejection
- Admin authorization
- Location CRUD/search/filter safety
- Slot management and active-reservation protection
- User activation/deactivation and self-protection
- Reservation filtering and status-transition validation
- Dashboard count accuracy
- Existing auth and booking regressions
- Frontend build and lint validation

Live MongoDB and production-host tests will use disposable or staging resources only. No production database writes or credentials will be used.

## 5. Proposed API evolution

Existing API names will remain preferred for backward compatibility. New endpoints will be limited to concrete gaps:

- `POST /api/auth/admin/login`
- Enhanced existing `/api/dashboard` response
- Enhanced existing location and slot endpoints
- Enhanced existing user and booking list endpoints
- Detail endpoints for users and bookings if required
- No public admin registration endpoint

## 6. Stop points

Work stops after:

- Creating this implementation plan
- Completing each implementation stage
- Any test failure or data-safety issue

Each stage will be reported before the next stage begins. No merge or deployment will occur without approval.
