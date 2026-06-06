# LLM Provider Configuration

Numera sends requests to any OpenAI-compatible `/v1/chat/completions` endpoint.
Configure the provider via environment variables before starting the server.

## Environment Variables

| Variable        | Default                       | Description                           |
|-----------------|-------------------------------|---------------------------------------|
| LLM_PROVIDER    | auto-detected from URL        | Provider name (affects startup log)   |
| LLM_API_URL     | http://localhost:3001/v1      | Base URL including /v1                |
| LLM_API_KEY     | (empty)                       | Bearer token; omit for local servers  |
| LLM_MODEL       | deepseek-v4-flash             | Model identifier sent in requests     |
| LLM_TEMPERATURE | 0.2                           | Sampling temperature (0.0 - 1.0)      |
| LLM_MAX_TOKENS  | 4096                          | Maximum response tokens               |
| LLM_TIMEOUT     | 120000                        | Request timeout in milliseconds       |

## Ollama

Ollama exposes an OpenAI-compatible API at port 11434 (since v0.1.24).

### Install and pull a model

```bash
# Install Ollama: https://ollama.com/download
ollama pull llama3.1          # 8B, good tool calling
ollama pull qwen2.5:7b        # Alternative with strong tool calling
ollama pull mistral-nemo      # Good balance of speed and capability
```

### Configure Numera

```bash
export LLM_PROVIDER=ollama
export LLM_API_URL=http://localhost:11434/v1
export LLM_MODEL=llama3.1
node server.js
```

### Docker Compose with Ollama

```bash
docker compose --profile ollama up
# Then pull a model into the container:
docker exec ollama ollama pull llama3.1
```

### Notes

- Tool calling requires a model that supports it. `llama3.1`, `qwen2.5`, `mistral-nemo`,
  and `llama3.2` are confirmed to work.
- The model name format is `name:tag` (e.g., `llama3.1:latest`, `qwen2.5:7b`).
- Ollama does not require an API key.

## llama.cpp

llama.cpp server exposes a `/v1/chat/completions` endpoint.

### Start the server with tool calling enabled

```bash
./llama-server \
    --model path/to/model.gguf \
    --jinja \
    --port 8080 \
    --ctx-size 8192
```

The `--jinja` flag is required for tool calling support (added in late 2024).

### Configure Numera

```bash
export LLM_PROVIDER=llamacpp
export LLM_API_URL=http://localhost:8080/v1
export LLM_MODEL=local
node server.js
```

### Notes

- Models must have a tool-capable chat template. Llama 3.1, Qwen 2.5, and Mistral
  variants work well.
- No API key required.

## LM Studio

LM Studio runs a local server at port 1234.

### Configure Numera

```bash
export LLM_PROVIDER=lmstudio
export LLM_API_URL=http://localhost:1234/v1
export LLM_MODEL=local
node server.js
```

Enable tool calling in the LM Studio server settings under "Chat template".

## OpenAI

```bash
export LLM_PROVIDER=openai
export LLM_API_URL=https://api.openai.com/v1
export LLM_API_KEY=sk-...
export LLM_MODEL=gpt-4o
node server.js
```

Supported models: `gpt-4o`, `gpt-4o-mini`, `gpt-4-turbo`.

## Groq

Groq provides fast inference with tool calling support.

```bash
export LLM_PROVIDER=groq
export LLM_API_URL=https://api.groq.com/openai/v1
export LLM_API_KEY=gsk_...
export LLM_MODEL=llama-3.1-70b-versatile
node server.js
```

Free tier available: 14,400 requests/day. Tool calling is supported on all models.

## Together AI

```bash
export LLM_PROVIDER=together
export LLM_API_URL=https://api.together.xyz/v1
export LLM_API_KEY=...
export LLM_MODEL=meta-llama/Llama-3.1-8B-Instruct-Turbo
node server.js
```

## DeepSeek (local server, default)

```bash
export LLM_PROVIDER=deepseek
export LLM_API_URL=http://localhost:3001/v1
export LLM_MODEL=deepseek-v4-flash
node server.js
```

No API key required for locally hosted DeepSeek.
