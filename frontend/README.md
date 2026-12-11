# ParkPulse frontend

The React/Vite frontend talks to the Express API with credentialed HTTP requests so the browser can send the HttpOnly session cookie.

## Local development

From the project root:

```powershell
npm ci --prefix frontend
npm run dev --prefix frontend
```

By default, the API client uses `http://localhost:5001/api`. If the frontend uses a different address, add that exact origin to `CLIENT_ORIGIN` in `backend/.env` and restart the backend.

## Build and deployment

```powershell
npm run lint --prefix frontend
npm run build --prefix frontend
```

Set `VITE_API_URL` to the deployed HTTPS API URL ending in `/api` before building. Vite embeds this value into the static bundle; it is public configuration, never a place for secrets. Deploy the generated `dist` directory and configure SPA route fallback to `index.html`.
