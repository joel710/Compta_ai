"use strict";

const { serveStatic } = require("./static");
const chatRoutes      = require("./routes/chat");
const uploadRoute     = require("./routes/upload");
const dataRoutes      = require("./routes/data");
const { authenticate, handleLogin, handleLogout } = require("./middleware/auth");
const config          = require("./config");

function router(req, res) {
  res.setHeader("Access-Control-Allow-Origin",  "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const p = req.url.split("?")[0];

  // Public routes (no auth required)
  if (req.method === "POST" && p === "/v1/auth/login")    { handleLogin(req, res);  return; }
  if (req.method === "POST" && p === "/v1/auth/logout")   { handleLogout(req, res); return; }
  if (req.method === "GET"  && p === "/v1/health")        { dataRoutes.health(req, res); return; }
  if (req.method === "GET"  && p === "/v1/config")        { sendConfig(req, res); return; }

  // Auth check for API routes (skip for static files)
  if (p.startsWith("/v1/") && !authenticate(req, res)) return;

  // API routes
  if (req.method === "POST" && p === "/v1/chat/stream")       { chatRoutes.stream(req, res);          return; }
  if (req.method === "POST" && p === "/v1/chat/completions")  { chatRoutes.completions(req, res);      return; }
  if (req.method === "POST" && p === "/v1/upload")            { uploadRoute(req, res);                 return; }
  if (req.method === "POST" && p === "/v1/companies/switch")  { handleCompanySwitch(req, res);         return; }
  if (req.method === "GET"  && p === "/v1/data")              { dataRoutes.accountingData(req, res);   return; }
  if (req.method === "GET"  && p === "/v1/plan-comptable")    { dataRoutes.planComptable(req, res);    return; }
  if (req.method === "GET"  && p === "/v1/tools")             { dataRoutes.toolsList(req, res);        return; }
  if (req.method === "GET"  && p === "/v1/models")            { dataRoutes.modelsList(req, res);       return; }
  if (req.method === "GET"  && p === "/v1/companies")         { dataRoutes.companies(req, res);        return; }

  // Static files from public/
  serveStatic(req, res);
}

function sendConfig(req, res) {
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({
    mode: config.mode,
    auth_required: config.auth.enabled,
    version: "3.0.0",
  }));
}

function handleCompanySwitch(req, res) {
  const { switchCompany } = require("./data");
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    let body;
    try { body = JSON.parse(Buffer.concat(chunks).toString()); }
    catch { res.writeHead(400); res.end(JSON.stringify({ error: "Invalid JSON" })); return; }

    const ok = switchCompany(body.company_id, config.server.dataDir);
    if (ok) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, company_id: body.company_id }));
    } else {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Company not found" }));
    }
  });
}

module.exports = router;
