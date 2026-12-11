# Split Shot

**Your lab's coffee, fairly split.** Tap the cup for every shot, top up a shared pot, and when a bag of beans runs out everyone pays for exactly what they drank.

Split Shot is a small, open-source web app you can install on your phone's home screen. Each group (a lab, a team, a flat) runs its own pot, looked after by a treasurer.

> **Status:** v2 rewrite in progress on the `v2` branch. See [docs/REWRITE_PLAN.md](docs/REWRITE_PLAN.md) for the plan and progress. The previous Astro version is tagged `v1-astro`.

## Features

Done:

- [x] Installable phone app (PWA), dark and light themes
- [x] The cup: log single or double shots, with or without milk, with a pour animation

Planned (see the plan):

- [ ] Join a group from an invite link, no email needed
- [ ] Shared pot with a treasurer; PayPal top-ups confirmed by the treasurer
- [ ] Bags: estimated cost while open, exact split when finished; ratings and tasting notes
- [ ] League: monthly leader and awards
- [ ] Activity history and CSV/JSON export

## Stack

- [SvelteKit](https://svelte.dev/docs/kit) 3 + Svelte 5, built as a static single-page app
- [Tailwind CSS](https://tailwindcss.com) 4
- [Supabase](https://supabase.com) for the database (Postgres with row-level security) and sign-in
- [Netlify](https://www.netlify.com) for hosting (any static host works)

## Run locally

Requirements: Node 22.17+, [pnpm](https://pnpm.io) 10.

```sh
pnpm install
cp .env.example .env      # then fill in your Supabase URL and publishable key
pnpm dev                  # http://localhost:5173
```

Useful commands:

| Command        | What it does                       |
| -------------- | ---------------------------------- |
| `pnpm dev`     | Development server                 |
| `pnpm check`   | Type check                         |
| `pnpm lint`    | Formatting and lint checks         |
| `pnpm format`  | Format the code                    |
| `pnpm test`    | Unit tests                         |
| `pnpm build`   | Production build into `build/`     |
| `pnpm preview` | Serve the production build locally |

## Deploy your own

Every lab can run its own copy, on its own Supabase project. A full step-by-step guide will come with the first release; in short:

1. Create a free [Supabase](https://supabase.com) project and apply the database setup in `supabase/migrations/`.
2. Deploy this repository to Netlify (or any static host), with `pnpm build` as the build command and `build` as the publish folder.
3. Set `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_PUBLISHABLE_KEY` (see [.env.example](.env.example)).

Note: free Supabase projects pause after about a week without activity. They can be restored without losing data.

## Contributing

Issues and pull requests are welcome. Please run `pnpm check`, `pnpm lint` and `pnpm test` before opening a pull request.

## License

[MIT](LICENSE)
