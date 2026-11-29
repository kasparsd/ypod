# Roadmap

Open work that needs the owner's hardware or accounts. Product decisions already made are marked "decided". Plans for work in progress are in `docs/plans/`.

- **Build and sign the Shortcut (owner, on a Mac).** `./build-shortcut.sh` needs Cherri and Apple's `shortcuts` command. It writes `public/Play in ypod.shortcut`; commit it and the page offers it ("Add Apple Shortcut") on the next build. The glyph in `ypod.cherri` (`play`) is a guess: if Cherri rejects it, pick another from its list. Nothing about the Shortcut has been run yet; test it in the iOS Simulator as [development.md](development.md#build-the-shortcut) describes.
- **Try the relay against real YouTube (owner).** The relay is tested with a fake yt-dlp and the mock world. It has not been run against YouTube, nor has its Docker image been built. Run it at home, connect it, and play a video, a playlist and a channel. [The notes](research/probing-2026-11-09.md) say VISIONOS worked from a residential address on 2026-11-09; yt-dlp decides what works today.
- **Real iPhone checks (owner).** Lock-screen playback in the browser and as a Home Screen app, auto-advance while locked, the doubled `duration` Safari reported for one stream, and Shortcut → page → Play. The simulator's audio and lock-screen fidelity is limited.
- **The terms-of-service posture (decided).** A relay you run yourself still fetches YouTube audio outside the official player. ypod stays a personal-listening tool at the person's own risk: the README says so, ypod ships no hosted relay, and nothing is added that makes the page a way to download or share audio. Revisit only if the project is promoted beyond people who run their own relay.
- **A dedicated origin (decided; the owner registers it).** The page is served from `kasparsd.github.io`, shared with every other project there, and stores relay tokens. A custom domain fixes that, but `github.io` is a public suffix, so moving later means everyone installs again and reconnects. Decision: move to a custom domain before ypod is announced to anyone beyond the owner, and not before a relay has played real YouTube from a real iPhone, since that decides whether the project continues. Until then the app is unannounced and its installs are throwaway. FediTap has the same open item and should move with it.
- **A podcast-feed source.** When a channel also publishes a podcast, the feed is the dependable choice. YouTube's channel feeds and most podcast feeds send no CORS headers, so a browser-only backend can't read them; it needs the relay to fetch them (a `/v1/feed` route). Not built.
- **Screen readers and real devices (owner).** The review and the tests used the accessibility tree, DOM mutation logs and Chromium emulation. VoiceOver, TalkBack, a real lock screen (artwork, track versus seek buttons), the keyboard over the sheet and the player, and the standalone status bar are untried.
- **README screenshots.** `docs/images/` is empty: retake them from the mock world (`npm run dev`) once the look is settled, and add the share-sheet picture from the simulator.

## Decided and built

Decisions that were open and are now settled, with where they live.

- **Queue editing:** remove an item and clear what is up next; no reordering ([components.md](ux/components.md)).
- **Offline start:** an app-shell service worker that never touches media ([development.md](development.md#the-page)).
- **iPhone before the Shortcut exists:** the Apple disclosure says to add ypod to the Home Screen and use Paste, and offers the Shortcut once the file is committed.
- **Text size and contrast:** the page follows the phone's text size and `prefers-contrast: more`.
- **Speed:** a native picker, not a cycling button.
- **Prefetch the next item:** looked up while the current one plays ([development.md](development.md#the-page)). Whether it is enough for auto-advance with the screen locked is for the device test.
- **First run honesty and honest health:** the start screen names the relay as the way to dependable playback, and a source's health is a real video lookup.
