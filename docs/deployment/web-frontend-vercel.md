# Web app frontend on Vercel

The React + Vite app in `functional-ui-models-backend/frontend/` builds to static files. Vercel serves them and **forwards `/api/*` to the backend**, so the browser only ever talks to the Vercel origin: no CORS setup, and sign-in tokens never cross origins. On the laptop, nginx does the same two jobs:

| nginx on the laptop | On Vercel ([`frontend/vercel.json`](../../functional-ui-models-backend/frontend/vercel.json)) |
|---|---|
| Serves the built files | Vercel serves the build output |
| Proxies `/api` to the API (same origin) | A rewrite sends `/api/:path*` to the API on Render (same origin for the browser) |
| Security headers and CSP | The same headers in the `headers` block. `connect-src` also allows `https:`, because the external-provider feature calls an HTTPS endpoint the user types in |

Deploy the backend first ([web-backend-render.md](web-backend-render.md)).

## 1. Point the rewrite at your API

`vercel.json` holds the only copy of the API address:

```json
{ "source": "/api/:path*", "destination": "https://madeye-moody-backend.onrender.com/api/:path*" }
```

`madeye-moody-backend` is the team's current Render service. If you deploy the API from this repository's `render.yaml` instead, its service is called `mml-api`, so change the destination to `https://mml-api.onrender.com/api/:path*` (or your custom domain) and commit it. Nothing else changes.

## 2. Create the project

1. vercel.com → **Add New → Project** → import the repository.
2. **Root Directory**: `functional-ui-models-backend/frontend`. This is required: the repository root is not the app.
3. **Framework Preset**: Vite (build `npm run build`, output `dist`).
4. **Environment Variables**: leave `VITE_API_URL` **unset or empty**. The app then calls relative `/api/v1/...` paths, which the rewrite forwards. Optional: `VITE_BAND_LOW=0.35` and `VITE_BAND_HIGH=0.65`, equal to the backend's `MML_BAND_LOW` / `MML_BAND_HIGH`.

`VITE_*` values are baked into the JavaScript at build time and are public. Never put a secret or an API key there.

5. **Deploy**, and note the production URL.

## 3. Check it

1. Open the Vercel URL. The page loads the model list from `GET /api/v1/models` through the rewrite. If it says it cannot reach the analysis server, check the rewrite destination and that the Render API is awake (free instances sleep).
2. Analyse an image, an audio clip and a short video. The result card shows the verdict, "Why this verdict" and the heatmaps.
3. DevTools → Network: requests go to the Vercel origin (`/api/v1/...`), not to `onrender.com`. Console: no CSP errors.
4. DevTools → Network → the document: the response has `Content-Security-Policy`, `X-Frame-Options: DENY` and `X-Content-Type-Options: nosniff`.

## Calling the API directly instead (cross-origin)

Only if you cannot use the rewrite: set `VITE_API_URL=https://<your-api>` (no trailing slash, no `/api/v1`) and rebuild, then allow the origin on the API:

```
MML_CORS_ORIGINS=["https://<project>.vercel.app"]
```

The API allows the `Authorization` header cross-origin, so sign-in works. Preview deployments get a new URL per branch; admit them with `MML_CORS_ORIGIN_REGEX` including your team slug, so other people's projects don't match.

## Notes

- **Upload size.** Through the rewrite, uploads pass through Vercel's proxy, which has its own request-size and timeout limits (see Vercel's limits page for your plan). Test a large video after deploying; if it fails at Vercel, use the direct cross-origin setup above. The API itself enforces 10 MB image, 25 MB audio, 100 MB video.
- **Contract check.** CI's `python -m scripts.check_parity ../frontend` still applies; hosting doesn't change the API contract.
- **Local development** is unchanged: `npm run dev` with an empty `VITE_API_URL`, and Vite proxies `/api` to `:8000`.
