"use strict";

const fs     = require("fs");
const path   = require("path");
const config = require("./config");

const MIME = {
  ".html" : "text/html; charset=utf-8",
  ".css"  : "text/css; charset=utf-8",
  ".js"   : "application/javascript; charset=utf-8",
  ".json" : "application/json; charset=utf-8",
  ".png"  : "image/png",
  ".jpg"  : "image/jpeg",
  ".jpeg" : "image/jpeg",
  ".svg"  : "image/svg+xml",
  ".ico"  : "image/x-icon",
  ".woff2": "font/woff2",
  ".woff" : "font/woff",
  ".ttf"  : "font/ttf",
  ".map"  : "application/json",
  ".webp" : "image/webp",
};

function serveStatic(req, res) {
  const reqPath  = req.url.split("?")[0];
  const resolved = path.join(
    config.server.publicDir,
    reqPath === "/" ? "index.html" : reqPath,
  );

  // Prevent path traversal outside publicDir
  if (!resolved.startsWith(config.server.publicDir + path.sep) && resolved !== config.server.publicDir) {
    res.writeHead(403, { "Content-Type": "text/plain" });
    res.end("403 Forbidden");
    return;
  }

  fs.readFile(resolved, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("404 Not Found");
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    res.end(data);
  });
}

module.exports = { serveStatic };
