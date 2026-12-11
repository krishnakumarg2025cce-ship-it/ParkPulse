# ParkPulse

ParkPulse is a MERN parking-slot reservation app. Customers can browse locations, save vehicles, reserve an available slot for the next two hours, and cancel a reservation. Administrators can manage locations, parking spaces, accounts, and booking records.

## Stack

- React 19 and Vite frontend
- Express 5 and Mongoose backend
- MongoDB Atlas
- JWT authentication in HttpOnly cookies

## Local setup (Windows PowerShell)

Requirements: Node.js 22 or later and access to a MongoDB database.

1. Copy the backend template only if the private file does not already exist:

   ```powershell
   if (!(Test-Path .\backend\.env)) { Copy-Item .\backend\.env.example .\backend\.env }
   ```

2. Edit `backend\.env`. Set `MONGODB_URI` to your Atlas connection string and set `JWT_SECRET` to a unique random value of at least 32 characters. Keep this file private. The default local CORS origins are ports 5173 and 5174.

3. Install dependencies:

   ```powershell
   npm ci --prefix backend
   npm ci --prefix frontend
   ```

4. Start the backend in one terminal:

   ```powershell
   npm run dev --prefix backend
   ```

   It should print `MongoDB Atlas connected` and `ParkPulse API listening on port 5001`.

5. Start the frontend in a second terminal:

   ```powershell
   npm run dev --prefix frontend
   ```

   Open the Vite URL it prints. The usual URL is `http://localhost:5173`.

6. Check the API:

   ```powershell
   Invoke-RestMethod http://localhost:5001/api/health
   ```

### Optional development data

The seed command creates an administrator and fills only missing demo location/space records. It never resets existing records and refuses to run when `NODE_ENV=production`. Set `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` in `backend\.env`, then run:

```powershell
npm run seed --prefix backend
```

Only run this against a development/test database you control. The admin password is hashed using the same User model hook as normal registrations. There is no built-in public admin-registration route.

## Useful commands

```powershell
npm test --prefix backend
npm run lint --prefix backend
npm run lint --prefix frontend
npm run build --prefix frontend
```

For local Docker Compose, copy the root `.env.example` to `.env` if you want to set build-time frontend URLs, configure `backend\.env`, then run `docker compose up --build`. The frontend container serves the SPA on port 5173; the API is on port 5001.

## API overview

- `GET /api/health`
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`
- `GET /api/auth/me`, `PATCH /api/auth/profile`
- `GET /api/locations`, `GET /api/locations/:id`
- Admin: `GET /api/admin/locations`, `POST/PUT /api/locations`, `PATCH /api/locations/:id/status`
- `GET /api/slots`; admin: `POST/PUT/DELETE /api/slots`
- `GET/POST/DELETE /api/vehicles`
- `GET/POST /api/bookings`, `PATCH /api/bookings/:id/cancel`
- Admin: `GET /api/users`, `PATCH /api/users/:id/status`, `GET /api/dashboard`, `GET /api/logs`

## Deployment

### Backend (Render or another Node host)

- Root directory: `backend`
- Build command: `npm ci`
- Start command: `npm start`
- Configure `NODE_ENV=production`, `MONGODB_URI`, a new `JWT_SECRET` (32+ characters), `CLIENT_ORIGIN` (the exact HTTPS frontend origin), and `COOKIE_SECURE=true`. The host supplies `PORT`.
- Allow the backend host to connect to MongoDB Atlas. Do not run the seed script against production.
- To create the first production administrator, set `ADMIN_EMAIL` and a temporary strong `ADMIN_PASSWORD` in the host environment, run `npm run create-admin --prefix backend` once in the host shell, then remove `ADMIN_PASSWORD`. The command refuses to overwrite an existing account.

### Frontend (Vercel or another static host)

- Root directory: `frontend`
- Build command: `npm ci && npm run build`
- Output directory: `dist`
- Set `VITE_API_URL` to the backend's HTTPS API base, for example `https://your-api.example.com/api`.
- Configure the host to route SPA paths such as `/dashboard` to `index.html`.

Production frontend and backend are cross-origin, so the API must allow the exact frontend origin and issue cookies with `SameSite=None; Secure`. Never put backend secrets in `VITE_*` variables.

## Environment files and security

- `backend/.env.example` documents backend variables; `frontend/.env.example` documents the public API URL; the root `.env.example` documents Compose build-time URL settings.
- Actual `.env` files are ignored by Git. Never commit them.
- Secrets were previously present in example files. Rotate the MongoDB database password, JWT secret, and Cloudinary credentials if they were real or committed. Cloudinary is no longer used by the app.
- Live login/registration and deployment still need to be verified against the owner's configured production services.
