# Deployment

## Local (development)

```bash
git clone <repo>
cd numera
npm install          # optional, only for XLSX/DOCX/PDF parsing
node server.js
```

Open http://localhost:3002.

## Docker

### Build and run

```bash
docker build -f docker/Dockerfile -t numera .
docker run -p 3002:3002 \
    -e LLM_API_URL=http://host.docker.internal:3001/v1 \
    -e LLM_MODEL=deepseek-v4-flash \
    -v $(pwd)/data:/app/data:ro \
    numera
```

### Docker Compose — default (external LLM)

```bash
# Create .env from template
cp .env.example .env
# Edit .env to point to your LLM
docker compose up -d
```

### Docker Compose — with Ollama

```bash
docker compose --profile ollama up -d
# Pull a model
docker exec ollama ollama pull llama3.1
```

### Docker Compose — with Ollama + NVIDIA GPU

```bash
# Requires nvidia-container-toolkit
docker compose --profile gpu up -d
docker exec ollama ollama pull llama3.1
```

## Environment Variables

All configuration is through environment variables. No config file is required.

| Variable        | Default                        | Required          |
|-----------------|-------------------------------|-------------------|
| PORT            | 3002                          | No                |
| LLM_PROVIDER    | auto-detected                 | No                |
| LLM_API_URL     | http://localhost:3001/v1      | Recommended       |
| LLM_API_KEY     | (empty)                       | For remote APIs   |
| LLM_MODEL       | deepseek-v4-flash             | Recommended       |
| LLM_TEMPERATURE | 0.2                           | No                |
| LLM_MAX_TOKENS  | 4096                          | No                |
| LLM_TIMEOUT     | 120000                        | No                |

## Health Check

The `/v1/health` endpoint returns:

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

Use this for container orchestration readiness probes.

## Data Persistence

The `data/` directory contains accounting datasets. Mount it as a volume to
persist data across container restarts and allow updates without rebuilding.

```yaml
volumes:
  - ./data:/app/data:ro
```

## Updating the Accounting Dataset

Replace `data/comptabilite.json` with a new dataset matching the same schema.
Restart the server. No code changes are required.
