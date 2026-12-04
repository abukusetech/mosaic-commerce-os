# MOSAIC

MOSAIC is an offline-first commerce operating system for independent merchants and informal businesses worldwide.

## Product principles

- Local-first workflows: core commerce actions remain usable without a network connection.
- Verifiable records: financial and inventory changes are attributable and auditable.
- Human-confirmed automation: uncertain voice or payment interpretations require review.
- Privacy by design: collect only the data needed to provide the service.
- Honest product communication: no fabricated reviews, metrics, customer claims, or capabilities.

## Initial application

The first milestone establishes the web application shell, merchant workspace, legal pages, accessibility foundations, and offline-ready data layer.

## Development

Requirements: Node.js 20 or newer.

```bash
npm install
npm run dev
npm run typecheck
npm run build
```

Copy `.env.example` to `.env.local` when configuring optional Supabase connectivity. The app must remain usable in local demo mode without credentials.

## Security

Never commit secrets. Supabase tables must use Row Level Security before handling real merchant data. Payment and SMS integrations must use authorized provider flows.
