// Tiny user-agent classifier — enough for the analytics dashboard
// without pulling in a heavy UA-parsing dependency.
function parseUserAgent(ua) {
  const agent = ua || "";
  let device = "Desktop";
  if (/tablet|ipad/i.test(agent)) device = "Tablet";
  else if (/mobile|android|iphone|ipod/i.test(agent)) device = "Mobile";

  let browser = "Other";
  if (/edg\//i.test(agent)) browser = "Edge";
  else if (/opr\/|opera/i.test(agent)) browser = "Opera";
  else if (/firefox\//i.test(agent)) browser = "Firefox";
  else if (/chrome\//i.test(agent)) browser = "Chrome";
  else if (/safari\//i.test(agent)) browser = "Safari";

  return { device: device, browser: browser };
}

function clientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim().slice(0, 64);
  }
  return ((req.ip || "") + "").slice(0, 64);
}

module.exports = { parseUserAgent, clientIp };
