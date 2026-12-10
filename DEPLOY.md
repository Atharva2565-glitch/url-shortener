# Deploying URL Shortener live (free: MongoDB Atlas + Render)

One **Render web service** hosts everything: the API, the built React
frontend, **and the short-link redirects** (`/<code>` at the domain root).
You need two free accounts (about 5 minutes):

1. [MongoDB Atlas](https://www.mongodb.com/atlas) — links + click analytics storage
2. [Render](https://render.com) — the server (sign up with GitHub)

## Step 1 — MongoDB Atlas (database)

1. Create an account → **Create Project** → **Create Cluster** → free **M0** tier → **Create Cluster**.
2. **Database Access** → **Add New Database User** → username + password (save it).
3. **Network Access** → **Add IP Address** → **Allow Access from Anywhere** (`0.0.0.0/0`) — Render IPs change, so the free tier needs this.
4. **Database** → **Connect** → **Drivers** → copy the string:
   `mongodb+srv://<username>:<password>@<cluster>.mongodb.net/<dbname>?retryWrites=true&w=majority`
   (replace username/password/dbname, e.g. `url_shortener`).

## Step 2 — Render (server)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Atharva2565-glitch/url-shortener)

1. Open the button above (or Render → **New +** → **Blueprint** → select this repo) and click **Apply**.
2. Paste your Atlas string as **`MONGO_URI`** when prompted.
3. Wait for the build (≈2–4 min): frontend builds, then backend installs (`--omit=dev`).
4. Your live base URL looks like `https://atharva-url-shortener.onrender.com`:
   - `/` → dashboard
   - `/health` → `{"status":"ok","db":"connected",...}`
   - `/your-alias` → redirects to the long URL **and records the click**

Create a test link in the dashboard, open its short URL a few times
(try your phone + desktop), then open its **Analytics** panel to watch
the day bars, device breakdown and recent-clicks feed populate.

## Notes & troubleshooting

- **Free tier sleeps** after ~15 min idle; first visit takes ~50s to wake. Short links wake it the same way.
- **“db: disconnected” on `/health`** → re-check `MONGO_URI` in Render → Environment (password URL-encoding and the Network Access rule are the usual culprits).
- **Custom alias says “already taken”** → codes are global per deployment; pick a less common alias.
- **Changing env vars:** Render → service → Environment → edit → **Manual Deploy → Deploy latest commit** (or push).
- **Local dev unchanged:** backend `:5000` + Vite `:5173`; short links in dev live on the backend origin (`http://localhost:5000/<code>`).
