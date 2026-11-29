# ypod

Listen to a YouTube video, playlist or channel as audio on your phone, with the screen off.

Paste a link, check what it is, tap **Play**. It plays through a plain `<audio>` element with lock-screen controls, so playback keeps going when the screen locks (the YouTube embed stops).

**Use it:** <https://kasparsd.github.io/ypod/>

ypod is a small static web app, with no backend of its own. Audio comes from a **source**: a **relay** you run at home (the dependable choice), a named Invidious server, or the free public servers (often down). On iPhone, iPad and Mac an Apple Shortcut adds ypod to the share sheet, so sharing a YouTube link from any app opens ypod with the link loaded.

## What it does

- **Video, playlist or channel.** The link is read first and shown as a card; nothing plays until you press a button. `t=` start offsets are honoured.
- **Pick what to play.** A playlist or channel shows its videos: tap one to start there, or **Play all**. **More from** a video's channel shows its recent uploads.
- **Play, Play next, Add to queue.** While something plays, a new link can wait its turn.
- **Resumes** where you left off, per video, and offers to continue the last queue.
- **Speed 1×–3×** with natural pitch, back 15 s and forward 30 s, and lock-screen controls.
- **Several sources.** Connect your relay once in **Settings**, switch with a tap, see which ones answer. A stream that fails is asked for again, away from the server that failed.
- **Your own audio files** play from this device too.
- **Installable.** Add it to the Home Screen on iOS and Android for the most reliable background playback.

## Share a link to it

- **iPhone, iPad, Mac:** add the Apple Shortcut **Play in ypod** from the help questions at the bottom of the page, then share any YouTube link to it. ypod opens with the link loaded; tap Play. (The Shortcut is built on a Mac: see [the roadmap](docs/roadmap.md) if the button isn't there yet.) iOS asks once whether the Shortcut may send the link to the page; choose **Allow Once**, or **Always Allow**.
- **Android:** install the app from your browser's menu, then share a YouTube link to **ypod**; long-press the icon for **Paste a link**. Sharing works in Chrome, Edge, Brave and Samsung Internet.

## Connect your own relay

The free servers are shared and unreliable: YouTube keeps blocking them. A relay is a small server you run on your home connection, and ypod talks to it with a token. Run it with `npm run relay` or Docker, put HTTPS in front (Tailscale is the easy way), then open **Settings** and enter its address and token. [docs/relay.md](docs/relay.md) has the steps, the protocol and the security notes.

## Limits

- The free servers go offline often. If playback fails, open **Settings** and **Check**, or connect a relay.
- Fetching YouTube audio through a relay or an Invidious server may go against YouTube's terms of service. Use it for personal listening at your own risk.
- If the creator also publishes a podcast, a normal podcast app is the more reliable choice.

Not affiliated with or endorsed by YouTube or Google.

## Privacy and security

- Sources and tokens live in your browser's local storage and are sent only to their own server. There is no ypod backend.
- The page loads no remote pictures, fonts or scripts. A strict Content Security Policy forbids inline code and requires Trusted Types, and the page draws nothing when another page frames it.
- The video you play is known to the source you chose.

## Develop

```bash
npm install
npm run dev        # http://localhost:8443/ with a mock relay and mock servers, no YouTube needed
npm run validate   # lint, svelte-check, unit tests, build and static checks
npm run e2e        # Playwright end-to-end tests (first run: npm run e2e:install)
```

The app is Svelte 5 and Vite, built to a static `dist/` and published to GitHub Pages on every push to `main`, and its architecture follows [FediTap](https://github.com/kasparsd/fedi-tap). Details are in [docs/development.md](docs/development.md): sources and backends, the mock world, testing, and the Shortcut build. The relay is in [docs/relay.md](docs/relay.md), open decisions in [docs/roadmap.md](docs/roadmap.md), and dated test evidence in [docs/checkpoints/](docs/checkpoints/).
