# Web app frontend on Vercel

The React + Vite app in `functional-ui-models-backend/frontend/` builds to static files. Vercel serves them, and the browser calls the Render API directly over HTTPS. On the laptop, nginx did two jobs, and on Vercel each is handled differently:

| nginx on the laptop | On Vercel |
|---|---|
| Served `dist/` | Vercel serves `dist/` (config in [`frontend/vercel.json`](../../functional-ui-models-backend/frontend/vercel.json)) |
| Proxied `/api` to the API (same origin, no CORS) | The app calls `VITE_API_URL` (the Render API), and the API allows the Vercel origin through CORS |
| Security headers and CSP | The same headers in `vercel.json`. The CSP allows calls to `https://*.onrender.com` |

Deploy the backend first ([web-backend-render.md](web-backend-render.md)): the frontend needs its URL at **build time**.

## 1. Create the project

1. vercel.com → **Add New → Project** → import the repository.
2. **Root Directory**: `functional-ui-models-backend/frontend`. This is required: the repository root is not the app.
3. **Framework Preset**: Vite. Build, install and output settings come from `vercel.json` (`npm ci`, `npm run build`, `dist`).
4. **Environment Variables** (all environments):

| Name | Value | Notes |
|---|---|---|
| `VITE_API_URL` | `https://mml-api.onrender.com` | **Required.** Your Render API URL, no trailing slash, no `/api/v1`. Unset, the build falls back to `http://localhost:8000` |
| `VITE_BAND_LOW` | `0.35` | Optional. Must equal the backend's `MML_BAND_LOW` |
| `VITE_BAND_HIGH` | `0.65` | Optional. Must equal `MML_BAND_HIGH` |

`VITE_*` values are baked into the JavaScript at build time and are public. Never put a secret or an API key there.

5. **Deploy**. Note the production URL, e.g. `https://mad-eye-moody-lens.vercel.app`.

## 2. Allow the frontend on the API (CORS)

On Render → `mml-api` → **Environment**:

```
MML_CORS_ORIGINS=["https://mad-eye-moody-lens.vercel.app"]
```

Use the exact origin: scheme + host, no trailing slash. Add a custom domain the same way, e.g. `["https://mad-eye-moody-lens.vercel.app","https://lens.example.org"]`. Save; the API redeploys.

**Preview deployments** get a new URL for every branch and commit (`https://<project>-<hash>-<team>.vercel.app`). To let them call the API too, widen the regex that already admits the extensions instead of listing each URL:

```
MML_CORS_ORIGIN_REGEX=^(chrome-extension://[a-p]{32}|https://mad-eye-moody-lens-[a-z0-9-]+-<team-slug>\.vercel\.app)$
```

Keep the team slug in it, so other people's Vercel projects don't match.

## 3. Check it

1. Open the Vercel URL. The app loads the model list from `GET /api/v1/models`. If it says it cannot reach the analysis server, check `VITE_API_URL` (rebuild after changing it) and the CORS origin.
2. Analyse an image, an audio clip and a short video. The video shows progress, then the result card with the Grad-CAM heatmap.
3. Browser DevTools → Console: no CSP or CORS errors.

## Notes

- **Changing the API URL** needs a rebuild: Vercel → Deployments → Redeploy. `VITE_*` values are not read at runtime.
- **Custom API domain.** If the API is not on `*.onrender.com` (e.g. `api.example.org` on Render), add it to `connect-src` in `vercel.json`. Otherwise the CSP blocks the calls.
- **Upload size.** Uploads go straight from the browser to Render, not through Vercel, so Vercel's request-body limits don't apply. The API enforces 10 MB image, 25 MB audio, 100 MB video.
- **Contract check.** CI's `python -m scripts.check_parity ../frontend` still applies. Hosting doesn't change the API contract.
- **Local development** is unchanged: `npm run dev` with an empty `VITE_API_URL`, and Vite proxies `/api` to `:8000`.
