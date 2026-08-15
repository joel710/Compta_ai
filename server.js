"use strict";

const http = require("http");
const config = require("./src/config");
const router = require("./src/router");
const { loadData } = require("./src/data");

// ── Bootstrap ────────────────────────────────────────────────────────────────

loadData(config.server.dataDir);

const server = http.createServer(router);

server.listen(config.server.port, () => {
  const { llm, server: srv, mode, auth } = config;
  const isLocal =
    llm.baseUrl.includes("localhost") || llm.baseUrl.includes("127.0.0.1");
  const keyStatus = llm.apiKey
    ? "set"
    : isLocal
      ? "not required (local)"
      : "MISSING";

  const line = "  " + "─".repeat(55);

  console.log("");
  console.log("  Numera  v3.0.0  —  IA Comptable Afrique");
  console.log(line);
  console.log(`  Mode      ${mode === "saas" ? "SaaS (multi-tenant)" : "Local"}`);
  console.log(`  Auth      ${auth.enabled ? "enabled" : "disabled"}`);
  console.log(`  Server    http://localhost:${srv.port}`);
  console.log(`  Provider  ${llm.provider}  @  ${llm.baseUrl}`);
  console.log(`  Model     ${llm.model}`);
  console.log(`  API key   ${keyStatus}`);
  console.log(line);
  console.log(`  UI        http://localhost:${srv.port}`);
  console.log(`  Stream    POST http://localhost:${srv.port}/v1/chat/stream`);
  console.log(`  Health    GET  http://localhost:${srv.port}/v1/health`);
  console.log(`  Tools     GET  http://localhost:${srv.port}/v1/tools`);
  console.log("");

  if (!llm.apiKey && !isLocal) {
    console.log(
      "  [warn] LLM_API_KEY is not set. Required for remote providers.",
    );
    console.log("         export LLM_API_KEY=<your-key>");
    console.log("");
  }
});
