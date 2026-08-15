"use strict";

const crypto = require("crypto");
const config = require("../config");

const sessions = new Map();

function generateToken() {
  return crypto.randomBytes(32).toString("hex");
}

function hashPassword(pass) {
  return crypto.createHash("sha256").update(pass).digest("hex");
}

function authenticate(req, res) {
  if (!config.auth.enabled) return true;

  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    // Check cookie fallback
    const cookie = req.headers.cookie || "";
    const match = cookie.match(/numera_token=([^;]+)/);
    if (match && sessions.has(match[1])) return true;

    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Authentication required" }));
    return false;
  }

  const token = auth.slice(7);
  if (!sessions.has(token)) {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Invalid or expired token" }));
    return false;
  }

  return true;
}

function handleLogin(req, res) {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    let body;
    try { body = JSON.parse(Buffer.concat(chunks).toString()); }
    catch { res.writeHead(400); res.end(JSON.stringify({ error: "Invalid JSON" })); return; }

    const { username, password } = body;
    if (username === config.auth.defaultUser && password === config.auth.defaultPass) {
      const token = generateToken();
      sessions.set(token, { username, created: Date.now() });

      // Auto-expire
      setTimeout(() => sessions.delete(token), config.auth.tokenExpiry * 1000);

      res.writeHead(200, {
        "Content-Type": "application/json",
        "Set-Cookie": `numera_token=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${config.auth.tokenExpiry}`,
      });
      res.end(JSON.stringify({ token, expires_in: config.auth.tokenExpiry }));
    } else {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Invalid credentials" }));
    }
  });
}

function handleLogout(req, res) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith("Bearer ")) {
    sessions.delete(auth.slice(7));
  }
  const cookie = (req.headers.cookie || "").match(/numera_token=([^;]+)/);
  if (cookie) sessions.delete(cookie[1]);

  res.writeHead(200, {
    "Content-Type": "application/json",
    "Set-Cookie": "numera_token=; Path=/; HttpOnly; Max-Age=0",
  });
  res.end(JSON.stringify({ ok: true }));
}

module.exports = { authenticate, handleLogin, handleLogout };
