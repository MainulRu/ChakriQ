# ChakriQ API

Cloudflare Worker API foundation. The Worker is the trusted boundary for authentication checks, question delivery, answer validation, test submissions, admin permissions, imports, and audit logging.

## Local development

Install Node.js 22+ and Wrangler 4, then run:

```sh
cd services/api
npx wrangler dev --config wrangler.toml
```

Health check: `GET /health`.

## Deployment

The GitHub Actions workflow deploys from `main` when `services/api/**` changes. Configure repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` before enabling deployment.

No production routes or Firebase credentials are configured yet.
