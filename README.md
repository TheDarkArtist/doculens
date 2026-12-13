# DocuLens AI

Enterprise document intelligence platform. Extracts, validates, and routes structured data from documents using AI with human-in-the-loop review.

**Built by [TDACorp](https://tdacorp.in)**

---

## What It Does

Upload any document (invoice, ID, medical record, contract) and DocuLens AI:

1. **Classifies** — auto-detects document type
2. **Extracts** — pulls structured data using AI (field-level confidence scores)
3. **Validates** — runs business rules, flags low-confidence fields
4. **Routes** — auto-approves high-confidence docs, sends the rest to human reviewers
5. **Logs** — every action recorded in a compliance-grade audit trail

## Key Features

- **6-stage serverless pipeline** — Inngest step functions with real-time status via Pusher
- **HITL review** — side-by-side PDF viewer with editable extracted fields
- **Field-level confidence** — auto-approve/review/flag thresholds per tenant
- **Hybrid search** — semantic + full-text across all extracted content
- **Multi-tenant** — isolated data, RBAC, API keys
- **Audit trail** — every touch logged with before/after values
- **Template system** — schema-driven extraction for any document type

## Tech Stack

Next.js 16, TypeScript, PostgreSQL + pgvector, Inngest, Gemini/OpenAI, Auth.js, MinIO/R2, Pusher, Tailwind + shadcn/ui, Recharts

## Quick Start

```bash
# Prerequisites: Docker, Node 20+, pnpm

# 1. Start infrastructure
docker compose up -d

# 2. Install dependencies
pnpm install

# 3. Set up environment
cp .env.example .env
# Add your GOOGLE_AI_API_KEY (free) or OPENAI_API_KEY to .env

# 4. Set up database
pnpm db:push
pnpm db:seed

# 5. Start the app
pnpm dev          # Terminal 1: Next.js
pnpm inngest:dev  # Terminal 2: Inngest dev server

# Open http://localhost:3000
```

## Demo Credentials

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@tdacorp.demo | demo1234 |
| Reviewer | reviewer@tdacorp.demo | demo1234 |
| Viewer | viewer@tdacorp.demo | demo1234 |

## Documentation

- [PRD](docs/PRD.md) — Full product requirements
- [Architecture](docs/ARCHITECTURE.md) — System design and data flow
- [Decisions](DECISIONS.md) — Architecture decisions with rationale

## License

Proprietary. TDACorp Private Limited.

## Authentication (TDACorp identity v2)

Login is OIDC against identity (`/api/auth/login`, `/callback`, `/logout`). Env vars: `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_KID`, `OIDC_PRIVATE_JWK`, `OIDC_DPOP_PRIVATE_JWK` (a second private JWK, DPoP only, not registered), `OIDC_COOKIE_SECRET` (32+ bytes), `APP_ORIGIN`.

Owner steps:
1. Register a `web` client on identity with redirect URI `${APP_ORIGIN}/api/auth/callback`, post-logout URI `${APP_ORIGIN}/login` and back-channel logout URI `${APP_ORIGIN}/api/auth/backchannel-logout`, with DPoP, a required tenant and the `authz` claim on, linked to the `doculens` app; set the env vars above.
2. Schema (apply with `pnpm db:push` after review, or run the SQL): `ALTER TABLE users ADD COLUMN identity_subject text UNIQUE; ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;`
3. Make sure each user's local email matches their verified identity email; the first login links them by that email.
