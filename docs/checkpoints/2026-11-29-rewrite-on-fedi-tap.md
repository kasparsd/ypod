# Checkpoint: ypod rebuilt on FediTap's architecture (2026-11-29)

Evidence for the rewrite from a single-file static app (`app.js`, 3 commits) to the Svelte 5 app with sources, a relay and a Shortcut.

## Checked

- `npm run validate` (Biome, svelte-check with warnings as errors, Vitest, build, static checks): passes. 45 unit tests cover link parsing, the store, the Invidious pool and failover, the relay client, server detection, and the relay server itself with a fake yt-dlp and a fake upstream (ranges, signatures, token, CORS, input validation).
- `npm run e2e` (Playwright, Chromium): 21 tests pass. The `normal` project covers loading and playing a video, a shared `?url=` link (not played, address cleaned, `t=` honoured), an Android `text` share, a non-YouTube link, a playlist and queue, a channel, Play next and Add to queue, speed, a failing stream asked for again, resume after reload, failover between public servers, all servers down, connecting a relay (wrong token, right token, reload), an unsupported address, an unreachable one, a bad one, a named Invidious server, and a relay whose token stopped working. The `built` project runs the production build under its CSP and checks the browser reports no violation, with audio from a relay on this device.
- Light and dark screenshots of the start, loaded, playing, sources and error screens were looked at in Chromium at 390 px, after the interface moved to FediTap's monochrome system (outlines, inverted primary, no side borders).

## UX, UI and accessibility review

An independent review ([research/ux-review-2026-11-29.md](../research/ux-review-2026-11-29.md)) found six major and a long list of smaller problems. The major ones, and most of the minor ones, are fixed and covered by tests (`e2e/normal/a11y.spec.js`, `src/lib/url.test.js`): The follow-up decisions (queue trimming, offline start, platform-specific sharing notes, text size and contrast, a native speed picker) are built and tested too: 41 end-to-end tests and 48 unit tests pass, including a built-page test that reloads the installed app offline and one that checks the worker keeps no audio.

## Not checked

- The relay against real YouTube, and its Docker image (not built).
- The Shortcut: it was not compiled or signed (needs a Mac).
- A real iPhone or the iOS Simulator: lock-screen playback, auto-advance while locked, Safari's reported duration.
- Screen readers.

See the [roadmap](../roadmap.md) for who does what next.

## Follow-up: an independent product and architecture review (2026-11-29)

Two reviews were run on the product as built ([product](../research/ypod-product-review-2026-11-29.md), [architecture](../research/ypod-architecture-review-2026-11-29.md)). The architecture review reproduced a blocker in Chrome: **Add to queue and Play next silenced the track that was playing**, while the player still showed "playing". It is fixed test-first: the end-to-end test that reproduces it failed on the old code and passes now, with tests for the finished-queue case and for "Try again" after the queue is edited. The other findings (overlapping requests, failover marking servers bad on a Cancel or a deleted video, the retry counter, the relay's Docker updater and request limits, the shared origin, no unit tests for the player) are listed in the architecture report and not fixed yet.

A live run of the real app against the built-in free server, from a cloud sandbox, could not load any video, playlist or channel: the server answers its stats endpoint and refuses everything else. Whether it works from a home connection is not known; the owner's own device test found playback works.

## Follow-up: failover, honest first run, prefetch

Built test-first after the architecture and product reviews: a Cancel or a deleted video no longer marks the free servers bad (confirmed bugs in the architecture review), a request tries at most four servers, overlapping requests no longer end each other's busy state, a source's health is a real video lookup, the start screen says what the app needs, an all-servers-down error leads with a relay, and the next track is looked up while this one plays. 55 end-to-end and 53 unit tests pass. Still open from the architecture review: the relay's Docker updater and request limits, yt-dlp error codes, unit tests for the player, the shared origin, and the store keeping unknown fields.
