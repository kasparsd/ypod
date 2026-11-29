<!-- Planning input, not canonical: an independent architecture review of ypod written by a separate agent on 2026-11-29. Findings fixed since are noted in docs/checkpoints/. Decisions live in docs/roadmap.md and docs/development.md. -->

# ypod architecture review (lead architect, read-only)

Scope: whole codebase on branch `claude/ecstatic-johnson-17pm41` (HEAD a18d562 = PR #2 on top of main's rebuild). Baseline I ran: `npx vitest run` 48/48 pass, `npx biome check .` clean. Everything marked "confirmed" was reproduced by me against a scratchpad copy of the repo (dev server on :8700-8704, real Chrome 158, plus node scripts importing the repo's modules). Nothing in /home/user/ypod was edited.

---

## (a) Executive summary

1. **Verdict: the architecture is sound and can carry the product for a year; the player is not yet safe to rely on, and the relay has never met real YouTube. Do not announce or depend on it as is.**
2. **Blocker (confirmed in Chrome):** "Add to queue" and "Play next" silence whatever is playing. `playTarget` calls `unlock()` before checking the mode, so the current track is swapped for `silent.wav`, the dock still shows "playing", and the queue never advances (`src/state.svelte.js:274`). The e2e test for this feature never asserts audio continues.
3. Four more confirmed player/failover bugs: overlapping `runTask`s show a false "No server could play this" and clear busy/slow state (M1); user Cancel and one deleted video mark the whole public pool bad (M2); "Try again" replays the wrong item after the queue was edited (M3); `retried` is never reset on skip/previous, so a transient failure after an earlier failure gets no retry (M4).
4. `state.svelte.js` (729 lines) holds six responsibilities and has zero unit tests, because it reaches `document.getElementById("audio")` directly. Every bug above lives in it, and the e2e suite cannot reach these races. This is the highest-leverage fix: inject the audio element and backend, split into 3-4 files, test the transitions in Vitest.
5. The backend seam is real but leaks in three places (`addSource` and `makeSource` special-case `relay`, `SourcesSheet` hardcodes the token field, `checkSource` knows `source.pool`). A new backend would still need edits outside `src/lib/`, contrary to AGENTS.md.
6. The relay is the sharpest edge and is mostly well built (HMAC over id.exp, constant-time token compare, `--` before URLs, strict id patterns, origin allowlist, same-origin audioUrl check on the page). Its real weaknesses are operational: the Docker image cannot update yt-dlp (non-root user, root-owned binary, so the "updates on every start" claim in docs/relay.md is false as built), signed URLs can force unlimited yt-dlp respawns (confirmed), and there is no concurrency cap or in-flight coalescing. The one residential IP is the single point of failure.
7. The page's security posture is good for a static site (strict CSP, Trusted Types, no `{@html}`, text-only rendering of remote strings). Gaps: the relay token lives in localStorage on the shared `kasparsd.github.io` origin (known, "decided", must be fixed before announcing), and the Invidious `audioUrl` is passed to `<audio>` unchecked, where the relay path validates it.
8. Data and evolution: the "greenfield, no migrations" stance is fine today, but `store.load()` drops unknown fields and never reads `v`, so a stale shell (the service worker serves one offline) will silently delete newer data. A 10-line change closes this.
9. CI/CD: the deploy is gated by `validate` only; the 42 e2e tests (the only guard on the player) do not gate Pages, and a bad deploy reaches installed phones at once because the service worker is network-first. Gate deploy on e2e and write a rollback line.
10. PR #2 is sound (see section 7), with two nits. Merge it. Fix the blocker first on its own PR, because every release goes live on push.

---

## (b) Findings, ranked

Legend: "confirmed" = reproduced by running code; "by reading" = reasoned from the source.

### Blockers

**B1. Add to queue / Play next stops the current track (player, confirmed in Chrome)**
- Evidence: `src/state.svelte.js:270-298`. `unlock()` at line 274 runs for every mode; line 324-328 sets `el.src = silent.wav` and plays it. Only the `mode === "now"` branch (277-286) then starts a real item. The `next`/`end` branch (287-298) never restores the audio. The e2e test at `e2e/normal/play.spec.js:153-167` checks the queue count and status text, not the audio.
- Reproduction (`scratchpad/t1.mjs`): play song A to 1.0 s, load song B, click Add to queue. Result: `src` is `localhost:8700/silent.wav`, `paused: true`, `currentTime 0.1`, and the dock still has `data-playing=true`. It stays that way indefinitely.
- Scenario: any user who queues a second link while listening loses the audio and gets a UI that claims it is playing. It also desyncs `app.playing` from the element.
- Fix (S): call `unlock()` only inside the branch that starts playback (`mode === "now" || queue empty`). Add an e2e assertion `audioState().src` still contains `/media/` and `time` keeps increasing after enqueue, and a unit test once the player is injectable (D1). Also treat a finished queue as empty (see m2).

### Major

**M1. Overlapping `runTask`s corrupt each other (state, confirmed)**
- Evidence: `src/state.svelte.js:80-103`. A second `runTask` aborts the first and replaces `controller`. The first task's `catch` then checks `controller?.signal.aborted`, which now refers to the new, un-aborted controller, so it reports a real Problem instead of "Cancelled". Its `finally` runs `setRequestSignal(null)`, `app.busy = false` and `clearTimeout(slowTimer)` while the second task is still running. The UI offers the overlap: `App.svelte:289-293` ("More from" while playing) is not disabled while `app.busy`.
- Reproduction (`scratchpad/t2.mjs`, test B): something playing, load a slow link, tap "More from". The alert shows "No server could play this ... Failed to fetch" and the pulse (`app.busy`) is gone while the second request is in flight; the second task later completes.
- Fix (S): capture `const mine = controller` inside `runTask` and use `mine.signal.aborted`; in `finally` only reset shared state `if (controller === mine)`. Better (M): D2, an explicit `signal` per call, no module global.

**M2. Failover poisons the pool (invidious, confirmed)**
- Evidence: `src/lib/invidious/index.js:442-452`. Any exception from `getJson` marks the server bad, including (a) the user's own abort (`http.js:220-222` wraps `AbortError` as `unreachable`, so the loop continues and marks every remaining server bad) and (b) a video-level answer (404 "Video unavailable", `json.error`), which says nothing about the server.
- Reproduction: `scratchpad/t3.mjs` (user Cancel after the slow notice): `localStorage.ypod.bad` now holds every pool server, including the one that was healthy. `scratchpad/t4.mjs`: one deleted video marks all 4 servers bad (4 requests made) and the user sees "Free public servers go offline often", the wrong diagnosis.
- Scenario: one private video or one Cancel tap degrades server ordering for 10 minutes (the `good` preference is lost because `good` is also marked bad). Separately, there is no cap on attempts: N servers at 12 s each is sequential, so a bad pool means minutes of "Loading...".
- Fix (M): in `getJson` rethrow aborts as-is; in `api()` `if (signal.aborted) throw`, and classify: 404/410/`json.error` with a 2xx or video-specific code means "the video is gone" (throw `noAudio`/new `videoUnavailable`, no `markBad`); only network errors, 5xx, 429 and bot-check text mark bad. Cap at 3-4 servers per request and hedge (start the next after 4 s) rather than serial 12 s timeouts.

**M3. "Try again" restarts the wrong item after queue edits (state, confirmed)**
- Evidence: `src/state.svelte.js:381-384`. The closure captures the old index `i`; `removeFromQueue` (456-462) shifts `app.idx` but not the closure.
- Reproduction (`scratchpad/t2.mjs`, test A): 3-item playlist, block the pool, press Next (problem, idx 1 = "Second song"), remove item 0 (idx becomes 0), unblock, Try again. The player starts "Third song". Expected: "Second song".
- Fix (S): `again = () => { unlock(); startIndex(app.idx, start, true); }` (and it must be guarded for an empty queue).

**M4. `retried` is reset only by a `playing` event (state, confirmed)**
- Evidence: `src/state.svelte.js:535` (the only reset besides `playTarget`/`continueListening` at 280/682). `next`, `previous`, `playAt` and `startIndex(i)` never reset it. The `error` handler (566-597) does `retried++ < RETRIES`.
- Reproduction (`scratchpad/t7.mjs`): make item 1 fail permanently, then Next to item 2 with exactly one transient media failure. Only 1 resolve is made (no retry) and the item stays dead, although one retry would succeed.
- Related: because `playing` resets the counter, a stream that plays 1 s and dies again loops forever, with an immediate re-resolve and no backoff (by reading).
- Fix (S): reset `retried = 0` in `startIndex` when `!fromError`; count failures per item, with a short backoff (1 s, 3 s) and a lower reset: only after N seconds of continuous play.

**M5. The Docker image cannot update yt-dlp, and yt-dlp is the dominant production failure (relay, by reading)**
- Evidence: `tools/relay/Dockerfile:329` downloads `latest` as root, mode 755 root-owned in `/usr/local/bin`; line 334 switches to `USER node`; `entrypoint.sh:3` runs `yt-dlp -U ... || true`. A non-root user cannot replace a root-owned binary, so the update silently fails on every start. docs/relay.md:14 says "updates it on every start", and roadmap.md:6 admits the image was never built.
- Scenario: YouTube changes, yt-dlp breaks, `docker compose up -d` after a month does nothing, and the user sees "502 ... yt-dlp" with no hint of the cause.
- Fix (S-M): install yt-dlp to a node-writable path (`/home/node/.local/bin`, `chown node`) or run the entrypoint's update as root before `exec su-exec node`, or `pip install -U yt-dlp` into a venv at start. Also: print `yt-dlp --version` at start; put `ytdlp: "<version>"` in `/v1/check`; return a structured `{error, code: "extractor"}` on yt-dlp failures so the page can say "your relay's yt-dlp is outdated" (today the page shows a generic server error). Whether current yt-dlp also needs `--js-runtimes` for YouTube is something I recall but did not verify (see d); the only way to know is to run it for real.

**M6. A signed audio URL can make the relay respawn yt-dlp without limit; no concurrency control (relay, confirmed for 416)**
- Evidence: `server.js:214-219`: `if (!first.ok) { meta = await info(id, true); ...}`. Any non-2xx upstream answer, including a legitimate 416 for an out-of-range request, forces a fresh yt-dlp run (`info(..., true)`). `info()` (134-149) has no in-flight de-duplication and there is no semaphore.
- Reproduction (`scratchpad/t5.mjs`): 5 requests with `Range: bytes=<past end>-` to one signed URL: yt-dlp calls went from 1 to 6, one per request, with no token needed. A signed URL is valid for 6 h (`SIGNED_FOR`) while the info cache lives 20 min (`INFO_TTL`), so a normal long listen also respawns yt-dlp every 20 minutes, with a multi-second stall on whichever Range request lands first; two parallel cold requests (Safari does this) spawn two runs.
- Scenario: the relay's single residential IP gets rate-limited or flagged by YouTube because someone (or a buggy client, or a leaked URL) hammers the audio route; the whole product then fails for its only user.
- Fix (M): (1) retry with fresh info only on 403/404/410 from upstream (stale URL), never 416; (2) coalesce concurrent `info()` calls per id (`Map<id, Promise>`); (3) a global semaphore (2 concurrent yt-dlp) plus a minimum interval per id for forced refresh (e.g. 30 s); (4) set `INFO_TTL` close to the stream URL's own `expire` parameter (read it from `format.url`), not 20 min; (5) a per-URL/IP request budget on `/v1/audio` as a cheap guard.

**M7. The relay token and the page share an origin with every other `kasparsd.github.io` project (page, by reading; acknowledged)**
- Evidence: `store.js` keeps `sources[].token` in localStorage key `ypod`; docs/relay.md Security and roadmap.md "A dedicated origin". Note the relay's CORS allowlist is that same shared origin (`YPOD_ORIGINS` default `https://kasparsd.github.io`), so it does not protect against a sibling page either.
- Scenario: XSS in any sibling project (or FediTap if hosted there) reads the token and calls the relay, or rewrites `ypod.sources`/`selected` to point at an attacker "relay" that then receives every video id and the token on the next health check.
- Fix (S for code, owner for domain): the roadmap already decides this correctly: custom domain before announcement, FediTap too. Treat as a hard gate for any announcement. Until then do not store a token you care about; a relay on a dedicated token is a cheap blast-radius limit.

**M8. Invidious `audioUrl` is passed to `<audio>` unchecked (page, by reading)**
- Evidence: `invidious/index.js:482-491` (`audioUrl: format.url`) versus `relay/index.js:309-312`, which requires same-origin. CSP `media-src 'self' https: blob: http://localhost:* http://127.0.0.1:*` (`vite.config.js:114`) accepts any https host and any loopback port.
- What an untrusted pool server can do: make the page request any https URL (an IP/UA beacon to a third party, or a huge download on mobile data) or issue a GET to a local service on `http://localhost:<any>` (page-initiated CSRF-style GET; browsers' local-network protections may or may not stop it). It cannot run code, and titles/authors are rendered as text (checked: no `{@html}`, `document.title`/MediaMetadata are strings).
- Acceptable under the CSP? As a design, only if a decision is made explicitly; today it is an asymmetry, not a decision.
- Fix (S): `const u = new URL(format.url, base); if (u.protocol !== "https:" || (u.origin !== new URL(base).origin && !/\.googlevideo\.com$/u.test(u.hostname))) throw noAudio();`. For `local=true` the URL is on the instance itself; confirm with a real instance first (see d).

**M9. The player has no unit tests, so races ship (testing)**
- Evidence: `src/state.svelte.js` is imported by no `*.test.js`. 48 unit tests cover `lib/` and the relay; the player state machine (startIndex, error retry, ended, previous/next, runTask cancellation, source change mid-play) is covered only by e2e with fixed 8 s tones and a mock that fails whole requests. B1 and M1-M4 all passed 42 e2e tests.
- Fix (M): D1.

**M10. Auto-advance while locked depends on a network round trip (product/architecture, by reading; not testable here)**
- Evidence: `ended` handler (560-565) -> `startIndex` -> `backend.resolve` -> `begin` (330-404), with the page possibly suspended on iOS between `ended` and the response. The roadmap lists "prefetch next" as not built and "auto-advance while locked" as untested on a real iPhone.
- Fix (M): D4. With the relay, the cheapest fix is additive on API 1: `/v1/list` items carry signed `audioUrl` + `expires` (signing needs no yt-dlp; the audio route already resolves lazily in `info()`), so the page has a fresh `item.resolved` for every list item and `fresh()` (audio-url.js:269) already honours it. For Invidious, prefetch the next item on `playing` and store into `item.resolved`.

### Minor

**m1. Leaked `loadedmetadata` listener can seek the wrong track (by reading).** `begin()` (394-404) removes `onMeta` only when a non-silent `loadedmetadata` fires. If a stream errors before metadata (expired URL, 403), the listener stays and fires on the next load: `el.currentTime = <old start>` on an unrelated item. Fix (S): use `{ once: true }` guarded by a token, or remove the previous listener at the top of `begin`.

**m2. Finished-queue edge cases (by reading).** After "Finished", the queue stays in memory (`finished = true`, idx at the last item; docs/development.md says it "forgets the queue", but only the saved copy). Consequences: TargetCard still offers Play next / Add to queue and they do nothing audible (or, per B1, play silence); Play replays the last item but `saveSession` is blocked by `finished` (line 258) so progress is not saved; Next at the end does not reset the last item's saved position. Fix (S): on finish, clear `app.queue`/`app.idx` or treat `finished` as empty in `playTarget`; clear `finished` in `togglePlay`.

**m3. Stale audio saves a wrong position (by reading).** `next()` (443) does not silence the old track while the new item resolves (`app.idx` is already updated at line 346); `timeupdate` -> `saveSession` (519-527, 256-267) then writes `savePosition(newItem.id, oldTrack.currentTime)` and the UI shows the old track's elapsed under the new title. Only matters if the tab dies in the window. Fix (S): pause the element when starting a new index, or compare `el.src` to the item's `resolved.audioUrl` before saving.

**m4. Local-file object URLs are never revoked (by reading).** `playFiles` (301-322) calls `URL.createObjectURL` per file; nothing revokes them when the queue is replaced, finishes or the item is removed. Memory held until page unload; on iOS, picked files may be copied to temp storage. Fix (S): revoke on replace/finish/remove.

**m5. Store: unknown fields dropped, `v` unread, lock without substance (by reading).** `store.js:140-155` rebuilds from a whitelist and sets `v: 1` unconditionally; a stale tab or stale shell rewriting `ypod` deletes any future field. `update()` (161-169) takes a Web Lock, but `fn(load())` + `write` is already synchronous, so the lock adds nothing beyond what the browser's storage mutex gives, and `updateNow()` (172-176, used for health marks) skips it anyway. The `storage` listener (709-714) refreshes only sources and selected. `saveSession` rewrites the whole queue (up to 200 items) every 5 s (state:523). Fix (S): keep `...raw`, read `v`, refuse to write when `raw.v > 1`; write the session only when the queue or idx changes.

**m6. Seam leaks and ignored protocol hints (by reading).** `state.svelte.js:618-622` (`source.type === "relay"`, token required, `backend.health` before saving), `sources.js:68` (`makeSource` adds `token` for relay), `SourcesSheet.svelte:56,158,185` (`found.type === "relay"`), `state.svelte.js:654` (`source.pool`), `store.js:119-124` (`isSource` hardcodes both types). The relay already advertises `"auth": "bearer"` in `/ypod.json` and the page ignores it. Fix (S-M): put `auth` (`"none"|"bearer"`) on the `found` object and let the backend own `connect(found, token)`; `state` and the sheet branch on `found.auth`.

**m7. Relay protocol/API edges (relay, by reading unless stated).**
- A relay with `api: 2` yields "That address isn't a ypod relay or an Invidious server" (`relay/index.js:354`, `sources.js:58`): wrong message for the real situation (needs an update); old saved relays are never re-probed, and `/v1/check` carries no version. Add `"min"`/`"api"` handling and a dedicated Problem.
- Inverted range `Range: bytes=100-50`: `Content-Length: -49` goes on the wire and undici rejects the response (confirmed, `scratchpad/t5.mjs`); suffix ranges (`bytes=-500`) return 416 (`server.js:197`). Validate `end >= start`, support suffix.
- `streamUrl` from yt-dlp is fetched with no host check and `fetch` follows redirects (`server.js:208`). Not exploitable today (the page-supplied value is an 11-char id on a fixed youtube.com URL), but cheap defence in depth: require `https:` and `*.googlevideo.com`/`*.youtube.com`, and `redirect: "manual"`.
- Token: min length 16 only (`server.js:99`); no auth-failure throttling; no `Retry-After`. Fine behind Tailscale; document, or require >= 32 hex chars.
- `x-forwarded-proto` and `Host` are trusted (`server.js:79-84`) but only to build `audioUrl` for an already-authorised caller, and the page's same-origin check makes a wrong value fail closed with an obscure message ("relay named an audio address on another origin", `relay/index.js:311`). Say "set YPOD_PUBLIC_URL" in the Problem steps.
- Live/HLS streams (manifest URL) produce "upstream gave no size" (502): say so explicitly. No `HEAD` support (405).
- `yt-dlp` error text (first `ERROR` line, 300 chars) is returned to the caller: fine for an authenticated caller; not for `/v1/audio`, where it is behind only a signature (the 502 JSON at `server.js:224`); keep but do not echo stderr there.

**m8. Service worker (by reading).** `public/sw.js:85` network-first with no timeout: on lie-fi the shell waits the full network timeout before falling back to the cache, so "opens offline" only holds when truly offline. `CACHE = "ypod-shell-1"` is constant and `sw.js` bytes never change, so the SW never re-installs; precache is the first release only and `/assets/` entries from old releases are never evicted. There is no kill switch: if a bad `sw.js` ever ships it cannot be superseded safely. Cross-origin and Range/audio handling is correct (lines 71-74), the scope is `/ypod/`, and cache poisoning would need same-origin write access. Fix (S): `Promise.race([fetch(request), timeout(4000)])` then cache; derive `CACHE` from a build hash (Vite `define`), evict old `/assets/` keys on activate, document a one-line unregister `sw.js`.

**m9. CSP details (by reading).** `connect-src https:` and `media-src https:` are broad but necessary given arbitrary user-added relays; loopback ports are wildcarded (`vite.config.js:104`). The meta tag is injected `head-prepend` before `<meta charset>` (dist/index.html:3-5): the CSP string is ~640 bytes today; the encoding declaration must land in the first 1024 bytes, so any growth of the policy risks it. Fix (S): move the charset meta first (`order: "pre"` + `head-prepend` in the right order, or inject before `viewport` after `charset`). `frame-ancestors` is impossible in a meta tag; the `framed()` check (`lib/frame.js`) is a reasonable substitute for a page with no state-changing taps (ypod has none, so the clickjacking concern in its comment is inherited from FediTap and mostly moot here).

**m10. Tooling checks are regex-bound (by reading).** `check.js:319` assumes Vite's attribute order and quoting for the CSP meta; `check.js:345` and `sw.js:48` both parse `index.html` with `(href|src)="..."`; both would silently miss assets if Vite changed output (the built e2e offline test is the backstop). `.svelte` files are not covered by Biome (`biome.json` includes only `src/**/*.js`), so the `innerHTML` grit ban does not apply to components; Trusted Types blocks it at runtime and `check.js:370` bans `{@html}`, so the net risk is low. `check.js` does not assert `base-uri`, `object-src`, `connect-src` not being `*`, or scan `public/sw.js`/`tools/`. `store.clearAll` is dead. Fix (S): assert the remaining directives; parse the HTML with a tiny tag scanner shared by both.

**m11. CI/CD (by reading).** `pages.yml:579` runs `validate` only; `ci.yml` (with its own header comment) says e2e does not gate releases; deploy happens on every push to main; actions are pinned by tag, not SHA; CI e2e uses `retries: 1` (`playwright.config.js:617`), which will hide flaky races such as the ones above; `reuseExistingServer` locally is fine. No documented rollback (re-run an older Pages run, or revert), and the network-first SW means a bad build reaches installed phones on next open. Fix (S): `needs:` e2e in the Pages workflow for main (or run the same job in-line), write the rollback line in docs/development.md.

**m12. Docs and tests inconsistent with code (by reading).** docs/relay.md:14 (updates on every start) and development.md ("forgets the queue" on finish) overstate; the checkpoint says "45 unit tests" and later "48". The PR #2 e2e assertion is vacuous for Android (see section 7).

### Nits

- `url.js:317` channel patterns (`channel/UC[\w-]+`, `@[\w.-]+`) are unbounded while the relay accepts `UC` + 20-30 chars and handles <= 60 (`server.js:20`): over-length input gives the relay's generic 400.
- `invidious/index.js:390-395` `discover()` does not check `response.ok` or `Array.isArray`; works only because the catch swallows the TypeError. The directory host is interpolated unvalidated into `https://${host}`.
- Media Session `play`/`pause` handlers (`state.svelte.js:489-490`) return the `play()` promise unhandled.
- `TargetCard.svelte:19-21` focuses Play on every `app.target` change, including a `browseChannel` that completes while the user is typing elsewhere. Intended for a11y; acceptable.
- `playTarget` duplicates item mapping three times in `loadLink`; `video()` duplicates the `resolved` fields.
- Node 22 is the documented relay minimum, but the repo and Docker pin Node 24 (fine, but make `engines` for `tools/relay` explicit).

---

## Reliability and failure semantics (summary of what the code does today)

- Failover: `serverOrder` (invidious:426-437) puts non-bad first with `good` preferred, then bad ones, then excluded ones last, never dropping anything, so a lone server is retried. Correct in isolation; undermined by M2 (everything gets marked bad too easily) and by serial 12 s timeouts with no attempt cap.
- Abort: `requestSignal` reads the module global `active` (`signal.js:240-251`), set by `runTask`. Consequences: playback's own `backend.resolve` (not in a task) silently inherits the cancel signal of whichever read-only task is running, so Cancel on a link load can abort a track's re-resolve (by reading), and the clobbering in M1.
- Expiry: relay URLs carry `expires` (6 h); Invidious reads `expire` or guesses 5 h (`audio-url.js`); `fresh()` requires 2 more minutes. OK. The relay's 6 h signed URL outlives the 20 min info cache (M6).
- Offline: `loadLink` checks `navigator.onLine` (state:132), the SW serves the shell, `asProblem` maps to "You're offline". There is no stall watchdog: `waiting` sets "Buffering..." forever (state:543-548) and no `online`/`stalled` handler.
- yt-dlp breaking: the relay returns 502 with yt-dlp's first ERROR line; the page shows "The server had a problem (502)" with settings button and the detail tucked in a collapsed element. Nothing says "update yt-dlp". Add a code and version (M5).

## Data and evolution

- Persisted keys: `ypod` (settings and token), `ypod-pos` (<= 300 entries), `ypod-session`. Reads never throw (good, tested). `v:1` is written but never read; no migration hook (AGENTS.md says no migrations, which is acceptable until anyone else has installed it).
- Multi-tab: see m5. Two tabs playing at once is not coordinated (each writes the session every 5 s; last write wins); acceptable for a single-user phone app.
- Relay API versioning: additive within `/v1`, `api: 1` integer, page requires an exact match. Old page and new relay: works if additive. New page and old relay: fine until a feature depends on a new field; no capability flags exist. Add `features: []` or the `ytdlp`/`min` field now, while it is free.
- Adding "feed": a `/v1/feed` route is natural (relay fetches the RSS); it hurts in `invidious` having no equivalent (the backend interface assumes every backend can do everything, so add optional `capabilities`), and in `loadLink`'s kind switch (state:164-198), which should dispatch on `parsed.kind` through the backend, not inline.
- Adding "prefetch next": hurts exactly where the globals are: `playToken`, `failed`, `retried`, `runTask`'s signal, and index-based queue items. Key everything by item id/object, never by index (M3 is the same flaw), and give prefetch its own abort signal.

## Testing and CI: what the suites prove

- 48 unit tests: strong on `url.js`, `store.js`, backend contracts with fake fetch, the relay with fake yt-dlp and fake upstream (ranges, signatures, token, CORS, input validation). Gaps: `state.svelte.js` (0 tests), `sw.js` (covered only by two built e2e tests), relay concurrent Range and 416/refresh behaviour, yt-dlp output shape drift (the fake returns what the code expects), abort semantics, inverted/suffix ranges.
- 42 e2e: good coverage of UI flows and a11y, and a real production-CSP run that fails on any violation (excellent). They prove "happy path plus single failures work with 8-second WAVs from a mock". They do not prove queue-while-playing, post-error skipping, overlapping tasks or editing during failure (all four bugs pass them), and the mock Invidious ignores `local=true`, returns a media URL on its own origin, never returns 429/bot-check pages, and serves WAV rather than AAC-in-MP4 (the iOS-specific constraint). Mock fidelity is adequate for plumbing and weak for failover.
- Flakiness risks: fixed `waitForPlaying` timeouts (15 s), fixed ports (8461/8471 + offsets; `strictPort`), one worker because the mock keeps per-server state, `retries: 1` in CI masks real races, 150 ms mock delay in `normal`.
- Compared with FediTap: same shape (FediTap's `state.svelte.js` is 923 lines, with the same `signal.js`), so the M1-class race very likely exists there too (I compared only `signal.js`, byte-identical). FediTap's lib has more unit tests per module; ypod's `src/state.svelte.js` has the same gap.

## PR #2 verdict (see section 7)

---

## 7. PR #2: collapsed FAQ, `{#snippet}`, build-time `__SHORTCUT__`

**Sound. Merge, with two nits.**
- Snippet use is correct and idiomatic Svelte 5 (two `{#snippet}`s rendered in a UA-chosen order; no duplicated markup, no runtime cost). `{#if androidFirst}` could be a two-element array and `{#each}`, but the current form reads fine.
- `__SHORTCUT__` is a build-time constant from `existsSync("public/Play in ypod.shortcut")` (`vite.config.js:146`; it came with PR #1, the PR keeps it). That is the right granularity for a file that is committed with the build: no runtime fetch, no HEAD probe, no flash. Caveats: the dev server evaluates it once (restart after adding the file), and `svelte-check`/`jsconfig` have no declaration for the global (harmless: `checkJs` is false). If a unit test ever renders the component, `define` applies in Vitest too.
- UX trade-off, product-owner call, not an architecture issue: the Shortcut button for the primary platform (iPhone) is now one collapsed disclosure below the queue instead of a primary card. For an app whose headline flow is "share a link to ypod", that lowers discoverability of the one-tap path. A FAQ is a reasonable home for it only if the start screen also says it in one line (the page has "Paste a YouTube link, then tap Play").
- Nit 1: `e2e/normal/a11y.spec.js:229-232` asserts `toContainText(first === "apple" ? "Paste" : "")` on the Apple details even when it clicked the Android summary; for the Android-first phone the expectation is `""`, which is always true. Make it assert the Android text, and assert apple text separately.
- Nit 2: the same assertion expects "Paste", i.e. depends on the repository state ("no Shortcut file yet"). The day the owner commits the signed Shortcut (the first roadmap item), this e2e fails for a non-bug. Either accept both texts or set `__SHORTCUT__` explicitly in the test build.
- Component name `ShortcutCard` is now a Help section; rename to `Help.svelte` when convenient (docs/ux/components.md already calls it Help).

---

## (c) The five architecture decisions I would make now

**D1. Make the player a testable module, then fix B1/M1-M4 test-first (effort M).**
Split `state.svelte.js` along its real seams, keeping the single exported `app = $state(...)`:
- `player.svelte.js`: `createPlayer({ audio, resolve, store, now })` owning `playToken`, `retried`, `failed`, `finished`, silent unlock, begin/error/ended wiring, media session. The `<audio>` element and the backend are injected; Node already has `EventTarget`, so a 30-line fake element (`src`, `play()`, `pause()`, `currentTime`, `dispatchEvent`) lets Vitest drive events deterministically without jsdom.
- `queue.js` (pure functions over `{queue, idx}`: insert next, append, remove, clear, with the idx arithmetic) and unit-test it.
- `sources.svelte.js` (selected/sources/health, add/check/refresh) and `loader.svelte.js` (`runTask`, `loadLink`, `browseChannel`).
- `state.svelte.js` shrinks to `app`, `init`, re-exports.
Write failing tests for B1, M1, M3, M4, m1, m2 first. This is the single change that makes a one-developer, one-year product maintainable. Do not introduce stores, classes or a state library.

**D2. Make cancellation and failure classification explicit (effort M).**
Delete `signal.js`'s global; pass `{ signal }` to `backend.resolve/list` and into `getJson`; `getJson` rethrows `AbortError` untouched; `runTask` compares against its own controller. In `invidious.api()` classify errors (video-level versus server-level), cap attempts, hedge. This removes M1, M2 and the playback-inherits-Cancel coupling together.

**D3. Treat the relay as the product and harden operations before features (effort M).**
First, run it for real: build the image, play a video, a playlist and a channel from the owner's IP, on a real iPhone (this is the roadmap's gate and it is still open). Then: updater that works as non-root (M5), yt-dlp version in `/v1/check` plus an `extractor` error code that the page turns into "update yt-dlp", coalesced `info()`, a 2-slot yt-dlp semaphore, no respawn on 416, `INFO_TTL` tied to the stream's `expire`, host allowlist and `redirect: "manual"` for upstream fetches, valid range handling. Keep the signed-URL scheme as is (see below).

**D4. Make auto-advance not need the network at the end of a track (effort M).**
Additive API 1: `/v1/list` items include a signed `audioUrl` and `expires`; the page already prefers a fresh `item.resolved`. For Invidious, prefetch the next item once the current one is `playing`. Key queue items by id, not index. This is the product's real risk (lock-screen auto-advance), and it is also what unlocks "feed" cleanly.

**D5. Make releases and data safe to evolve (effort S-M).**
(1) Custom domain before any announcement (the roadmap's own decision, and the token's blast radius). (2) `store.load()` preserves unknown fields and honours `v`; (3) SW network-first with a 4 s timeout, versioned cache, eviction, documented kill switch; (4) Pages `needs` e2e, drop CI `retries: 1` for the player specs, and write the rollback line. 

**What I would explicitly leave alone:**
- The backend seam shape and `detect()` (fix the three leaks, keep the design); the Problem model; strict CSP plus Trusted Types; `check.js` as an approach; the one `<audio>` element outside the Svelte tree; the mock world that runs the real relay code (extend, do not replace it); Bearer header plus HMAC-signed audio URLs and the page's same-origin check on `audioUrl`; the SW never touching media or Range; "no framework store/router/state library"; the monochrome design system; the AGENTS.md convention set; PR #2.
- Do not add generic rate-limiting frameworks, a database, accounts, or a hosted relay. The ToS posture in the roadmap is correct and should not change.

---

## (d) What I could not verify

- **Real YouTube.** The relay and its Docker image have never run against YouTube or been built (roadmap says so). All relay behaviour is against a fake yt-dlp. I recall that current yt-dlp may need an external JS runtime flag (`--js-runtimes`) and possibly PO-token handling for some formats; I did not check, and the Dockerfile passes neither. Whether `bestaudio[ext=m4a]/bestaudio` returns Range-capable `206` URLs from this host, or HLS for live streams, is unknown.
- **Docker.** I did not build the image or run `yt-dlp -U` as the `node` user; M5 is reasoned from the Dockerfile ownership/user lines.
- **iPhone behaviour.** Lock-screen playback, auto-advance while locked, whether the silent-clip unlock lets a later `src` swap play on a given iOS version, Safari's doubled-duration report, installed-app versus tab behaviour, VoiceOver. I ran only Chrome on Linux.
- **Real Invidious responses.** I did not hit a live instance, so the shape of `local=true` URLs (M8 fix) and real failure modes (bot checks, 429) are from the code and notes only.
- **Service worker on lie-fi** and on a real bad deploy; multi-tab Web Locks behaviour; Biome's behaviour on `.svelte` (the repo says it does not read them).
- **CI.** I read `ci.yml` and `pages.yml` but did not run or trigger them.
- **Leaks tested and cleared:** I tested whether a client disconnect during backpressure leaks the relay's `once(res, "drain")` wait (the promise never settles on a closed socket). With 20 stalled-then-destroyed requests, 0 of 20 upstream `Response` objects survived GC, so it is not a retained leak (unreachable pending promises are collectable).
- **Method note:** the browser tests ran from a copy of the repo in the scratchpad (`scratchpad/w`, with `node_modules` hard-linked), on ports 8700-8704, with the dev server stopped afterwards. `git status` in /home/user/ypod is clean. Scripts: `scratchpad/t1.mjs` (B1), `t2.mjs` (M1, M3), `t3.mjs` (M2 Cancel), `t4.mjs` (M2 deleted video), `t5.mjs` (M6, inverted range), `t6.mjs` (drain leak, disproved), `t7.mjs` (M4).
