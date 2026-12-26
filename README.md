# Wildan Beckham S - Portfolio

Personal portfolio built with Next.js (static export) for Netlify.

## Stack

- Next.js App Router
- Tailwind CSS v4
- Motion
- Phosphor Icons

## Develop

```bash
npm install
npm run dev
```

## Build (static)

```bash
npm run build
```

Output folder: `out/` (configured in `netlify.toml`).

## Content

Edit static data in `src/data/content.ts`.

Place your CV at `public/cv.pdf` for the download link.

## The world

The portfolio is a small 3D game (three.js) with two maps: a haunted swamp and a meadow full of knights.

- Side quests, small talk and everything else people say live in `src/data/quests.ts`. The keepsakes take their facts from `content.ts`.
- People are sculpted in code and baked ahead of time. `scripts/people/cast/<name>.mjs` is the recipe, `public/people/<name>.clay` is what the game loads. After changing a recipe, run `node scripts/people/bake.mjs <name>`. More in `scripts/people/README.md`.
- Sound is made in the browser (`src/components/sound/`), so there are no audio files. It starts switched off.

## Checks

Serve `out/` on port 4173, with Playwright installed or its folder in `PLAYWRIGHT_PATH`:

```bash
node scripts/check-browser.mjs   # the world, the portfolio in it, the interface
node scripts/check-quests.mjs    # plays every side quest from start to end
```

`--part name` runs a single part. `PORTFOLIO_URL` points to another address, such as the dev server.
