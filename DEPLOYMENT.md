# SentinelFlow deployment guide

The project ships as a multi-container Docker Compose application. The `web` service serves the landing page and operational console on port `3000`, and proxies browser requests to the internal FastAPI services.

## Prerequisites

- Docker Engine or Docker Desktop with Compose v2
- At least 8 GB RAM available to Docker (12 GB recommended for the full ML stack)
- A Groq API key

## Local or single-host deployment

1. Copy `env.example` to `.env`.
2. Set `GROQ_API_KEY` in `.env`. LangSmith variables are optional.
3. Start the stack:

   ```bash
   docker compose up -d --build
   ```

4. Check service state:

   ```bash
   docker compose ps
   ```

5. Open the web application at `http://localhost:3000`.

The first build downloads the Python ML dependencies and model assets, so it takes longer than subsequent starts. The model trainer populates the shared model volume before inference begins.

## Public deployment

Place a TLS-terminating load balancer or reverse proxy in front of port `3000`. Only the web port needs to be public; Kafka, PostgreSQL, FastAPI, analytics, and ChromaDB traffic stays on the private `fraud-net` network. Set a DNS record to the host or load balancer and enforce HTTPS there.

For a hardened deployment, also:

- replace the development PostgreSQL credentials in `docker-compose.yml` with secrets;
- pin container image digests during release promotion;
- restrict ports `5433`, `8000`, `8001`, `8080`, `8090`, and `8501` at the firewall;
- back up the `postgres-data`, `chroma-data`, and `models-data` volumes;
- use the existing `k8s/` manifests when deploying the core services to GKE.

## Useful endpoints

| Service | URL |
| --- | --- |
| Web application | `http://localhost:3000` |
| Intelligence API docs | `http://localhost:8000/docs` |
| Analytics API docs | `http://localhost:8001/docs` |
| Kafka UI | `http://localhost:8090` |
| Original Streamlit monitor | `http://localhost:8501` |

## Updating the UI

The UI is dependency-free HTML, CSS, and JavaScript under `web/`. Rebuild only its container after a change:

```bash
docker compose build web
docker compose up -d web
```
