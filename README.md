# Little Drummer Boy Risk Assessor

A location-aware estimate of how likely you are to be knocked out of the
[Little Drummer Boy Challenge](https://en.wikipedia.org/wiki/Little_Drummer_Boy_Challenge):
hear any version of the song between Black Friday and the deadline and you are out.

## What it does

- Pulls every mapped shop, restaurant, café, bar, gym, church and Christmas market around you from
  OpenStreetMap (Overpass API) and maps them by per-visit knockout risk.
- Combines that with how you plan to spend the rest of the season: store hours, Christmas radio,
  other people's playlists, holiday TV, services and concerts.
- Runs a survival model with Monte Carlo uncertainty and reports a probability, an 80% range, a
  day-by-day curve and which source is most likely to get you.
- Shares a link that carries the whole profile, so the family can compare.

## The model

Each source of music contributes a hazard; hazards add over the remaining days:

```
P(out) = 1 - exp(-Σ hazard)
hazard(venue) = hours × songs/hour × holiday share of the venue's music × LDB share of holiday songs
hazard(radio) = hours × songs/hour × LDB share of spins
```

Every parameter has a median, a 90% range, a grade (measured, derived or assumed) and a source,
all in [`src/params.ts`](src/params.ts) and shown on the page under "How this works". Anchors:

| Input | Value | Source |
| --- | --- | --- |
| Songs per hour on all-Christmas radio | 12.4 | 1,510 songs in 122 hours of WLTW |
| LDB share of Christmas-radio spins | ~0.9% | FiveThirtyEight rank #23, top 53 songs = 90% of spins, Zipf fit |
| Holiday share of in-store music | 25–100% by venue | PlayNetwork, Macy's |
| Time spent shopping | 0.31 h/day | American Time Use Survey 2024 |
| Field benchmark | 72–76% of players knocked out | Official site's results, 2015–2016 |

For the Typical US profile over a full season the model gives about 80% (80% range 63–96%), against
the 72–76% self-reported on the official site. The assumed parameters were chosen with that
benchmark in view, so it is a sanity check rather than an independent validation.

Weak spots, stated plainly: nobody publishes which businesses play which songs, so venue type is a
proxy; country multipliers outside the US are judgment; OpenStreetMap coverage is uneven.

## Develop

```
npm install
npm run dev
npm test
npm run build
```

TypeScript, Vite, Leaflet, no framework. The model (`src/model.ts`, `src/season.ts`, `src/osm.ts`)
is pure functions covered by `tests/model.test.ts`.

## Deploy

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every push to `main`.
One-time setup: repository Settings → Pages → Source: **GitHub Actions**.

Location lookups go straight from the visitor's browser to OpenStreetMap services (Overpass,
Nominatim, tile server). Nothing is stored or sent anywhere else.
