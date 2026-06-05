# Numera

A self-hosted accounting intelligence system. Numera connects a tool-calling language model to structured financial data, live web search, and user-uploaded documents to deliver analysis, document generation, and financial advice through a conversational interface.

All monetary amounts are displayed in **FCFA (XOF)** using the fixed BCEAO rate (1 EUR = 655.957 FCFA), making Numera directly usable for businesses operating under UEMOA/CEMAC jurisdictions and SYSCOHADA accounting standards.

---

## Table of Contents

- [Architecture](#architecture)
- [Features](#features)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Configuration](#configuration)
- [Usage](#usage)
- [Tool Reference](#tool-reference)
- [API Reference](#api-reference)
- [Data Schema](#data-schema)
- [Document Support](#document-support)
- [Artifact System](#artifact-system)
- [Contributing](#contributing)
- [License](#license)

---

## Architecture

Numera is a single-process Node.js server with no build step. It serves a static HTML/JS client and exposes an OpenAI-compatible chat API that acts as an orchestration layer between the user and a separately-running language model.

```
Browser (index.html)
    |
    | POST /v1/chat/stream  (Server-Sent Events)
    |
Node.js server (server.js, port 3002)
    |
    |-- Tool execution (accounting data, web search, document parsing)
    |
    | POST /v1/chat/completions  (OpenAI-compatible)
    |
LLM backend (port 3001 or remote)
    DeepSeek / GPT-4o / Mistral / any OpenAI-compatible endpoint
```

### Request lifecycle

1. The browser sends a user message to `POST /v1/chat/stream`.
2. The server constructs a message array with the system prompt and calls the LLM with the full tool schema.
3. The LLM returns one or more `tool_calls`. The server executes each synchronously (accounting data) or asynchronously (web search, URL fetch) and pushes the results back as tool messages.
4. The LLM produces its final text response. The server streams it word-by-word to the client via SSE.
5. The client renders Markdown, instantiates Chart.js canvases, and surfaces artifact panels.

### Component breakdown

| File | Role |
|------|------|
| `server.js` | HTTP server, tool definitions, tool executors, agentic loop, SSE streaming |
| `index.html` | Single-page client: chat UI, artifact panel, file upload, Chart.js rendering |
| `data/comptabilite.json` | Primary accounting dataset (balance sheet, P&L, cash flow, journal) |
| `data/plan_comptable.json` | Chart of accounts (SYSCOHADA plan) |
| `package.json` | Optional dependencies for document parsing (xlsx, mammoth, pdf-parse) |

---

## Features

### Conversational accounting analysis
Query any aspect of the financial data in plain French. The model determines which tools to call without being explicitly directed.

### Tool calling with full transparency
The interface displays each tool invocation in a collapsible "Reflexion" section before the response appears. Tool calls are streamed as SSE events so the panel updates in real time.

### FCFA-native output
Every monetary figure in responses, charts, and generated documents uses FCFA. The EUR/FCFA conversion uses the official fixed rate (655.957). Other currencies (USD, GBP, CHF, MAD) use approximate rates configurable in `EXCHANGE_RATES`.

### Web search and URL retrieval
The model can issue `search_web` queries against DuckDuckGo and follow up with `fetch_url` to read the full content of a page. This enables live benchmark comparisons, regulatory lookups, and current market data without any API key.

### Document ingestion
Upload CSV, Excel (xlsx/xls), Word (docx), PDF, plain text, and image files directly from the chat input. The server parses the document and injects the extracted content into the conversation context. The model can then analyze, summarize, or compare the uploaded data against the accounting records.

### Artifact generation
The model produces self-contained documents — HTML reports, Markdown summaries, CSV exports — embedded as `<artifact>` blocks in responses. These open in a full-height slide-over panel with a download button.

### Chart rendering
Responses may contain `<chart>` blocks with Chart.js configurations. The client renders bar, line, pie, and doughnut charts inline in the message thread.

### Streaming response
Text is delivered word-by-word via SSE. The tool invocation phase and the text generation phase are visually distinct, matching the interface pattern of contemporary AI assistants.

---

## Prerequisites

- **Node.js** >= 18.0.0
- An **OpenAI-compatible LLM endpoint** that supports function/tool calling. Tested with:
  - DeepSeek (v4-flash, v4-pro) running locally via a compatible server
  - OpenAI gpt-4o, gpt-4-turbo
  - Groq (llama-3.1-70b, mixtral-8x7b)
  - Any server implementing the OpenAI `/v1/chat/completions` spec with `tools` support

The document parsing features require optional npm packages. See [Document Support](#document-support).

---

## Installation

```bash
git clone https://github.com/yourorg/numera.git
cd numera

# Install optional document parsing dependencies
npm install

# If you only need CSV and plain text support, no npm install is required
```

The server has zero required dependencies. `npm install` is only needed for Excel, Word, and PDF parsing.

---

## Configuration

All configuration is through environment variables. No config file is required.

| Variable | Default | Description |
|----------|---------|-------------|
| `LLM_API_URL` | `http://localhost:3001/v1` | Base URL of the OpenAI-compatible LLM API. Include `/v1`. |
| `LLM_API_KEY` | *(empty)* | Bearer token for the LLM API. Not required for local servers. |
| `LLM_MODEL` | `deepseek-v4-flash` | Model identifier sent in each request. |
| `PORT` | `3002` | Port the Numera server listens on. |

```bash
# Local DeepSeek (no key needed)
export LLM_API_URL="http://localhost:3001/v1"
export LLM_MODEL="deepseek-v4-flash"
node server.js

# OpenAI
export LLM_API_URL="https://api.openai.com/v1"
export LLM_API_KEY="sk-..."
export LLM_MODEL="gpt-4o"
node server.js

# Groq
export LLM_API_URL="https://api.groq.com/openai/v1"
export LLM_API_KEY="gsk_..."
export LLM_MODEL="llama-3.1-70b-versatile"
node server.js
```

Then open `http://localhost:3002` in your browser.

---

## Usage

### Starting the server

```bash
node server.js
# or
npm start
```

Output on startup:

```
Numera — Assistant Comptable IA
Serveur         http://localhost:3002
LLM URL         http://localhost:3001/v1
Modele          deepseek-v4-flash
Cle API         non requise (serveur local)

Chat API        POST http://localhost:3002/v1/chat/completions
Tools debug     GET  http://localhost:3002/v1/tools
Donnees         GET  http://localhost:3002/v1/data
```

### Interacting with the interface

Open `http://localhost:3002`. The welcome screen offers six quick-action buttons that trigger common analyses. Type any question in French in the input field and press Enter or the send button.

**Example queries:**

```
Montre-moi le bilan complet avec graphiques
Analyse la trésorerie mensuelle
Quels sont les ratios financiers par rapport aux benchmarks du secteur ?
Génère un rapport PDF du compte de résultat
Compare nos marges avec les normes SYSCOHADA
Quel est l'impact du délai client sur notre BFR ?
```

### Attaching documents

Click the paperclip icon in the input bar to attach a file. Supported formats: CSV, XLSX, XLS, DOCX, PDF, TXT, PNG, JPEG, WEBP.

The file is parsed server-side and its content is appended to the next message you send. The model can then analyze the uploaded data in the context of the existing accounting records.

### Viewing and downloading artifacts

When the model generates a report or export, an artifact card appears in the chat. Click "Ouvrir" to view it in the slide-over panel. Click "Télécharger" to download the file.

---

## Tool Reference

The model has access to 15 tools. Tool invocations are visible in the "Reflexion" section of each response.

### Accounting data tools

| Tool | Description | Returns |
|------|-------------|---------|
| `get_company_info` | General company information | Name, SIRET, legal form, capital, fiscal year |
| `get_bilan(section?)` | Balance sheet | Full actif/passif or a specific section |
| `get_compte_resultat` | Income statement | Revenue, expenses, net result by category |
| `get_tresorerie` | Cash flow data | Monthly inflows, outflows, balances |
| `get_ratios` | Financial ratios | Gross margin, EBITDA, CAF, working capital, DSO, DPO |
| `get_clients` | Top clients | Revenue and outstanding receivables per client |
| `get_charges_personnel` | Payroll data | Gross salaries by position, employer contributions |
| `get_immobilisations` | Fixed assets | Acquisition date, gross value, depreciation, net book value |
| `get_budget_vs_reel` | Budget vs actual | Variance in absolute and percentage for revenue, expenses, result |
| `get_tva` | VAT position | Deductible VAT, VAT payable |
| `get_grand_livre(compte?)` | General ledger | Account balances, filterable by account number prefix |
| `get_journal_entries(journal?, limit?)` | Journal entries | Accounting entries, filterable by journal code |

### Utility tools

| Tool | Description |
|------|-------------|
| `search_web(query, max_results?)` | DuckDuckGo web search. Returns titles, URLs, and snippets. |
| `fetch_url(url)` | Fetches a URL and extracts its text content (up to 10,000 characters). |
| `convert_to_fcfa(amount, from_currency?)` | Converts an amount to FCFA using fixed BCEAO rates (EUR) or approximate rates (USD, GBP, CHF, MAD). |

### Adding a new tool

1. Add a definition to the `TOOLS` array in `server.js` using the OpenAI function calling schema.
2. Add a label to `TOOL_LABELS`.
3. Add a `case` to `executeToolCallSync` (synchronous) or handle it in `executeToolCall` (async, for network operations).

The model will automatically discover and use the new tool based on its description.

---

## API Reference

The server exposes a small HTTP API alongside the static file serving.

### `POST /v1/chat/stream`

Primary endpoint. Accepts a message array and returns a Server-Sent Events stream.

**Request body:**
```json
{
  "model": "numera-pro",
  "messages": [
    { "role": "user", "content": "Analyse le bilan" }
  ]
}
```

**SSE event types:**

| Event type | Payload | Description |
|------------|---------|-------------|
| `start` | — | Processing has begun |
| `tool_call` | `{ name, label }` | A tool is being invoked |
| `tool_done` | `{ name, label }` | Tool invocation complete |
| `text_delta` | `{ content }` | A text fragment from the model |
| `done` | `{ tool_count }` | Stream complete |
| `error` | `{ message }` | An error occurred |

### `POST /v1/chat/completions`

OpenAI-compatible synchronous endpoint. Returns a complete response after the full agentic loop. Useful for non-streaming clients or programmatic access.

**Request / response format:** Standard OpenAI chat completions format.

### `POST /v1/upload`

Parses an uploaded document and returns its structured content.

**Request body:**
```json
{
  "filename": "report.csv",
  "mimeType": "text/csv",
  "content": "<base64-encoded file content>"
}
```

**Response (CSV example):**
```json
{
  "type": "csv",
  "filename": "report.csv",
  "headers": ["date", "montant", "libelle"],
  "rows": [{ "date": "2025-01-01", "montant": "50000", "libelle": "Vente client A" }],
  "row_count": 248
}
```

### `GET /v1/data`

Returns the full `comptabilite.json` dataset.

### `GET /v1/plan-comptable`

Returns the chart of accounts.

### `GET /v1/tools`

Returns the complete tool schema as registered with the LLM. Useful for debugging tool definitions.

### `GET /v1/models`

Returns a minimal OpenAI-compatible model list.

---

## Data Schema

The accounting data is stored in `data/comptabilite.json`. The structure follows SYSCOHADA conventions.

### Top-level keys

| Key | Type | Description |
|-----|------|-------------|
| `entreprise` | string | Company name |
| `siret` | string | SIRET number |
| `forme_juridique` | string | Legal form (SARL, SA, SAS, etc.) |
| `capital_social` | number | Share capital (EUR) |
| `date_ouverture` | string | Fiscal year start (YYYY-MM-DD) |
| `date_cloture` | string | Fiscal year end (YYYY-MM-DD) |
| `bilan_actif` | object | Balance sheet — assets |
| `bilan_passif` | object | Balance sheet — liabilities and equity |
| `compte_resultat` | object | Income statement |
| `ratios` | object | Computed financial ratios |
| `tresorerie_mensuelle` | array | Monthly cash flow (12 entries) |
| `clients_principaux` | array | Top clients |
| `immobilisations` | array | Fixed asset register |
| `budget_vs_reel` | object | Budget comparison |
| `ecritures_journal` | array | Journal entries |
| `grand_livre` | object | General ledger by account number |

### Replacing the dataset

To analyze a different company, replace `data/comptabilite.json` with data matching the same schema. The model and all tools will automatically work with the new data — no code changes required.

A JSON Schema for `comptabilite.json` is available at `data/schema.json` (not yet generated — contribution welcome).

---

## Document Support

Document parsing requires optional npm packages. The server will return a descriptive error message if a required package is not installed.

| Format | Extension(s) | Requires | Notes |
|--------|-------------|----------|-------|
| CSV | `.csv` | none | Handles both `,` and `;` separators, up to 200 rows previewed |
| Excel | `.xlsx`, `.xls` | `xlsx` | All sheets returned |
| Word | `.docx` | `mammoth` | Raw text extraction, no formatting |
| PDF | `.pdf` | `pdf-parse` | Text-based PDFs only; scanned PDFs require OCR |
| Plain text | `.txt`, `.md`, `.log` | none | Up to 50,000 characters |
| Image | `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif` | none | Returns base64; analyzed by vision-capable models |

Install all optional dependencies:

```bash
npm install
```

Install individually:

```bash
npm install xlsx          # Excel
npm install mammoth       # Word
npm install pdf-parse     # PDF
```

---

## Artifact System

The model produces artifacts when a standalone document would be more useful than inline text — reports, financial dashboards, CSV exports, or structured summaries.

### Artifact types

**HTML** (`type="html"`): A complete HTML document with inline CSS. Rendered in a sandboxed iframe in the artifact panel. The model uses a neutral color palette consistent with the Numera interface.

**Markdown** (`type="markdown"`): A structured document rendered with the same Markdown engine as the chat. Suitable for reports intended for copying into external tools.

**CSV** (`type="csv"`): Tabular data rendered as a scrollable, sticky-header table. Downloadable as a `.csv` file.

### Triggering artifact generation

Phrase requests to indicate a need for a standalone output:

```
Génère un rapport complet du bilan en HTML
Exporte les données clients en CSV
Produis un document Markdown résumant l'exercice 2025
Crée un tableau de bord HTML autonome avec graphiques
```

### Artifact format (for model fine-tuning or prompt engineering)

The system prompt instructs the model to use the following syntax:

```
<artifact type="html|markdown|csv" title="Document title">
content here
</artifact>
```

The client extracts these blocks before Markdown parsing and renders them separately.

---

## Web Search

Web search uses DuckDuckGo's HTML endpoint (`html.duckduckgo.com`) with no API key. The scraper extracts result titles, decoded URLs, and snippets.

### Limitations

- DuckDuckGo HTML results are subject to rate limiting if queried too frequently.
- The scraper may break if DuckDuckGo changes its HTML structure.
- Results are in the language of the query; French queries return French-language results when available.

### Replacing the search backend

The `webSearch()` function in `server.js` can be replaced with any search API (Google Custom Search, Brave Search, SerpAPI) by modifying the function. The tool schema does not need to change.

### URL fetch limitations

`fetch_url()` performs a simple HTTP GET and strips HTML tags. It does not execute JavaScript, so single-page applications will return minimal content. The response is capped at 10,000 characters.

---

## Currency Conversion

Exchange rates are defined in `EXCHANGE_RATES` in `server.js`:

```javascript
const EXCHANGE_RATES = {
  EUR: 655.957,   // Fixed rate (BCEAO)
  USD: 610.5,
  GBP: 773.0,
  CHF: 686.0,
  MAD: 61.0,
  XOF: 1,
};
```

The EUR/FCFA rate is the official fixed peg maintained by the BCEAO (Banque Centrale des Etats de l'Afrique de l'Ouest). The other rates are approximations and should be updated periodically for accuracy.

To update rates without code changes, move `EXCHANGE_RATES` to a JSON file and reload it on demand.

---

## Contributing

### Reporting issues

Open an issue with:
- The question or action that triggered the problem
- The server console output (start with `node server.js`)
- The LLM model and API endpoint in use

### Adding tools

Tools are the primary extension point. A tool is a JSON Schema definition in `TOOLS` paired with an executor in `executeToolCallSync` (sync) or `executeToolCall` (async). The model discovers tools solely through their `name` and `description` fields.

Good tool descriptions are specific, mention the data returned, and list concrete use cases. Vague descriptions cause the model to either ignore the tool or call it unnecessarily.

### Modifying the system prompt

`SYSTEM_PROMPT` in `server.js` controls the model's behavior. Changes take effect on the next request without restarting the server if you reload the module, or immediately after a restart.

The prompt currently enforces:
- FCFA as the mandatory output currency
- Markdown formatting
- The `<chart>`, `<insight>`, and `<artifact>` block formats
- A prohibition on fabricated numbers

### Adding document formats

Extend `parseDocument()` in `server.js`. Each format handler receives `(filename, mimeType, buffer)` and must return a plain JSON object. The object is serialized and injected verbatim into the conversation context, so keep responses concise.

---

## License

MIT License. See `LICENSE` for details.

---

## Acknowledgments

Built on standard web platform APIs and OpenAI's function calling specification. No framework dependencies. Document parsing by [xlsx](https://github.com/SheetJS/sheetjs), [mammoth](https://github.com/mwilliamson/mammoth.js), and [pdf-parse](https://github.com/modesty/pdf-parse).
