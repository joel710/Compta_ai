"use strict";

const { handleStream } = require("../agent/stream");
const { agentLoop }    = require("../agent/loop");
const config           = require("../config");

function stream(req, res) {
  handleStream(req, res);
}

function completions(req, res) {
  let rawBody = "";
  req.on("data", (c) => { rawBody += c; });
  req.on("end", async () => {
    let messages;
    try { messages = JSON.parse(rawBody).messages || []; }
    catch {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Invalid JSON body" }));
      return;
    }

    let content;
    try {
      content = await agentLoop(messages);
    } catch (err) {
      content = [
        "## Configuration Error",
        "",
        err.message,
        "",
        `**Provider:** \`${config.llm.provider}\``,
        `**URL:** \`${config.llm.baseUrl}\``,
        `**Model:** \`${config.llm.model}\``,
        "",
        "See `.env.example` for setup instructions.",
      ].join("\n");
    }

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      id     : `chatcmpl-${Date.now()}`,
      object : "chat.completion",
      created: Math.floor(Date.now() / 1000),
      model  : config.llm.model,
      choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
      usage  : { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    }));
  });
}

module.exports = { stream, completions };
