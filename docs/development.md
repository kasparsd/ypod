# ypod development

## Hosting

The app is a Svelte 5 single-page app built with Vite into a static `dist/` folder. `.github/workflows/pages.yml` validates, builds and publishes `dist/` to GitHub Pages on every push to `main`. One-time setup: **Settings › Pages › Build and deployment › Source: GitHub Actions**. The published page is `https://kasparsd.github.io/ypod/`. The build uses relative URLs (`base: "./"`), so it works under any path. Everything under `public/` (manifest, icons, `silent.wav` and, once built, `Play in ypod.shortcut`) is copied to `dist/` unchanged.

For a different permanent address, change `page` in `ypod.cherri` and rebuild the Shortcut, and the origin in a relay's `YPOD_ORIGINS`.

### Content Security Policy

The build adds a strict policy to `dist/index.html` (`vite.config.js`): `default-src 'none'`, `script-src 'self'`, `style-src 'self'`, `img-src 'self'`, `form-action 'none'`, no inline code and no `data:` URIs, and Trusted Types required for scripts with only Svelte's own policy allowed. `connect-src` is `https:` plus plain HTTP to this device (`localhost` and `127.0.0.1`, for a relay beside the browser); `media-src` adds `'self'` and `blob:` (for files the person picks). The silent clip that unlocks audio on iOS is `public/silent.wav`, not a `data:` URI, for that reason. Biome bans `innerHTML` and its relatives (`tools/biome/no-html-sinks.grit`), and a page framed by another page draws nothing (`src/lib/frame.js`). The dev server doesn't apply the policy because Vite injects styles inline; `npm run preview` does. `npm run check` fails if the built page loses it or gains anything inline.

## Sources and backends

A **source** is where audio comes from, as an account is where a Fediverse action goes in FediTap. Sources are saved in local storage (`src/lib/store.js`): a **relay** (the person's own server, with an access token), a named **Invidious** server, and the built-in **public pool** that is always there. One is selected. `src/state.svelte.js` knows no protocol; it reaches a source through `backendFor(source)` in `src/lib/sources.js`. Every backend has:

```
resolve(source, id, { exclude })  -> { id, title, author, duration, channelId, audioUrl, expires, server }
list(source, parsed)              -> { title, items: [{ id, title, author, duration }] }
health(source)                    -> { ok, note }
probe(origin)                     -> true when that address is this kind of server
mediaFailed(source, resolved)     -> origins to try last when asking again
```

**Detection.** Adding a server asks what it is (`detect` in `sources.js`): a ypod relay answers `/ypod.json`, an Invidious server answers `/api/v1/stats`. A relay is checked first. An address that answers but is neither is "Server not supported"; one that doesn't answer is "Can't reach the server". A relay then asks for its token, which is checked with `/v1/check` before anything is saved.

**Relay** (`src/lib/relay/`): the protocol is in [relay.md](relay.md). The token goes in a header, never an address; the audio address must be on the relay's own origin.

**Invidious** (`src/lib/invidious/`): the public pool reads the project's directory (`api.invidious.io/instances.json`) for servers that offer the API with CORS, remembers the list for six hours, remembers which servers failed (skipped for ten minutes), tries the last good one first, and fails over. A stream that fails marks its server and is asked for again, resuming in place, up to three times; the failed server is tried last, not dropped, so a lone server still gets another chance. Public servers go offline often and YouTube keeps blocking them, so this backend is best effort.

**Failover rules** (`src/lib/invidious/index.js`). A failure marks a server bad only when it is the server's: a network failure, a 5xx, a refusal, a bot check. A **Cancel** is rethrown at once and marks nothing. A video, playlist or channel that is **gone** (a 404 or 410, or an error that says unavailable, private or removed) is the same answer from every server, so it is "Not available", with no retry and no server marked bad. One request tries at most four servers.

**Health.** A server's health is a real lookup of a long-lived public video, after its stats page, because some servers answer stats and refuse everything else. Saved sources are rechecked in the background when their last check is over an hour old (`refreshSources`); failures are a state shown as words in **Settings**, never an error screen. **Check** does it on demand, and for the free servers probes every one.

A new kind of source (a podcast feed, say) is a new folder in `src/lib/` with this interface, registered in `BACKENDS`.

## The page

`index.html` holds the one `<audio>` element, outside the Svelte tree, so it survives re-renders. `src/state.svelte.js` drives it. Components read `app` and call its functions. The views, on `main[data-view]`, are `start`, `loaded` (a link has been read) and `playing` (the queue has items).

- **Links as people write them.** `normalizeLink` (`src/lib/url.js`) takes the first web link out of words ("Cool song https://youtu.be/…"), upgrades `http` to `https` and gives a scheme-less YouTube address one. A link pasted into the field opens at once, as **Paste** does; a typed one opens with **Load**.
- **Load, then act.** A pasted, shared or typed link is only read (the title and author for a video, the list for a playlist or channel). Nothing plays until **Play**, **Play next** or **Add to queue** is pressed. iOS needs the tap anyway, and `playTarget` starts the audio inside it from an address already resolved, so no request sits between the tap and `play()`.
- **iOS audio unlock.** `unlock()` plays the silent clip inside the tap so that later `src` swaps (after a request) may play. Events from the clip (`ended`, `playing`) are ignored (`isSilent`).
- **Queueing never touches what is playing.** Only starting something (Play, Play all, a picked row, Continue, local files) unlocks and swaps the audio element's source. **Play next** and **Add to queue** only change the list; the current track keeps sounding and the queue plays on afterwards. A queue that ran out (`app.finished`) counts as empty: a new link plays at once, the card offers no queueing, and **Play** on the player starts the last item again.
- **The queue ends.** Next on the last item (or the last item ending) pauses, says "Finished", and forgets the queue, so **Continue** isn't offered for something done. Previous on the first item restarts it. A start that fails clears the spinner and "Buffering…" and says what happened; a stream the browser can't decode is "Can't play this", not a generic error.
- **Resume.** The position of each video is saved every five seconds and on pause (`ypod-pos`, capped at 300), and the queue is saved as `ypod-session`, without stream addresses. **Continue** on the start screen resumes it.
- **Stream addresses expire.** `expires` comes from the address's `expire` parameter, else a five-hour guess; an item is played from its resolved address only while two minutes remain (`src/lib/audio-url.js`).
- **Problems.** Every failure is a `Problem` (`src/lib/problem.js`): a bold title, one sentence, steps, and technical detail aside, shown directly under the input it belongs to (`Problem.svelte`). The retry button re-reads the link or restarts the item.
- **Choosing from a list.** A playlist or channel card shows the videos themselves (title and length, from the list, with no extra request). **Play all** starts at the top; tapping a row starts there and queues what follows it (`playTarget("now", from)`). A video card, and the player while something plays, offer **More from {channel}**: the channel's recent videos as the same kind of list (`browseChannel`), from the `channelId` the source returns with a video. It is browsing, not autoplay: nothing is queued behind a single video on its own, because audio that carries on by itself after you chose one thing is a surprise.
- **Offline start.** `public/sw.js` keeps the app shell (the page, its script and stylesheet, the manifest and icons) so the installed app opens with no connection. It answers nothing else: not audio, not a request with a `Range` header, nothing on another origin. Built files are served from the stored copy; the page is fetched first, so a release is picked up, and the stored copy is the fallback. It is registered only in the built page (`src/main.js`), through a Trusted Types policy `ypod-worker` that allows this origin only, and the CSP has `worker-src 'self'`. There is no offline listening: playing needs a source.
- **Queue and speed.** Items can be removed from the queue (never the one playing) and what is up next can be cleared; there is no reordering by design. Speed is a native `select` of 1× to 3×.
- **Local files.** **Play audio files from this device** queues files as object URLs. They can't be resumed after a reload.
- **Busy.** A read-only request runs through `runTask`: the header shows a pulsing dot, a skeleton card holds the place of the card to come, a slow notice with **Cancel** appears in the pill after six seconds, and cancelling aborts it (`src/lib/signal.js`). Playback requests are not cancellable.
- **Prefetch.** Once a track is playing, the next item in the queue is looked up in the background (`prefetchNext`), so moving on, with the screen locked, needs no request. A failure is silent and the item is looked up when it is its turn.
- **First run.** With no relay connected, the start screen says the free servers are often down and offers **Connect your own relay**, which opens Settings. When no free server works, the error leads with Settings and says to connect a relay.
- **Notices.** What the app says (`say()` in `state.svelte.js`) is one pill over the bottom of the screen (`Messages.svelte`), above the player when there is one. Progress that ends in an ellipsis stays until something replaces it; a result goes by itself after about four seconds. The pill is always in the page, empty and out of view when there is nothing to say, so a screen reader announces what is put into it.

### Links in

| Way in | How it arrives |
|---|---|
| Typing or pasting | The link field; **Paste** reads the clipboard and loads at once |
| Apple Shortcut "Play in ypod" | `?url=<encoded link>` (or `?via=shortcut` when the share had no link) |
| Android share target | `share_target` in the manifest: `GET ./?title&text&url`. Android usually puts the link in `text`, so the page takes the first HTTPS link from `url`, else `text` |
| Android home-screen shortcut | `./?via=shortcut-paste` focuses the field and says to paste |

Help on sharing is two collapsed questions (`ShortcutCard.svelte`): how to share from an iPhone, iPad or Mac, and from Android. It is on every screen, never hidden by device or by what is loaded; the phone only decides which question comes first. The Apple answer offers the Shortcut when the signed file is in the build, and says to use Home Screen and Paste until then.

The page removes the query from the address bar once it has read it. Only HTTPS links are taken (`sharedLink` in `src/lib/url.js`), and `parseYouTube` accepts `youtu.be`, `youtube.com` (also `m.`, `music.`, `youtube-nocookie.com`) videos, Shorts, live and embeds, playlists, and `@handle` or `channel/UC…` pages. `t=` and `start=` offsets (`331`, `331s`, `1h2m3s`) are kept for the first item.

## Build the Shortcut

On a Mac with [Cherri](https://cherrilang.org/install), run `./build-shortcut.sh`. It compiles `ypod.cherri`, signs it for anyone with Apple's `shortcuts` command, and writes `public/Play in ypod.shortcut`. `--unsigned` only checks that it compiles. Commit the file; the next build adds the "Add Apple Shortcut" card to the start screen (`__SHORTCUT__` in `vite.config.js` is true only when the file exists).

The Shortcut is deliberately dumb. It sends only the first link of the shared input, in the query string, and the page decides whether it is YouTube. So a rebuild is only needed when the launch address or the input contract changes, and the page's own rules (new link forms, new messages) ship with the page. The hosting service sees the link as part of a page request; the Shortcut never receives credentials.

Test it as FediTap's guide describes for its own Shortcut: boot an iPhone simulator, add the Shortcut from Safari (**Downloads** opens it in Shortcuts), open a YouTube page in Safari, **Share › Play in ypod**, choose **Allow Once** at the permission prompt, and check that the page opens with the link loaded and Play works. The simulator's audio and lock-screen fidelity is limited; confirm lock-screen behaviour on a real iPhone.

## Local development and the mock world

```bash
npm install
npm run dev        # http://localhost:8443/ with the mock world, no relay or YouTube needed
npm run validate   # lint, svelte-check, unit tests, build and static checks
npm run e2e        # Playwright end-to-end tests (first run: npm run e2e:install)
```

`tools/mock-server.js` is a Vite plugin that starts four small servers on the ports after the page's:

| Port | Server |
|---|---|
| +1 | A ypod relay: the real `tools/relay/server.js` with a fake yt-dlp. Token `secret-token-1234` |
| +2 | A healthy Invidious server |
| +3 | An Invidious server that answers 503 to everything |
| +4 | An ordinary web page (neither a relay nor Invidious) |

Videos `aaaaaaaaaaa`, `bbbbbbbbbbb` and `ccccccccccc` are eight-second tones; `noaudio0000` has no audio stream; playlist `PLmock1` and channel `@mock` hold the three. Add `http://localhost:8444` (the relay, with the token) in **Settings**; to use the pool, put `["http://localhost:8445"]` in the store's `pool.list` (the e2e helper does this), because the real directory only lists HTTPS servers. `/_mock/hits`, `/_mock/fail-media?n=1` and `/_mock/reset` on a mock server list its requests, make its next media requests fail, and clear both. `DELAY_MS` adds a delay to every answer.

## Lint, format, test and validate

- **[Biome](https://biomejs.dev)** lints and formats JS, CSS, HTML and JSON (it doesn't read `.svelte`). Recommended rules plus `const`, no `var`, strict equality, no unused variables, no shadowed names, and the HTML-sink ban.
- **[svelte-check](https://svelte.dev/docs/svelte/svelte-check)** fails on any warning, including accessibility.
- **Vitest** runs `src/**/*.test.js` and `tools/**/*.test.js`. `src/test-helpers.js` has a fake `localStorage` and `fetch`.
- **Static checks** (`tools/scripts/check.js`, after `npm run build`): the CSP holds (including `worker-src 'self'`), `sw.js` is built, nothing inline, every file the page and manifest name exists, the manifest is a GET share target that passes `url`, no `{@html}` and no inline styles.
- **Playwright** (`e2e/`, `playwright.config.js`): the `normal` project runs the dev server, the `built` project the production build under its CSP. Tests read state through `main[data-view]`, `button[data-action=…]`, `[role=alert]` and the audio element, and assert text only where it is fixture data or the message under test. The mock keeps state per server, so tests run one at a time. Set `CHROMIUM_PATH` to use an installed Chromium instead of Playwright's.

CI runs `validate` and the end-to-end tests on every pull request and push to `main`; the Pages workflow runs `validate` again before publishing and doesn't wait for CI.

## Project layout

```
index.html              Vite entry and the one <audio> element
src/main.js             mounts the app
src/App.svelte          chooses what to show (start, loaded, playing)
src/app.css             the whole stylesheet (see docs/ux/components.md)
src/state.svelte.js     reactive state, the player and every action that changes it
src/components/         one Svelte component per screen part
src/lib/                code with no framework or page access (unit-tested):
                        sources.js (backendFor, detect), store.js, url.js, problem.js, http.js
src/lib/relay/          the relay backend
src/lib/invidious/      the Invidious backend and public pool
public/                 copied to dist/ as is: manifest, icons, silent.wav, sw.js, the signed Shortcut
tools/relay/            the relay server, its tests, Dockerfile
tools/mock-server.js    the mock world (Vite plugin)
tools/scripts/check.js  static checks on the build
e2e/                    Playwright tests, one folder per project (normal, built)
ypod.cherri             the Shortcut's source; build-shortcut.sh compiles and signs it
docs/                   this guide, relay.md, roadmap.md, ux/components.md, research/, checkpoints/
```

## Privacy

- Sources and tokens live in this browser's local storage and are sent only to the server they belong to. There is no ypod backend.
- Video ids go to the selected source, which sees what you listen to. A relay you run is yours; public Invidious servers are not.
- The page loads no remote pictures, fonts or scripts. Requests carry no referrer and no cookies.
- Remote text is shown as plain text; HTML from servers is never rendered.
