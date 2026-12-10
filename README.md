# URL Shortener + Analytics

A full-stack URL shortener (React + Express + MongoDB) with **click analytics**: every visit to a short link is recorded with its date, device, browser and referrer, and visualised in a per-link dashboard. Custom aliases, QR codes and a one-service production deploy included.

![URL Shortener dashboard: stats cards (3 links, 17 clicks), shorten form with custom alias, and links list with click counts](docs/screenshot.png)

## Features

- **Shorten URLs** — paste any long link; scheme-less inputs (`example.com/page`) are normalised automatically, non-http(s) URLs are rejected
- **Custom aliases** — claim `/your-name` style codes (validated: 3–32 chars, letters/digits/`-`/`_`, reserved paths blocked, duplicates → 409)
- **Auto codes** — ambiguity-free random 6-character codes (`0/O`, `1/l/I` excluded)
- **Click tracking on every redirect** (302, so counts stay accurate) — recorded server-side with device/browser classification, referrer and timestamp
- **Analytics dashboard per link**
  - Clicks per day for the last 14 days (bar chart)
  - Device breakdown (Desktop / Mobile / Tablet) and browsers
  - Top referrers and a recent-clicks feed (time · device · browser · referrer)
- **QR codes** — one click renders a scannable QR for any link
- **Dashboard stats** — total links, total clicks, clicks today, top link
- Search links, copy-to-clipboard, delete with confirmation (click history goes with it)
- Production-hardened like a real deployment: `/health` endpoint with DB status, env-based CORS, guarded Mongo connection, SPA fallback that still resolves short codes at the root

## API

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/links` | Create `{ originalUrl, alias?, title? }` → `201` link |
| `GET` | `/api/links` | List links (newest first) |
| `GET` | `/api/links/:code/stats` | Analytics: 14-day clicks, devices, browsers, referrers, recent clicks |
| `DELETE` | `/api/links/:code` | Delete link + its clicks |
| `GET` | `/api/stats` | Totals: links, clicks, clicks today, top link |
| `GET` | `/:code` | Track click → `302` redirect to the original URL |
| `GET` | `/health` | `{ status, db, uptimeSeconds }` |

Errors are JSON: `{ "message": "..." }` with `400` validation, `404` unknown code, `409` alias taken.

## Run locally

**Prerequisites:** Node.js 18+ and MongoDB (local) or a MongoDB Atlas string.

```bash
# Backend (terminal 1)
cd backend
cp .env.example .env   # set MONGO_URI
npm install
npm start              # http://localhost:5000

# Frontend (terminal 2)
cd frontend
cp .env.example .env   # VITE_API_URL=http://localhost:5000
npm install
npm run dev            # http://localhost:5173
```

In production the backend serves the built frontend from the same origin, so short links live at the root of your deployed domain: `https://your-service.onrender.com/my-alias`.

## Deployment (Render + MongoDB Atlas, free)

One-click Blueprint (single web service: API + frontend + redirects):

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Atharva2565-glitch/url-shortener)

Full step-by-step: **[DEPLOY.md](DEPLOY.md)**.

## Project structure

```
backend/
  models/Link.js        # code, originalUrl, title, clickCount
  models/Click.js       # per-click record (referrer, device, browser)
  routes/linkRoutes.js  # CRUD, stats, redirect+tracking handler
  utils/shortCode.js    # code generation, alias + URL validation
  utils/userAgent.js    # device/browser classification
  server.js             # API + static frontend + /:code redirects
frontend/
  src/App.jsx           # shorten form, links, QR + analytics panels
  src/App.css
render.yaml             # Render Blueprint (one free web service)
```

## Tech

React 18 + Vite · Node.js + Express · MongoDB + Mongoose · Canvas-free CSS charts · QR via api.qrserver.com images

## Author

**Atharva Suryawanshi** — BCA student & developer
Portfolio: https://atharva2565-glitch.github.io/code-with-atharva-portfolio/

## License

MIT — see [LICENSE](LICENSE).
