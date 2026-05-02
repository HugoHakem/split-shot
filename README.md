# Coffee Tracker Website

## Deployment Checklist

Before deploying to production:

- Set `DEV_BYPASS_AUTH=false` or leave it unset.
- Do not set `SUPABASE_SERVICE_ROLE_KEY` in Netlify production unless there is a documented server-only use for it.
- Configure only public Supabase client values in production: `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- Add the deployed `/auth/callback` URL to Supabase Authentication redirect URLs.
- Run `pnpm check`, `pnpm test`, and `pnpm build`.
- When Docker is available, run `pnpm test:db` to reset local Supabase and exercise live RLS/RPC behavior.

## Supabase Local Verification

`pnpm test:db` requires the Supabase CLI and Docker. It starts local Supabase if needed, runs `supabase db reset`, and executes the integration tests in `tests-db/`.

Without Docker, use `pnpm test` for unit and contract coverage; the live Supabase integration tests can be run later with:

```bash
pnpm test:db
```
