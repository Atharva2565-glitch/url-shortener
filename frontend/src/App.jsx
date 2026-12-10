import { useEffect, useMemo, useState } from "react";
import "./App.css";

// Dev: Vite runs on :5173, API on :5000. Production build: the backend
// serves this frontend from the same origin, so API calls are relative.
// VITE_API_URL still overrides everything when set.
const API_URL = (
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000" : "")
).replace(/\/$/, "");
const BASE_URL = API_URL || window.location.origin;

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function formatTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function referrerLabel(ref) {
  if (!ref) return "Direct / none";
  try {
    return new URL(ref).hostname.replace(/^www\./, "");
  } catch (e) {
    return ref;
  }
}

function qrUrl(shortUrl) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=10&data=${encodeURIComponent(shortUrl)}`;
}

function App() {
  const [links, setLinks] = useState([]);
  const [stats, setStats] = useState({ totalLinks: 0, totalClicks: 0, clicksToday: 0, topLink: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);

  const [form, setForm] = useState({ originalUrl: "", alias: "", title: "" });
  const [formError, setFormError] = useState("");
  const [creating, setCreating] = useState(false);
  const [lastCreated, setLastCreated] = useState(null);

  const [query, setQuery] = useState("");
  const [qrCode, setQrCode] = useState(null);
  const [analyticsCode, setAnalyticsCode] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3400);
    return () => clearTimeout(t);
  }, [toast]);

  async function loadAll() {
    setLoading(true);
    setError("");
    try {
      const [linksRes, statsRes] = await Promise.all([
        fetch(`${API_URL}/api/links`),
        fetch(`${API_URL}/api/stats`).catch(() => null),
      ]);
      if (!linksRes.ok) throw new Error(`Server responded ${linksRes.status}`);
      const data = await linksRes.json();
      setLinks(Array.isArray(data) ? data : []);
      if (statsRes && statsRes.ok) {
        setStats(await statsRes.json());
      }
    } catch (err) {
      setError(`Could not load links. Is the backend running at ${API_URL || window.location.origin}?`);
    } finally {
      setLoading(false);
    }
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return links;
    return links.filter((l) =>
      [l.code, l.originalUrl, l.title].some((v) => (v || "").toLowerCase().includes(q))
    );
  }, [links, query]);

  function shortUrl(link) {
    return `${BASE_URL}/${link.code}`;
  }

  async function copyText(text, message) {
    try {
      await navigator.clipboard.writeText(text);
      setToast(message || "Copied to clipboard.");
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch (err) {}
      ta.remove();
      setToast(message || "Copied to clipboard.");
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    setFormError("");
    if (!form.originalUrl.trim()) {
      setFormError("Paste the long URL you want to shorten.");
      return;
    }
    setCreating(true);
    try {
      const response = await fetch(`${API_URL}/api/links`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalUrl: form.originalUrl.trim(),
          alias: form.alias.trim() || undefined,
          title: form.title.trim() || undefined,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || `Server responded ${response.status}`);
      setLastCreated(data);
      setForm({ originalUrl: "", alias: "", title: "" });
      setToast("Short link created.");
      await loadAll();
    } catch (err) {
      setFormError(err.message || "Could not create the link. Please try again.");
    } finally {
      setCreating(false);
    }
  }

  async function toggleAnalytics(link) {
    if (analyticsCode === link.code) {
      setAnalyticsCode(null);
      setAnalytics(null);
      return;
    }
    setAnalyticsCode(link.code);
    setAnalytics(null);
    setAnalyticsLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/links/${link.code}/stats`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || `Server responded ${response.status}`);
      setAnalytics(data);
    } catch (err) {
      setError(err.message || "Could not load analytics.");
      setAnalyticsCode(null);
    } finally {
      setAnalyticsLoading(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/links/${deleteTarget.code}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || `Server responded ${response.status}`);
      setToast(`Deleted /${deleteTarget.code} and its click history.`);
      setDeleteTarget(null);
      if (analyticsCode === deleteTarget.code) {
        setAnalyticsCode(null);
        setAnalytics(null);
      }
      if (qrCode === deleteTarget.code) setQrCode(null);
      if (lastCreated && lastCreated.code === deleteTarget.code) setLastCreated(null);
      await loadAll();
    } catch (err) {
      setError(err.message || "Could not delete the link. Please try again.");
      setDeleteTarget(null);
    }
  }

  const topBarMax = analytics ? Math.max(1, ...analytics.clicksByDay.map((d) => d.clicks)) : 1;
  const deviceMax = analytics ? Math.max(1, ...Object.values(analytics.devices || {})) : 1;

  return (
    <div className="page">
      <header className="hero">
        <div>
          <p className="eyebrow mono">Atharva's Link Analytics</p>
          <h1>URL Shortener</h1>
          <p className="subtitle">Turn long links into short ones — with custom aliases, QR codes, and click analytics by day, device and referrer.</p>
        </div>
        <div className="hero-badge mono">
          <span>302 REDIRECTS</span>
          <span>CLICK TRACKING</span>
          <span>QR CODES</span>
        </div>
      </header>

      <section className="stats" aria-label="Summary">
        <div className="stat-card"><span>Total links</span><b>{stats.totalLinks}</b></div>
        <div className="stat-card"><span>Total clicks</span><b>{stats.totalClicks}</b></div>
        <div className="stat-card"><span>Clicks today</span><b>{stats.clicksToday}</b></div>
        <div className="stat-card">
          <span>Top link</span>
          <b className="top-link">
            {stats.topLink ? `/${stats.topLink.code}` : "—"}
          </b>
          <small>{stats.topLink ? `${stats.topLink.clickCount} clicks` : "no clicks yet"}</small>
        </div>
      </section>

      {error && (
        <div className="banner error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={loadAll}>Retry</button>
        </div>
      )}

      <section className="panel create-panel" aria-label="Create a short link">
        <h2>Shorten a URL</h2>
        <form onSubmit={handleCreate}>
          <div className="create-row">
            <input
              className="url-input"
              type="text"
              inputMode="url"
              placeholder="Paste your long URL — e.g. https://example.com/some/very/long/page"
              value={form.originalUrl}
              onChange={(e) => setForm({ ...form, originalUrl: e.target.value })}
              aria-label="Long URL"
            />
            <button className="btn primary" type="submit" disabled={creating}>
              {creating ? "Shortening…" : "Shorten"}
            </button>
          </div>
          <div className="create-row secondary">
            <label>
              Custom alias <span className="optional">(optional)</span>
              <span className="alias-wrap">
                <span className="alias-prefix">{BASE_URL.replace(/^https?:\/\//, "")}/</span>
                <input
                  type="text"
                  placeholder="my-link"
                  value={form.alias}
                  onChange={(e) => setForm({ ...form, alias: e.target.value })}
                  aria-label="Custom alias"
                />
              </span>
            </label>
            <label>
              Title <span className="optional">(optional)</span>
              <input
                type="text"
                placeholder="What is this link for?"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                aria-label="Link title"
              />
            </label>
          </div>
          {formError && <p className="form-error" role="alert">{formError}</p>}
        </form>

        {lastCreated && (
          <div className="created-box" role="status">
            <div>
              <span className="created-label mono">YOUR SHORT LINK</span>
              <a href={shortUrl(lastCreated)} target="_blank" rel="noreferrer">{shortUrl(lastCreated)}</a>
              <small>{lastCreated.originalUrl}</small>
            </div>
            <button className="btn ghost" type="button" onClick={() => copyText(shortUrl(lastCreated), "Short link copied.")}>
              Copy
            </button>
          </div>
        )}
      </section>

      <section className="panel" aria-label="Your links">
        <div className="links-head">
          <h2>Your links</h2>
          <input
            className="search"
            type="search"
            placeholder="Search code, URL or title…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search links"
          />
        </div>

        {loading ? (
          <p className="empty">Loading links…</p>
        ) : links.length === 0 ? (
          <div className="empty">
            <h3>No links yet</h3>
            <p>Shorten your first URL above — it takes two seconds.</p>
          </div>
        ) : visible.length === 0 ? (
          <div className="empty">
            <h3>No matches</h3>
            <p>Try a different search.</p>
          </div>
        ) : (
          <ul className="link-list">
            {visible.map((link) => (
              <li key={link._id} className="link-item">
                <div className="link-row">
                  <div className="link-main">
                    <div className="link-title-row">
                      <a className="short-link mono" href={shortUrl(link)} target="_blank" rel="noreferrer">
                        /{link.code}
                      </a>
                      {link.title && <span className="link-title">{link.title}</span>}
                    </div>
                    <div className="link-original" title={link.originalUrl}>{link.originalUrl}</div>
                    <div className="link-meta">
                      <span>Created {formatDate(link.createdAt)}</span>
                      <span className="clicks-badge">{link.clickCount} clicks</span>
                    </div>
                  </div>
                  <div className="link-actions">
                    <button className="btn small ghost" type="button" onClick={() => copyText(shortUrl(link), "Short link copied.")}>Copy</button>
                    <button
                      className="btn small ghost"
                      type="button"
                      aria-expanded={qrCode === link.code}
                      onClick={() => setQrCode(qrCode === link.code ? null : link.code)}
                    >
                      QR
                    </button>
                    <button
                      className="btn small primary"
                      type="button"
                      aria-expanded={analyticsCode === link.code}
                      onClick={() => toggleAnalytics(link)}
                    >
                      {analyticsCode === link.code ? "Hide stats" : "Analytics"}
                    </button>
                    <button className="btn small danger" type="button" onClick={() => setDeleteTarget(link)}>Delete</button>
                  </div>
                </div>

                {qrCode === link.code && (
                  <div className="qr-panel">
                    <img src={qrUrl(shortUrl(link))} alt={`QR code for ${shortUrl(link)}`} width="220" height="220" loading="lazy" />
                    <p className="mono">{shortUrl(link)}</p>
                    <button className="btn small ghost" type="button" onClick={() => copyText(shortUrl(link), "Short link copied.")}>Copy link</button>
                  </div>
                )}

                {analyticsCode === link.code && (
                  <div className="analytics-panel">
                    {analyticsLoading ? (
                      <p className="empty">Loading analytics…</p>
                    ) : analytics ? (
                      <>
                        <div className="analytics-grid">
                          <div>
                            <h4>Clicks — last 14 days</h4>
                            <div className="day-bars" role="img" aria-label={`Clicks per day for the last 14 days, ${analytics.link.clickCount} total`}>
                              {analytics.clicksByDay.map((d) => (
                                <div className="day-col" key={d.date}>
                                  <span className="day-val">{d.clicks || ""}</span>
                                  <div
                                    className={"day-bar" + (d.clicks ? "" : " zero")}
                                    style={{ height: d.clicks ? `${Math.max(8, (d.clicks / topBarMax) * 100)}%` : "3px" }}
                                    title={`${d.date}: ${d.clicks} clicks`}
                                  />
                                  <span className="day-label">{d.date.slice(8)}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div>
                            <h4>Devices</h4>
                            {Object.keys(analytics.devices || {}).length === 0 ? (
                              <p className="muted-note">No clicks in the last 14 days.</p>
                            ) : (
                              Object.entries(analytics.devices).sort((a, b) => b[1] - a[1]).map(([name, count]) => (
                                <div className="device-row" key={name}>
                                  <span className="device-name">{name}</span>
                                  <span className="device-bar"><i style={{ width: `${(count / deviceMax) * 100}%` }} /></span>
                                  <span className="device-count">{count}</span>
                                </div>
                              ))
                            )}
                            <h4>Top referrers</h4>
                            {(analytics.topReferrers || []).length === 0 ? (
                              <p className="muted-note">No referrer data yet.</p>
                            ) : (
                              <ul className="ref-list">
                                {analytics.topReferrers.map((r) => (
                                  <li key={r.referrer || "direct"}>
                                    <span>{referrerLabel(r.referrer)}</span>
                                    <b>{r.clicks}</b>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                        <h4>Recent clicks</h4>
                        {(analytics.recentClicks || []).length === 0 ? (
                          <p className="muted-note">No clicks yet — share the link and watch this fill up.</p>
                        ) : (
                          <ul className="recent-list">
                            {analytics.recentClicks.map((c, i) => (
                              <li key={i}>
                                <span>{formatTime(c.createdAt)}</span>
                                <span>{c.device} · {c.browser}</span>
                                <span>{referrerLabel(c.referrer)}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </>
                    ) : null}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {deleteTarget && (
        <div className="overlay" onClick={() => setDeleteTarget(null)}>
          <div className="modal small" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-modal="true" aria-label="Confirm delete">
            <h2>Delete this link?</h2>
            <p>
              <span className="mono">/{deleteTarget.code}</span> and its {deleteTarget.clickCount} recorded click(s)
              will be permanently removed. The short link will stop working.
            </p>
            <div className="modal-actions">
              <button className="btn ghost" type="button" onClick={() => setDeleteTarget(null)}>Keep</button>
              <button className="btn danger-solid" type="button" onClick={handleDelete}>Delete link</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast" role="status">{toast}</div>}

      <footer className="foot">
        URL Shortener by Atharva Suryawanshi · API status:{" "}
        <a href={`${API_URL}/health`} target="_blank" rel="noreferrer">/health</a>
      </footer>
    </div>
  );
}

export default App;
