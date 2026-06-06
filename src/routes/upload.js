"use strict";

const { parseDocument } = require("../tools/documents");

function uploadRoute(req, res) {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", async () => {
    let payload;
    try { payload = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
    catch {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Invalid JSON body" }));
      return;
    }

    const { filename, mimeType, content } = payload;
    if (!filename || !content) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Required fields: filename, content (base64)" }));
      return;
    }

    let buffer;
    try { buffer = Buffer.from(content, "base64"); }
    catch {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Invalid base64 content" }));
      return;
    }

    let result;
    try { result = await parseDocument(filename, mimeType || "", buffer); }
    catch (e) { result = { error: e.message }; }

    console.log(`  [upload] ${filename}  ${Math.round(buffer.length / 1024)} KB  -> ${result.type || "error"}`);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(result));
  });
}

module.exports = uploadRoute;
