const express = require("express");
const Link = require("../models/Link");
const Click = require("../models/Click");
const { generateCode, ALIAS_RE, isReserved, normalizeUrl } = require("../utils/shortCode");
const { parseUserAgent, clientIp } = require("../utils/userAgent");

const router = express.Router();

// GET /api/stats — dashboard totals
async function statsHandler(req, res) {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const [totalLinks, totalClicksAgg, clicksToday, topLink] = await Promise.all([
      Link.countDocuments(),
      Link.aggregate([{ $group: { _id: null, total: { $sum: "$clickCount" } } }]),
      Click.countDocuments({ createdAt: { $gte: startOfToday } }),
      Link.findOne().sort({ clickCount: -1 }).select("code title clickCount originalUrl"),
    ]);
    res.json({
      totalLinks: totalLinks,
      totalClicks: totalClicksAgg.length ? totalClicksAgg[0].total : 0,
      clicksToday: clicksToday,
      topLink: topLink,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
}
router.get("/stats", statsHandler);

// GET /api/links — list all links (newest first)
router.get("/", async (req, res) => {
  try {
    const links = await Link.find().sort({ createdAt: -1 });
    res.json(links);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/links — create a short link { originalUrl, alias?, title? }
router.post("/", async (req, res) => {
  try {
    const { originalUrl, alias, title } = req.body || {};
    const url = normalizeUrl(originalUrl);
    if (!url) {
      return res.status(400).json({ message: "Enter a valid URL (e.g. https://example.com/page)" });
    }

    let code;
    if (alias !== undefined && String(alias).trim() !== "") {
      code = String(alias).trim().toLowerCase();
      if (!ALIAS_RE.test(code)) {
        return res.status(400).json({ message: "Alias must be 3-32 characters: letters, digits, - or _" });
      }
      if (isReserved(code)) {
        return res.status(400).json({ message: "That alias is reserved — try another one" });
      }
      const taken = await Link.findOne({ code: code });
      if (taken) {
        return res.status(409).json({ message: "Alias already taken — try another one" });
      }
    } else {
      // Auto-generate, retrying on (very unlikely) collisions.
      for (let attempt = 0; attempt < 8 && !code; attempt++) {
        const candidate = generateCode(6).toLowerCase();
        if (isReserved(candidate)) continue;
        const exists = await Link.findOne({ code: candidate });
        if (!exists) code = candidate;
      }
      if (!code) return res.status(500).json({ message: "Could not generate a short code — try again" });
    }

    const link = await Link.create({
      code: code,
      originalUrl: url,
      title: typeof title === "string" ? title.trim().slice(0, 120) : "",
    });
    res.status(201).json(link);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Alias already taken — try another one" });
    }
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/links/:code/stats — analytics for one link
router.get("/:code/stats", async (req, res) => {
  try {
    const link = await Link.findOne({ code: String(req.params.code).toLowerCase() });
    if (!link) return res.status(404).json({ message: "Link not found" });

    const start14 = new Date();
    start14.setHours(0, 0, 0, 0);
    start14.setDate(start14.getDate() - 13);

    const clicks = await Click.find({ link: link._id, createdAt: { $gte: start14 } })
      .sort({ createdAt: -1 })
      .select("referrer device browser createdAt");

    // clicks per day (last 14 days, zero-filled) — bucketed by LOCAL
    // date so "today" lines up with the server's calendar day.
    const dayKey = (d) =>
      d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const byDay = {};
    for (let i = 13; i >= 0; i--) {
      const d = new Date(start14);
      d.setDate(start14.getDate() + (13 - i));
      byDay[dayKey(d)] = 0;
    }
    clicks.forEach((c) => {
      const day = dayKey(c.createdAt);
      if (day in byDay) byDay[day]++;
    });
    const clicksByDay = Object.keys(byDay).sort().map((day) => ({ date: day, clicks: byDay[day] }));

    // device + browser breakdown over the same window
    const devices = {};
    const browsers = {};
    const referrers = {};
    clicks.forEach((c) => {
      devices[c.device || "Desktop"] = (devices[c.device || "Desktop"] || 0) + 1;
      browsers[c.browser || "Other"] = (browsers[c.browser || "Other"] || 0) + 1;
      const ref = c.referrer || "";
      referrers[ref] = (referrers[ref] || 0) + 1;
    });
    const topReferrers = Object.keys(referrers)
      .map((ref) => ({ referrer: ref, clicks: referrers[ref] }))
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, 5);

    res.json({
      link: link,
      clicksByDay: clicksByDay,
      devices: devices,
      browsers: browsers,
      topReferrers: topReferrers,
      recentClicks: clicks.slice(0, 10).map((c) => ({
        referrer: c.referrer || "",
        device: c.device,
        browser: c.browser,
        createdAt: c.createdAt,
      })),
    });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE /api/links/:code — delete link + its clicks
router.delete("/:code", async (req, res) => {
  try {
    const link = await Link.findOneAndDelete({ code: String(req.params.code).toLowerCase() });
    if (!link) return res.status(404).json({ message: "Link not found" });
    await Click.deleteMany({ link: link._id });
    res.json({ message: "Link deleted", code: link.code });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// Record a click + redirect — mounted at /:code in server.js
async function redirectHandler(req, res, next) {
  try {
    const code = String(req.params.code || "").toLowerCase();
    const link = await Link.findOne({ code: code });
    if (!link) return next();
    const ua = parseUserAgent(req.get("User-Agent") || "");
    await Click.create({
      link: link._id,
      referrer: (req.get("Referer") || "").slice(0, 300),
      device: ua.device,
      browser: ua.browser,
      ip: clientIp(req),
    });
    link.clickCount += 1;
    await link.save();
    // 302 (not 301) so every visit is counted and can be re-targeted.
    return res.redirect(302, link.originalUrl);
  } catch (error) {
    return next(error);
  }
}

module.exports = router;
module.exports.redirectHandler = redirectHandler;
module.exports.statsHandler = statsHandler;
