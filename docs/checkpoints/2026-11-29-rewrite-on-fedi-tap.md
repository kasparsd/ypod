# Checkpoint: ypod rebuilt on FediTap's architecture (2026-11-29)

Evidence for the rewrite from a single-file static app (`app.js`, 3 commits) to the Svelte 5 app with sources, a relay and a Shortcut.

## Checked

- `npm run validate` (Biome, svelte-check with warnings as errors, Vitest, build, static checks): passes. 45 unit tests cover link parsing, the store, the Invidious pool and failover, the relay client, server detection, and the relay server itself with a fake yt-dlp and a fake upstream (ranges, signatures, token, CORS, input validation).
- `npm run e2e` (Playwright, Chromium): 21 tests pass. The `normal` project covers loading and playing a video, a shared `?url=` link (not played, address cleaned, `t=` honoured), an Android `text` share, a non-YouTube link, a playlist and queue, a channel, Play next and Add to queue, speed, a failing stream asked for again, resume after reload, failover between public servers, all servers down, connecting a relay (wrong token, right token, reload), an unsupported address, an unreachable one, a bad one, a named Invidious server, and a relay whose token stopped working. The `built` project runs the production build under its CSP and checks the browser reports no violation, with audio from a relay on this device.
- Light and dark screenshots of the start, loaded, playing, sources and error screens were looked at in Chromium at 390 px, after the interface moved to FediTap's monochrome system (outlines, inverted primary, no side borders).

## UX, UI and accessibility review

An independent review ([research/ux-review-2026-11-29.md](../research/ux-review-2026-11-29.md)) found six major and a long list of smaller problems. The major ones, and most of the minor ones, are fixed and covered by tests (`e2e/normal/a11y.spec.js`, `src/lib/url.test.js`): The follow-up decisions (queue trimming, offline start, platform-specific sharing notes, text size and contrast, a native speed picker) are built and tested too: 36 end-to-end tests and 47 unit tests pass, including a built-page test that reloads the installed app offline and one that checks the worker keeps no audio.

## Not checked

- The relay against real YouTube, and its Docker image (not built).
- The Shortcut: it was not compiled or signed (needs a Mac).
- A real iPhone or the iOS Simulator: lock-screen playback, auto-advance while locked, Safari's reported duration.
- Screen readers.

See the [roadmap](../roadmap.md) for who does what next.
