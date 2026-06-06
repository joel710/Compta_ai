"use strict";

const { agentLoop } = require("./loop");
const config        = require("../config");

function emit(res, obj) {
  try { res.write(`data: ${JSON.stringify(obj)}\n\n`); } catch {}
}

function streamText(text, res) {
  return new Promise((resolve) => {
    const tokens = text.split(/(\s+)/);
    let i = 0;
    const CHUNK = 5;
    const send = () => {
      if (i >= tokens.length) { resolve(); return; }
      emit(res, { type: "text_delta", content: tokens.slice(i, i + CHUNK).join("") });
      i += CHUNK;
      setTimeout(send, 16);
    };
    send();
  });
}

/**
 * handleStream — SSE endpoint handler for POST /v1/chat/stream
 *
 * Emits the following event types:
 *   start        — processing has begun
 *   tool_call    — { name, label }  a tool is being invoked
 *   tool_done    — { name, label }  tool execution complete
 *   text_delta   — { content }      text fragment
 *   done         — { tool_count }   stream complete
 *   error        — { message }      fatal error
 */
function handleStream(req, res) {
  res.writeHead(200, {
    "Content-Type"            : "text/event-stream",
    "Cache-Control"           : "no-cache, no-transform",
    "Connection"              : "keep-alive",
    "X-Accel-Buffering"       : "no",
    "Access-Control-Allow-Origin": "*",
  });

  let rawBody = "";
  req.on("data", (c) => { rawBody += c; });
  req.on("end", async () => {
    let messages;
    try { messages = JSON.parse(rawBody).messages || []; }
    catch {
      emit(res, { type: "error", message: "Invalid JSON body" });
      res.end();
      return;
    }

    emit(res, { type: "start" });

    let toolCount = 0;

    try {
      const text = await agentLoop(
        messages,
        (name, label) => { emit(res, { type: "tool_call", name, label }); toolCount++; },
        (name, label) => { emit(res, { type: "tool_done",  name, label }); },
      );

      await streamText(text, res);
      emit(res, { type: "done", tool_count: toolCount });
    } catch (err) {
      const { llm } = config;
      const msg = err.message || "Unknown error";
      console.error(`  [stream] Error: ${msg}`);

      const errText = [
        "## Configuration Error",
        "",
        msg,
        "",
        "**Current LLM configuration:**",
        `- Provider : \`${llm.provider}\``,
        `- URL      : \`${llm.baseUrl}\``,
        `- Model    : \`${llm.model}\``,
        "",
        "Refer to `.env.example` for setup instructions.",
      ].join("\n");

      await streamText(errText, res);
      emit(res, { type: "done", tool_count: 0 });
    }

    res.end();
  });
}

module.exports = { handleStream };
