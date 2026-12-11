# Manual Test Cases

Run these checks against a development/test database, not production.

## Customer

1. Open `http://localhost:5001/api/health`; confirm the API returns `status: ok`.
2. Register a new account with a valid email and a strong password; confirm the user reaches the dashboard.
3. Try registering the same email again; confirm the app reports that the email is already registered.
4. Log out, then log in with the new account. Confirm a protected page works after login.
5. Try an incorrect password; confirm login is rejected without a generic network error.
6. Add a vehicle and confirm it appears in the vehicle list. Remove it when it has no active bookings.
7. Browse active parking locations, open one, and review its available and unavailable spaces.
8. Try booking without a vehicle; confirm booking is blocked and the dashboard link is offered.
9. Select a saved vehicle and available space; confirm a two-hour reservation appears with location, space, vehicle, status, and calculated price.
10. Try booking an occupied space or a space booked by another request; confirm the API rejects it.
11. Cancel the reservation and confirm the space becomes available again.
12. Update the profile name/phone, reload, and confirm the saved values remain.
13. Log out and confirm protected pages redirect to login; try the old browser session and confirm it is rejected.

## Administrator

1. Use a development admin account created by the protected seed script.
2. Open Admin and verify statistics, locations, users, bookings, and activity logs load.
3. Add a location and add spaces to it. Confirm the location and spaces appear in customer browsing.
4. Deactivate the location and confirm customers can no longer browse it; reactivate it.
5. Disable a test user and confirm that account cannot make authenticated requests; re-enable it.
6. Try an admin-only API as a normal user; confirm it returns `403`.

## Connectivity and deployment

1. Open the frontend on each configured local origin (`localhost:5173` and `localhost:5174`) and confirm login requests pass CORS preflight.
2. Stop the backend and try login; confirm the UI shows an API connection message rather than claiming success.
3. Check `backend\.env` for `MONGODB_URI`, then restart the backend and confirm it reports `MongoDB Atlas connected`.
4. Repeat the customer and admin checks on HTTPS staging with the actual production origins and secure cookies.

Do not run the seed script or these write tests against production data. Automated route tests use mocked models; live authentication and booking persistence must still be verified on a disposable test database.
