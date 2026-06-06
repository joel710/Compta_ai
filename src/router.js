"use strict";

const { serveStatic } = require("./static");
const chatRoutes      = require("./routes/chat");
const uploadRoute     = require("./routes/upload");
const dataRoutes      = require("./routes/data");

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

  // API routes
  if (req.method === "POST" && p === "/v1/chat/stream")       { chatRoutes.stream(req, res);          return; }
  if (req.method === "POST" && p === "/v1/chat/completions")  { chatRoutes.completions(req, res);      return; }
  if (req.method === "POST" && p === "/v1/upload")            { uploadRoute(req, res);                 return; }
  if (req.method === "GET"  && p === "/v1/data")              { dataRoutes.accountingData(req, res);   return; }
  if (req.method === "GET"  && p === "/v1/plan-comptable")    { dataRoutes.planComptable(req, res);    return; }
  if (req.method === "GET"  && p === "/v1/tools")             { dataRoutes.toolsList(req, res);        return; }
  if (req.method === "GET"  && p === "/v1/models")            { dataRoutes.modelsList(req, res);       return; }
  if (req.method === "GET"  && p === "/v1/health")            { dataRoutes.health(req, res);           return; }

  // Static files from public/
  serveStatic(req, res);
}

module.exports = router;
