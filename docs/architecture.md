# Architecture

## Overview

Numera is a single-process Node.js application with no framework dependencies.
It acts as an orchestration layer between a browser client and a language model,
exposing accounting data through a structured tool-calling interface.

## Request Flow

```
Browser
  |
  | POST /v1/chat/stream   (SSE)
  |
  v
src/routes/chat.js
  |
  v
src/agent/stream.js         <- SSE emitter, word-by-word streaming
  |
  v
src/agent/loop.js           <- Agentic loop, max 10 iterations
  |
  +---> src/llm/index.js    <- HTTP client (OpenAI-compatible)
  |       |
  |       v
  |     LLM backend (Ollama / llama.cpp / OpenAI / Groq / ...)
  |
  +---> src/tools/index.js  <- Tool dispatcher
          |
          +---> src/tools/accounting.js   (synchronous, reads in-memory JSON)
          +---> src/tools/web.js          (async, HTTP to DuckDuckGo)
          +---> src/tools/currency.js     (synchronous, fixed rates)
```

## Module Map

```
server.js                   Entry point. Loads data, starts HTTP server.
src/
  config.js                 All configuration from environment variables.
  data.js                   Loads and exposes comptabilite.json + plan_comptable.json.
  router.js                 HTTP request router.
  static.js                 Static file server for public/ directory.
  llm/
    index.js                LLMClient class. OpenAI-compatible HTTP requests.
  agent/
    prompt.js               System prompt definition.
    loop.js                 Agentic loop: LLM chat -> tool dispatch -> repeat.
    stream.js               SSE handler wrapping agentLoop.
  tools/
    index.js                Tool registry and dispatcher.
    accounting.js           12 tools reading comptabilite.json.
    web.js                  search_web (DuckDuckGo), fetch_url.
    currency.js             convert_to_fcfa using fixed BCEAO rates.
    documents.js            parseDocument: CSV, XLSX, DOCX, PDF, image.
  routes/
    chat.js                 POST /v1/chat/stream, POST /v1/chat/completions.
    upload.js               POST /v1/upload.
    data.js                 GET /v1/data, /v1/tools, /v1/models, /v1/health.
public/
  index.html                Single-page client application.
data/
  comptabilite.json         Accounting dataset (balance sheet, P&L, journal).
  plan_comptable.json       Chart of accounts.
docker/
  Dockerfile                Multi-stage Docker image.
  docker-compose.yml        Compose file with Ollama profile.
docs/                       This documentation.
```

## Data Flow: Tool Calling

1. User sends a message.
2. `agentLoop` prepends the system prompt, calls `defaultClient.chat(messages, DEFINITIONS)`.
3. The LLM responds with one or more `tool_calls`.
4. `tools.execute(name, args)` dispatches to the correct module.
5. Tool results are appended as `role: "tool"` messages.
6. The loop repeats until the LLM returns a text response (no tool_calls).
7. The response is streamed word-by-word via SSE.

## SSE Event Protocol

All events on `POST /v1/chat/stream` use the format:
`data: <JSON>\n\n`

| type        | payload               | description                     |
|-------------|----------------------|---------------------------------|
| start       | —                    | Processing begun                |
| tool_call   | { name, label }      | Tool invocation started         |
| tool_done   | { name, label }      | Tool invocation complete        |
| text_delta  | { content }          | Text fragment (5 tokens/16ms)   |
| done        | { tool_count }       | Stream complete                 |
| error       | { message }          | Fatal error                     |

## LLM Provider Compatibility

The `LLMClient` uses `POST /v1/chat/completions` with the OpenAI request schema.
This is compatible with all supported providers:

| Provider      | Tool calling   | Notes                                      |
|---------------|----------------|--------------------------------------------|
| OpenAI        | Yes            | Full support                               |
| Groq          | Yes            | Full support, low latency                  |
| Ollama        | Model-dependent| Requires llama3.1, qwen2.5, mistral-nemo   |
| llama.cpp     | With --jinja   | Pass --jinja flag when starting the server |
| LM Studio     | Model-dependent| Enable tool calling in model settings      |
| Together      | Yes            | Full support                               |
| DeepSeek      | Yes            | Full support (tested)                      |

## Adding a New Tool

1. Define the tool schema in the appropriate `src/tools/*.js` file using the OpenAI function definition format.
2. Add the human-readable label to the `LABELS` object.
3. Add a `case` in the `execute` function.
4. If async (network I/O), ensure the function returns a Promise.
5. Register the tool module in `src/tools/index.js`.

The LLM will automatically discover and invoke the tool based on its `description` field.
