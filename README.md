# Numera

A self-hosted accounting intelligence system that connects a tool-calling language model to structured financial data, live web search, and user-uploaded documents. Responds in French with all amounts converted to FCFA, making it directly applicable to businesses operating under UEMOA, CEMAC, and SYSCOHADA jurisdictions.

---

## Table of Contents

- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [Configuration](#configuration)
- [Providers](#providers)
- [Usage](#usage)
- [API Reference](#api-reference)
- [Tool Reference](#tool-reference)
- [Document Support](#document-support)
- [Docker](#docker)
- [Contributing](#contributing)
- [License](#license)

---

## Architecture

Numera is a single-process Node.js HTTP server. It serves a static browser client and acts as an orchestration layer between the user and a separately-running language model. The language model is never embedded in the process: any OpenAI-compatible endpoint works.

```
Browser (public/index.html)
  |
  |  POST /v1/chat/stream          Server-Sent Events
  |
src/router.js
  |
  +-- src/agent/stream.js          SSE emitter, word-by-word text delivery
        |
        +-- src/agent/loop.js      Agentic loop, max 10 LLM iterations
              |
              +-- src/llm/index.js     LLMClient, OpenAI-compatible HTTP
              |       |
              |       v
              |   LLM backend (Ollama / llama.cpp / LM Studio / OpenAI / Groq / ...)
              |
              +-- src/tools/index.js   Tool dispatcher
                    |
                    +-- src/tools/accounting.js   Synchronous, reads in-memory JSON
                    +-- src/tools/web.js           Async, DuckDuckGo + HTTP fetch
                    +-- src/tools/currency.js      Synchronous, fixed BCEAO rates
```

### Request lifecycle

1. The browser sends `POST /v1/chat/stream` with a JSON message array.
2. `agentLoop` prepends the system prompt and calls `LLMClient.chat(messages, DEFINITIONS)`.
3. The LLM responds with one or more `tool_calls`. The server executes each and appends results as `role: "tool"` messages.
4. The loop repeats until the LLM returns a response with no `tool_calls`.
5. The final text is streamed word-by-word to the browser via SSE.

---

## Project Structure

```
numera/
  server.js                   Entry point. Loads data, starts HTTP server.
  src/
    config.js                 All configuration from environment variables.
                              Provider presets, exchange rates.
    data.js                   Loads comptabilite.json + plan_comptable.json.
    router.js                 HTTP request router. Maps paths to handlers.
    static.js                 Static file server for public/ directory.
    llm/
      index.js                LLMClient class. POST /v1/chat/completions.
                              Normalises Ollama native-format responses.
    agent/
      prompt.js               System prompt. Controls model behaviour,
                              output format (FCFA, Markdown, chart/insight/
                              artifact blocks).
      loop.js                 Agentic loop. Manages tool call cycles.
      stream.js               SSE handler. Wraps agentLoop, streams text.
    tools/
      index.js                Registry. Aggregates definitions and labels.
                              Dispatches execute() calls.
      accounting.js           12 tools reading comptabilite.json (bilan,
                              compte de résultat, trésorerie, ratios, etc.)
      web.js                  search_web (DuckDuckGo), fetch_url (HTTP).
      currency.js             convert_to_fcfa (BCEAO fixed rates).
      documents.js            parseDocument: CSV, XLSX, DOCX, PDF, image.
    routes/
      chat.js                 POST /v1/chat/stream
                              POST /v1/chat/completions
      upload.js               POST /v1/upload
      data.js                 GET /v1/data, /v1/plan-comptable, /v1/tools,
                              /v1/models, /v1/health
  public/
    index.html                Single-page client.
  data/
    comptabilite.json         Accounting dataset.
    plan_comptable.json       Chart of accounts (SYSCOHADA).
  docker/
    Dockerfile                Multi-stage Alpine image.
    docker-compose.yml        Compose with Ollama profile.
  docs/
    architecture.md           Component diagram, SSE protocol, provider table.
    providers.md              Per-provider setup instructions.
    deployment.md             Docker, health check, data persistence.
  .env.example                Environment variable reference with examples.
  package.json
```

---

## Features

**Conversational accounting analysis**
Ask any question in French. The model selects which tools to call based on the query — no keyword routing.

**Real-time tool call transparency**
Each tool invocation appears in a collapsible "Reflexion" panel before the response. Events stream via SSE so the panel updates as tools are called.

**FCFA-native output**
All amounts are displayed in FCFA using the official BCEAO peg (1 EUR = 655.957 FCFA). Other currencies use configurable approximate rates.

**Web search and URL retrieval**
The model calls `search_web` (DuckDuckGo, no API key) and `fetch_url` for current benchmarks, SYSCOHADA regulations, sector data, and exchange rates.

**Document ingestion**
Upload CSV, Excel, Word, PDF, plain text, or image files from the chat input. The server parses the file server-side and injects the extracted content into the conversation context.

**Artifact generation**
The model produces self-contained HTML reports, Markdown documents, and CSV exports as `<artifact>` blocks. These open in a slide-over panel with a download button.

**Chart rendering**
Responses contain `<chart>` blocks (Chart.js config). The client renders bar, line, pie, and doughnut charts inline in the conversation.

**Streaming response**
Text is delivered word-by-word via SSE. The tool invocation phase and the text generation phase are visually distinct.

---

## Requirements

- Node.js >= 18.0.0
- An OpenAI-compatible LLM endpoint that supports function/tool calling

Compatible inference backends:

| Backend     | Tool calling              | Notes                                              |
|-------------|---------------------------|----------------------------------------------------|
| Ollama      | Model-dependent           | Requires llama3.1, qwen2.5, mistral-nemo or newer  |
| llama.cpp   | With `--jinja` flag       | Pass `--jinja` when starting llama-server          |
| LM Studio   | Model-dependent           | Enable in server settings under "Chat template"    |
| OpenAI      | Full support              | gpt-4o, gpt-4-turbo, gpt-4o-mini                  |
| Groq        | Full support              | llama-3.1-70b-versatile, mixtral-8x7b              |
| Together    | Full support              | Most Llama 3.1 variants                            |
| DeepSeek    | Full support              | Tested with deepseek-v4-flash, deepseek-v4-pro     |

---

## Installation

```bash
git clone https://github.com/yourorg/numera.git
cd numera

# Optional: install document parsing dependencies (Excel, Word, PDF)
npm install
```

The server runs without `npm install`. The optional packages add Excel, Word, and PDF parsing. CSV and plain text work natively.

---

## Configuration

All configuration is through environment variables.

```bash
cp .env.example .env
# Edit .env, then:
node server.js
```

| Variable          | Default                       | Description                                        |
|-------------------|-------------------------------|----------------------------------------------------|
| `PORT`            | `3002`                        | HTTP server port                                   |
| `LLM_PROVIDER`    | auto-detected from URL        | Provider name for logging and presets              |
| `LLM_API_URL`     | `http://localhost:3001/v1`    | Base URL including `/v1`                           |
| `LLM_API_KEY`     | *(empty)*                     | Bearer token. Omit for local servers.              |
| `LLM_MODEL`       | `deepseek-v4-flash`           | Model identifier                                   |
| `LLM_TEMPERATURE` | `0.2`                         | Sampling temperature (0.0 – 1.0)                   |
| `LLM_MAX_TOKENS`  | `4096`                        | Maximum tokens per response                        |
| `LLM_TIMEOUT`     | `120000`                      | LLM request timeout in milliseconds                |

---

## Providers

### Ollama

```bash
ollama pull llama3.1          # or qwen2.5:7b, mistral-nemo

export LLM_PROVIDER=ollama
export LLM_API_URL=http://localhost:11434/v1
export LLM_MODEL=llama3.1
node server.js
```

Ollama exposes an OpenAI-compatible API at port 11434 since v0.1.24. Tool calling requires a model with a compatible chat template. `llama3.1`, `qwen2.5`, `mistral-nemo`, and `llama3.2` are confirmed to work.

### llama.cpp

```bash
./llama-server --model model.gguf --jinja --port 8080 --ctx-size 8192

export LLM_PROVIDER=llamacpp
export LLM_API_URL=http://localhost:8080/v1
export LLM_MODEL=local
node server.js
```

The `--jinja` flag is required for tool calling. Added in llama.cpp build 3842 (late 2024).

### OpenAI

```bash
export LLM_PROVIDER=openai
export LLM_API_URL=https://api.openai.com/v1
export LLM_API_KEY=sk-...
export LLM_MODEL=gpt-4o
node server.js
```

### Groq

```bash
export LLM_PROVIDER=groq
export LLM_API_URL=https://api.groq.com/openai/v1
export LLM_API_KEY=gsk_...
export LLM_MODEL=llama-3.1-70b-versatile
node server.js
```

Free tier: 14,400 requests/day. Tool calling supported on all models.

---

## Usage

Start the server, then open `http://localhost:3002`.

```bash
node server.js
# or
npm start
```

The welcome screen provides six quick-action buttons. Type any question in French.

**Example queries**

```
Montre le bilan complet avec graphiques
Analyse la tresorerie mensuelle
Compare nos ratios aux benchmarks du secteur IT en Afrique de l Ouest
Genere un rapport HTML du compte de resultat
Exporte les donnees clients en CSV
Quel est l impact du delai client sur notre BFR ?
```

**Attaching documents**

Click the paperclip button to attach a file. The file is parsed server-side and appended to your next message as context. The model can then analyze or compare the uploaded data against the accounting records.

**Viewing artifacts**

When the model generates a report or export, a card appears in the conversation. Click "Ouvrir" to view in the slide-over panel. Click "Telecharger" to download.

---

## API Reference

### POST /v1/chat/stream

Primary endpoint. Returns a Server-Sent Events stream.

**Request body**

```json
{
  "model": "numera-pro",
  "messages": [
    { "role": "user", "content": "Analyse le bilan" }
  ]
}
```

**SSE event schema**

```
data: {"type":"start"}
data: {"type":"tool_call","name":"get_bilan","label":"Bilan comptable"}
data: {"type":"tool_done","name":"get_bilan","label":"Bilan comptable"}
data: {"type":"text_delta","content":"Voici le bilan "}
data: {"type":"done","tool_count":1}
```

| type        | payload fields        | description                          |
|-------------|-----------------------|--------------------------------------|
| `start`     | —                     | Processing has begun                 |
| `tool_call` | `name`, `label`       | Tool invocation started              |
| `tool_done` | `name`, `label`       | Tool invocation complete             |
| `text_delta`| `content`             | Text fragment (5 tokens per ~16 ms)  |
| `done`      | `tool_count`          | Stream complete                      |
| `error`     | `message`             | Fatal error, configuration message   |

### POST /v1/chat/completions

OpenAI-compatible synchronous endpoint. Waits for the full agentic loop, returns a standard completion object. Useful for non-streaming clients.

### POST /v1/upload

Parse a document and return structured data.

**Request body**

```json
{
  "filename": "data.csv",
  "mimeType": "text/csv",
  "content": "<base64-encoded bytes>"
}
```

**Response (CSV)**

```json
{
  "type": "csv",
  "filename": "data.csv",
  "headers": ["date", "montant", "libelle"],
  "rows": [{ "date": "2025-01-01", "montant": "50000", "libelle": "Vente" }],
  "row_count": 248
}
```

### GET /v1/health

```json
{
  "status": "ok",
  "version": "2.0.0",
  "provider": "ollama",
  "model": "llama3.1",
  "data": "loaded",
  "uptime": 342
}
```

### GET /v1/tools

Returns the full tool definition array as registered with the LLM. Useful for debugging.

### GET /v1/data

Returns the full `comptabilite.json` dataset.

### GET /v1/plan-comptable

Returns the chart of accounts.

---

## Tool Reference

The model has access to 15 tools. All invocations are visible in the "Reflexion" panel.

### Accounting tools (src/tools/accounting.js)

| Tool                    | Description                                                         |
|-------------------------|---------------------------------------------------------------------|
| `get_company_info`      | Name, SIRET, legal form, capital, director, fiscal year             |
| `get_bilan`             | Balance sheet: actif, passif, or complete                           |
| `get_compte_resultat`   | Income statement: revenue, expenses, net result                     |
| `get_tresorerie`        | Monthly cash flows: inflows, outflows, balances                     |
| `get_ratios`            | Financial ratios: margin, EBITDA, CAF, WCR, DSO, DPO               |
| `get_clients`           | Top clients: revenue and outstanding receivables                    |
| `get_charges_personnel` | Payroll: gross salaries by position, employer contributions         |
| `get_immobilisations`   | Fixed assets: acquisition, depreciation, net book value             |
| `get_budget_vs_reel`    | Budget vs actual: variance in value and percentage                  |
| `get_tva`               | VAT: deductible, payable                                            |
| `get_grand_livre`       | General ledger: balances by account, filterable by account prefix   |
| `get_journal_entries`   | Journal entries: filterable by journal code (VT, HA, BQ, OD)       |

### Web tools (src/tools/web.js)

| Tool         | Description                                                               |
|--------------|---------------------------------------------------------------------------|
| `search_web` | DuckDuckGo search. Returns titles, URLs, snippets. No API key required.   |
| `fetch_url`  | HTTP fetch and text extraction. Handles redirects. 10,000 char limit.     |

### Currency tool (src/tools/currency.js)

| Tool               | Description                                                           |
|--------------------|-----------------------------------------------------------------------|
| `convert_to_fcfa`  | Converts EUR, USD, GBP, CHF, MAD to FCFA. EUR rate is BCEAO fixed.  |

### Adding a tool

1. Add the JSON Schema definition to the `DEFINITIONS` array in the relevant module.
2. Add a human-readable label to `LABELS`.
3. Register the tool name in `handles()`.
4. Add a `case` in `execute()` (return a plain object; async is supported).
5. If the tool belongs to a new module, register it in `src/tools/index.js`.

The model discovers tools exclusively through their `name` and `description` fields.
Write precise, specific descriptions. Vague descriptions lead to missed or unnecessary calls.

---

## Document Support

| Format      | Extensions           | Requires      | Notes                                          |
|-------------|----------------------|---------------|------------------------------------------------|
| CSV         | `.csv`               | none          | Auto-detects `,` or `;` separator, 200 row cap |
| Excel       | `.xlsx`, `.xls`      | `xlsx`        | All sheets returned                            |
| Word        | `.docx`              | `mammoth`     | Raw text extraction                            |
| PDF         | `.pdf`               | `pdf-parse`   | Text-based PDFs only                           |
| Plain text  | `.txt`, `.md`, `.log`| none          | 50,000 character cap                           |
| Image       | `.png`, `.jpg`, `.webp`, `.gif` | none | Returns base64, analyzed by vision-capable models |

```bash
npm install              # all optional dependencies
npm install xlsx         # Excel only
npm install mammoth      # Word only
npm install pdf-parse    # PDF only
```

---

## Docker

### Standalone

```bash
docker build -f docker/Dockerfile -t numera .
docker run -p 3002:3002 \
    -e LLM_API_URL=http://host.docker.internal:3001/v1 \
    -e LLM_MODEL=deepseek-v4-flash \
    -v $(pwd)/data:/app/data:ro \
    numera
```

### Compose — with external LLM

```bash
cp .env.example .env   # configure LLM_API_URL, LLM_API_KEY, LLM_MODEL
docker compose up -d
```

### Compose — with Ollama

```bash
docker compose --profile ollama up -d
docker exec ollama ollama pull llama3.1
```

### Compose — with Ollama and NVIDIA GPU

```bash
# Requires nvidia-container-toolkit on the host
docker compose --profile gpu up -d
docker exec ollama ollama pull llama3.1
```

### Health check

```bash
curl http://localhost:3002/v1/health
```

---

## Contributing

### Issues

Include the server console output from startup and the LLM provider/model in use.

### Adding a provider

Providers that implement `POST /v1/chat/completions` per the OpenAI specification work without code changes. To add a named preset, add an entry to the `PROVIDERS` map in `src/config.js` and extend `detectProvider()` to auto-detect the URL pattern.

### Modifying the system prompt

`src/agent/prompt.js` controls all model behaviour: output language, currency, chart format, insight format, and artifact format. Changes take effect on the next request after restart. The prompt currently enforces FCFA as the mandatory output currency and prohibits fabricated numbers.

### Replacing the accounting dataset

Replace `data/comptabilite.json` with a dataset matching the same structure. All 12 accounting tools read from this file. No code changes are required.

---

## License

MIT. See `LICENSE`.
