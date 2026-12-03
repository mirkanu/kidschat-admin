# KidAI — Codebase Orientation

> **Available Stack:** `/home/services/.claude/available-stack.md` — shared VPS services (endpoints, env var patterns, API docs).

KidAI is the **parents admin panel** for a kids AI chat service built on LibreChat. The admin
(this repo) handles parent accounts, child quotas, billing controls, and email alerts.
The LibreChat chat frontend is a **separate service**, still running on Railway.

## Stack

| Layer | Technology |
|---|---|
| Framework | Next.js (App Router, TypeScript) |
| Database | MongoDB 7 |
| Auth | NextAuth.js |
| Email | Resend |
| Image search | image-search-mcp sidecar (custom MCP server) |

## Deployment

**This repo (kidai-admin)** migrated to Hetzner VPS on 2026-04-25.
**LibreChat** deliberately stays on Railway — the admin manages it via Railway API.

| Service | Host | Detail |
|---|---|---|
| `kidai-admin` | Hetzner VPS | Port 3002, Docker container |
| `kidai-mongo` | Hetzner VPS | MongoDB 7 Docker container |
| `image-search-mcp` | Hetzner VPS | Port 8080, Docker sidecar |
| **LibreChat** | **Railway** | Managed via Railway API — `RAILWAY_PROJECT_ID`, `RAILWAY_ENVIRONMENT_ID`, `RAILWAY_SERVICE_LIBRECHAT_ID` are intentional and required |

**Compose file:** `/home/services/hetzner-vps/docker-compose.yml`

## Key Integration: Railway API for LibreChat

The admin uses `RAILWAY_API_TOKEN` + `RAILWAY_PROJECT_ID` + `RAILWAY_SERVICE_LIBRECHAT_ID` to
start/stop LibreChat on demand (quota enforcement, cost control). These Railway env vars are
correct and necessary — LibreChat is not planned for Hetzner migration.

Do not remove or question the Railway env vars in this project. They are load-bearing.

## Auto-deploy

GitHub Actions → SSH → `docker compose up --build -d`

## The gsd-dev copy

The codebase is mirrored on the **gsd-dev** box at `~/projects/KidAI`, for editing and for the credentials store. Nothing is built or served from there. Production stays on the Hetzner VPS — the `kidai-admin` container on port 3002 with `kidai-mongo` beside it, deployed by GitHub Actions → SSH → `docker compose up --build -d` — and `kidai.gsdlabs.dev` keeps serving from there.

## Planning

Planning documents live in `.planning/` — plain markdown, readable, never written. It is the record of why the project is the way it is, not the next task.

On the gsd-dev box the planning workflow is **OpenSpec**: `openspec/config.yaml` holds the project context every proposal inherits, and new work goes in `openspec/changes/<name>/`. The skills are `openspec-propose`, `openspec-apply-change`, `openspec-explore`, `openspec-update-change`, `openspec-sync-specs` and `openspec-archive-change`.

---

## Working rules

The box-wide rules — how much to say, never asking the operator to do what can be done instead, claiming work on the tracker before starting it, and the facts about the host — load automatically from the global instructions file. They are deliberately not copied here: a copy in this file only goes stale, as the two copies that were here until 2026-12-03 did.

<!-- Stack (the services this project uses) -->
## Services

| Service | Key / Reference | Purpose |
|---------|-----------------|---------|
| Umami | `KIDAI_UMAMI_WEBSITE_ID` | Analytics (umami.gsdlabs.dev) |
| BetterStack | monitor: `gsd-KidAI` | Uptime monitoring |
| Cloudflare R2 | bucket: `gsd-kidai` | Storage |
| Sentry | `KIDAI_SENTRY_DSN` | Error tracking (sentry.io) |
| Telegram | `POST http://localhost:4820/api/services/telegram/send-file` | File push to owner's Telegram |

*A snapshot of the shared services as of 2026-07-25. The GSD Dashboard that maintained it is retired; edit it by hand if a service changes.*
<!-- /Stack -->
