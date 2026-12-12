<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/wordmark-dark.svg" />
    <img src=".github/assets/wordmark-light.svg" alt="Split Shot" width="320" />
  </picture>
</h1>

<p align="center">
  <a href="https://github.com/HugoHakem/split-shot/actions/workflows/ci.yml"><img src="https://github.com/HugoHakem/split-shot/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="License: AGPL-3.0" /></a>
  <a href="https://github.com/HugoHakem/split-shot/stargazers"><img src="https://img.shields.io/github/stars/HugoHakem/split-shot?style=flat" alt="GitHub stars" /></a>
</p>

**Shared coffee, fairly split.** Tap the cup for every coffee, top up a shared pot now and then, and when a bag of beans runs out everyone pays for what they drank.

A small, open-source web app for a lab, an office, a flat or a club: installed on the phone's home screen, no accounts needed. It began as one research lab's coffee counter.

<p align="center">
  <img src="static/media/cup.webp" alt="The cup, with latte art" width="190" />
  <img src="static/media/shelf.webp" alt="The shelf, with tasting notes" width="190" />
  <img src="static/media/pot.webp" alt="The pot" width="190" />
  <img src="static/media/league.webp" alt="The League and its awards" width="190" />
</p>
<p align="center"><a href="static/media/tour.mp4">▶ Watch the 20-second tour</a></p>

> **Status:** getting ready for a first release (`v2` branch). The previous Astro version is tagged `v1-astro`.

## Features

- **The cup**: a single or a double in one tap, milk as its own, with a pour and latte art.
- **The shelf**: each bag of beans or milk is split by what each person actually used; rate it and add tasting notes.
- **The pot**: top up by PayPal or however your group agrees; one person confirms. Balances come from the full history.
- **League**, several groups per person, light and dark themes.

## Run your own

Create a free [Supabase](https://supabase.com) project, apply the database setup, then:

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/HugoHakem/split-shot)

About twenty minutes with the [step-by-step guide](https://hugohakem.github.io/split-shot/self-hosting/). Any static host works too.

## Documentation

**[hugohakem.github.io/split-shot](https://hugohakem.github.io/split-shot/)**: [run your own](https://hugohakem.github.io/split-shot/self-hosting/), [configuration](https://hugohakem.github.io/split-shot/configuration/), [upgrading](https://hugohakem.github.io/split-shot/upgrading/), [how it's built](https://hugohakem.github.io/split-shot/architecture/) and [contributing](https://hugohakem.github.io/split-shot/contributing/) (local setup and commands). For people using the app, there's a Guide inside it (`/guide`).

## License

Copyright © 2026 Hugo Hakem. The code is free software under the [AGPL-3.0](LICENSE): you may use, change and share it, even for a fee, but if you run a modified version that others use, you must offer them its source.

### Name and visuals

The AGPL covers the code, not the brand. The **Split Shot** name, wordmark, app icon, opening drawings and latte art are reserved (all rights reserved; no trademark rights granted, AGPL section 7e).

- **Fine without asking:** running Split Shot, as it is or modified, for your own group, and saying your app is based on it, with a link here.
- **Rename and redraw:** if you offer a modified version beyond your own group, or use it commercially, give it another name and replace the wordmark, icon, opening drawings and latte art.
- **Anything else:** [open an issue](https://github.com/HugoHakem/split-shot/issues) to ask.
