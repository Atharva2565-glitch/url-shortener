const crypto = require("crypto");

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

// Ambiguity-free random short code (no 0/O, 1/l/I).
function generateCode(length = 6) {
  const bytes = crypto.randomBytes(length);
  let code = "";
  for (let i = 0; i < length; i++) {
    code += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return code;
}

// Aliases visitors can type themselves: letters, digits, - and _
const ALIAS_RE = /^[A-Za-z0-9_-]{3,32}$/;

// Paths owned by the API/static server — never valid short codes.
const RESERVED = new Set([
  "api",
  "health",
  "assets",
  "favicon.ico",
  "index.html",
  "manifest.json",
  "robots.txt",
]);

function isReserved(code) {
  return RESERVED.has(String(code || "").toLowerCase());
}

// Normalise user input into a safe absolute http(s) URL, or return null.
function normalizeUrl(input) {
  if (typeof input !== "string") return null;
  let raw = input.trim();
  if (!raw) return null;
  if (!/^https?:\/\//i.test(raw)) raw = "https://" + raw;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch (e) {
    return null;
  }
}

module.exports = { generateCode, ALIAS_RE, RESERVED, isReserved, normalizeUrl };
