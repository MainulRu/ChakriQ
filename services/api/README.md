# ChakriQ API

Cloudflare Workers API foundation. This service will be the trusted boundary for role checks, test sessions, answer evaluation, imports, and result calculation.

## Local setup

Install Wrangler in the workspace, then run the Worker in local development. Bind Firebase configuration through environment variables/secrets; do not put service-account JSON or private keys in source control.

## Planned API areas

- `/health` — public liveness check
- `/v1/questions` — authorized question-bank access
- `/v1/imports` — admin-only import and validation
- `/v1/tests` — test sessions and server-side submission
- `/v1/results` — authorized result access

Routes are placeholders until authentication and persistence are implemented.
