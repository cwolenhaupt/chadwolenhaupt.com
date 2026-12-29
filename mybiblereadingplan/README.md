# My Bible Reading Plan

An installable, offline-first PWA for the Stonebridge 2027 M’Cheyne Bible Reading Plan.

## Local verification

```bash
npm test
cd ..
python3 -m http.server 4173
```

Open `http://127.0.0.1:4173/mybiblereadingplan/`.

## Product rules

- The plan runs from January 1 through December 31, 2027.
- A completed day counts toward completion regardless of when it is completed.
- A missed day is a past plan date that is not complete. Completing it later removes it from missed.
- Today and future days never count as missed.
- The app works without an account and stores progress locally first.
- Cloud backup, cross-device sync, and scheduled Web Push remain optional.

## Data provenance

The 365 assignments were extracted from the Stonebridge 2027 Bible Reading Plan PDF and validated for one entry per calendar day and four reading groups per entry.

Source: https://static1.squarespace.com/static/66b39687bf13723aab113ed4/t/6b310cd99b630c079933bd44/1798376665937/Stonebridge+2027+Bible+Reading+Plan.pdf

Source PDF SHA-256: `09dee9087dabab35a22acfb2702c5405f98d23ee3427362a1d5ebf8ce04d38f6`

The source PDF itself is intentionally not copied into the published site.

## Publication boundary

The app is being developed on `feature/my-bible-reading-plan`. Publishing requires Chad’s explicit approval before any push or merge affecting the live GitHub Pages site.
