<!-- Planning input, not canonical: an independent product review of ypod written by a separate agent on 2026-11-29. Findings fixed since are noted in docs/checkpoints/. Decisions live in docs/roadmap.md and docs/development.md. -->

# ypod: product owner review (2026-11-29)

Scope: README, roadmap, relay, development ('The page', 'Links in'), components, probing notes, UX review, checkpoint; the app run in Chromium at 390x844 against the mock world (first run, video, channel, playlist, playing with queue open, Settings, relay connect, all-servers-down error). Screenshots are in the scratchpad (1-first-run, 3-playing, 5-queue, 6-settings, 7-channel, 8-error, 10-relay-connected). No repo files were touched.

## (a) Executive summary

1. The engineering is far ahead of the product evidence. The one thing that decides whether ypod exists, lock-screen audio from a real relay on real YouTube on a real iPhone, has never been observed. The roadmap says so itself.
2. The pitch "paste a link, tap Play, keeps playing with the screen off" is true only in the mock world. For a stranger today it is false by default: the built-in 'Free servers' depend on one directory and, per the probing notes, 1 of 10 listed Invidious instances had API+CORS enabled.
3. The first-run screen promises the pitch and never mentions that you need a server. The truth appears only after the first failure ("No server could play this"). That is the worst moment to learn it.
4. The dependable path costs roughly 10 to 12 steps and real sysadmin skill: a machine that is always on at home, Node 24 (package.json) or Docker, yt-dlp, a generated token, HTTPS via Tailscale or a tunnel, then Settings. A typical iPhone user cannot get through it. The realistic audience is people already running a home server.
5. There is no sharing path on iPhone today. The Apple Shortcut does not exist (no file in public/), so the "How do I share from my iPhone" FAQ answers "you can't; Add to Home Screen and Paste". Sharing is the headline of the README.
6. Honest 'why this instead of X': for most people it is not better. Premium, a podcast feed, or a downloaded file are all more reliable. ypod's one defensible niche is "I run a home server already, I want YouTube audio on my phone with a real lock screen, without installing an app", and that niche is unproven.
7. Legal/ToS posture is honestly stated and coherent for a personal tool. It does not survive promotion, and the roadmap already says so ("decided: revisit if promoted").
8. Scope is slightly ahead of the core: the queue, speed 1-3x, local files, More-from-channel, resume and offline shell are all fine and cheap. The missing item users will ask for first is a sleep timer, then reliable locked auto-advance (unverified, and the prefetch is not built).
9. PR #2 is directionally fine and I would merge it with two changes (below). It is the right fix for a real problem, but it demotes the one feature that the iPhone path depends on to a collapsed footer question.
10. Recommendation: HOLD any announcement beyond the owner. Do not move to a custom domain or promote until the owner has played one real video from a real relay on a real iPhone with the screen locked, through a track change. That is a roughly one-evening experiment. If it passes, announce narrowly (home-server people), not generally.

## (b) Findings, ranked by impact

**F1. The promise has not been demonstrated anywhere real (critical).**
Evidence: roadmap items 'Try the relay against real YouTube', 'Real iPhone checks'; checkpoint 'Not checked' lists the relay against YouTube, the Docker image, the Shortcut, any iPhone. The only lock-screen test was the iOS Simulator in the Nov 9 notes, which the notes themselves call low fidelity. Safari reported a doubled duration for one stream and this was never resolved. The relay has been exercised only with a fake yt-dlp.
Recommendation: before any other work, run the relay on the owner's home connection, install the page to the Home Screen on a real iPhone, play a 3-item playlist, lock the screen, and confirm (a) audio continues, (b) track 2 starts while locked, (c) the lock-screen controls work, (d) duration and seek are sane. Record it as a dated checkpoint. This single result decides continue, pivot or stop.

**F2. First run hides the requirement that decides success (high).**
Evidence: screenshot 1: "Paste a YouTube link, then tap Play. ... keeps playing when your screen is off." plus an install tip. No mention of a relay or of free servers being unreliable. The relay explanation is only in Settings (screenshot 6) and the error card (screenshot 8: "No server could play this / Free public servers go offline often and YouTube keeps blocking them"), whose fix is hidden behind a 'What to do' disclosure and a bare Settings button.
Recommendation: make the start screen state the contract in one line when no relay is connected ("Free servers are often down. For reliable playback, connect your own relay."), with a link into the relay connect flow. Make the error card lead with the relay, not 'Try again'. A person who has no home server should be told, before the first tap, that this may not be for them.

**F3. The relay setup burden is far beyond a typical user (high).**
Evidence (docs/relay.md): choose a machine that stays on; install Node 22+ (package.json engines says 24.x, a doc inconsistency to fix) plus a yt-dlp binary, or Docker; `openssl rand -hex 24`; set YPOD_ORIGINS (default is the owner's github.io only, so a fork or a new domain silently fails); start; put HTTPS in front (Tailscale serve, which also requires Tailscale running on the iPhone, or a Cloudflare tunnel, which means an account and a public endpoint with no rate limit); type address and a 48-character token on a phone; then keep yt-dlp updated forever ("yt-dlp is the part that breaks"). The Docker image has never been built. I count about 10 to 12 discrete steps (see Question 2), 4 or 5 of which a non-developer cannot do without help. Mitigations that exist: the connect flow itself is good (screenshot 10: 'Your relay . Answers').
Recommendation: see roadmap items 2 and 3. Do not try to simplify within the current shape; either shrink the audience honestly or change the shape.

**F4. iPhone has no share path, and the README leads with it (high).**
Evidence: public/ contains no .shortcut; `ypod.cherri` was never compiled ("Nothing about the Shortcut has been run yet"; the glyph is a guess). The iPhone FAQ answer (components.md, ShortcutCard) falls back to Home Screen + copy + Paste. Separately, by design the Shortcut calls openURL on a https page; on iOS that opens Safari, not the installed Home Screen app, which contradicts the install tip that says to open ypod from the Home Screen. I reasoned this from iOS behaviour and could not test it. Treat it as a likely defect.
Recommendation: build the Shortcut on a Mac this week, test it for the Safari-versus-standalone question, and say in the README that iPhone sharing needs it. Until then reword the README bullet so it does not read as available.

**F5. Free servers are not a product (high).**
Evidence: probing notes (1 of 10 instances usable; Piped instances dead or bot-walled), the hard-coded fallback `DEFAULT_SERVERS = ["https://yt.chocolatemoo53.com"]` (one third-party host, outside the project's control), and the app's own copy ("often down").
Recommendation: keep them as a try-it-now demo, labelled as such, and stop presenting them as an equal source. Do not invest more in failover.

**F6. The 'Load, then Play' model is right, with one cost (medium).**
Evidence: development.md says iOS needs the tap and nothing plays until Play. Screenshots 2/7 show a clear card, a primary Play, and playlist rows that start from a tapped row. This is a sound design: it matches iOS autoplay rules, avoids surprise audio, and lets a person pick from a playlist. The cost is one extra tap on the happy path of a single video. Fine for v0; do not change it. A one-tap path ("Paste" loads at once) already exists, which is correct.

**F7. Locked auto-advance is the second-biggest unverified claim, and it is unmitigated (medium-high).**
Evidence: roadmap 'Prefetch the next item' is not built, so at the end of each track the page must make a resolve request over the network from a locked, possibly throttled page, and set a new src. Stream addresses are cached for resolved items only. On iOS this is exactly where background audio tends to break.
Recommendation: include in the F1 test; if it fails, prefetch (and consider resolving the whole queue's addresses up front, 6-hour validity per relay.md).

**F8. Scope: what earns its place, and what is missing (medium).**
- Earn their place: Load-then-Play, queue with Play next/Add, per-video resume (cheap, essential for long talks), speed 1-3x (the core use for talks/podcasts), More from channel (a cheap discovery loop), offline shell (no cost to the user), text-size and contrast support (quality bar, not scope), the 'Check' health button.
- Premature or marginal for v0: local audio files (nothing to do with the YouTube pitch, and cannot resume after reload, so it is a different product; it is useful as a lock-screen test and a legal-safe fallback, so keep it but demote it visually), queue Remove/Clear (small, fine), the 'named Invidious server' source type (almost nobody has one; it is complexity beside the relay), the Android share target (good if someone uses Android, but the stated primary target is iPhone), the heavy security posture (Trusted Types, strict CSP: admirable, invisible to users).
- Missing, in order of how soon users will ask: sleep timer (the main reason people listen with the screen off, usually in bed; the app has none), a clear lock-screen/prev-next behaviour (unverified), search (will not be built, correctly: it needs an API and invites the ToS problem), history/subscriptions (a backend or heavy local storage; not for v0), downloads (conflicts with the stated ToS posture; do not build).
- Per-video position memory is already built (saved every 5 s, capped at 300 videos), so it is not a gap.

**F9. Installing is the real first-run step on iPhone, and it is buried (medium).**
Evidence: the install tip ("For the most reliable playback... Add to Home Screen") is shown above everything and takes a whole screen block, with a 'Got it' button. It is also shown while playing (screenshot 5), pushing the queue and player down, and it is the only guidance on the iOS-specific requirement. The Notes say PWA-standalone being more reliable is unproven.
Recommendation: show it once, after the first successful play, not before the user has done anything; test whether it matters (F1) before telling everyone to do it.

**F10. Sustainability and support (medium).**
Evidence: one maintainer; yt-dlp breakage is an ongoing duty; the relay has no rate limit and is meant to be exposed through a tunnel; 'Upkeep' says restart to update. Any public announcement creates support requests the owner cannot answer ("it doesn't play"), and the diagnostics are good in the app (Problem cards with detail) but there is no 'copy diagnostics' for bug reports.
Recommendation: add a one-line support policy to the README ("personal project, no support") and keep the audience small.

**F11. Positioning copy inconsistency (low).**
README opens "Listen to a YouTube video, playlist or channel as audio on your phone, with the screen off" and then the Limits section says the free servers go offline and a podcast app is the better choice. Honest, but the order is wrong: the caveat is the first thing to know. Also the README says Docker and `npm run relay` are alternatives but only describes `npm run relay` as tested (the image was never built).

## Question 1: value, positioning, alternatives

Who it is for today: a person who already runs a home server (Tailscale, Docker) and listens to YouTube talks, long lectures, or music on an iPhone. That is perhaps thousands of people, and the owner is one.

The job: turn a YouTube link into lock-screen audio on a phone, with no installed app.

Versus alternatives, honestly:
- YouTube Premium: lets you play in the background, legal, no setup, works. If you will pay, it wins on every axis except price. This is the real competitor and the reason to be modest.
- A podcast app, when the creator has a feed: more reliable, supports downloads, sleep timer, chapters. ypod's own README concedes this.
- NewPipe, ReVanced-style apps: Android only and far more capable, but they are not available or sanctioned on iOS. This is ypod's genuine gap: iPhone has nothing like them.
- yt-dlp plus a podcast app: reliable and you own the files, but it requires a pipeline per channel. The relay is a lighter version of this, with an interactive UI instead of a feed.
- Overcast / Pocket Casts 'add by URL': only for podcast feeds, not YouTube.
- Apple Shortcuts that download audio: need no server but break often and are clumsy for playlists; the ypod Shortcut (when built) is only a launcher.

The honest answer to "why ypod instead of X": "Because you are on an iPhone, you will not pay for Premium, there is no podcast feed, and you already run a home server." That is a small intersection. The 'no app install, share sheet, queue, resume, speed' package is pleasant, but not a reason on its own.

Is the pitch true today? Only conditionally. "Tap Play and it keeps playing" is true in a mock; for a stranger it needs a working source, which is the relay.

## Question 2: critical path and what breaks first

Steps from 'I heard about ypod' to 'audio playing, screen locked' with a relay, by the docs: (1) open the site; (2) find that you need a relay (only after failing or opening Settings); (3) have an always-on home machine; (4) install Node 24 or Docker, plus yt-dlp; (5) get the repo; (6) generate a token; (7) start the relay; (8) set up HTTPS (install Tailscale on host and phone, `tailscale serve`); (9) in Settings, type the address and token; (10) Add to Home Screen; (11) copy a link, Paste, Load, Play; (12) lock. Roughly 10 to 12 steps; skills needed: terminal, Docker or Node, networking, secrets. Time: 30 to 90 minutes for a developer, and not reachable for most others. Without a relay, expect to fail first at step 2 (free servers down) and abandon.

What breaks the promise first: (1) no working source for a newcomer; (2) the unverified iOS lock/advance behaviour; (3) YouTube changing and yt-dlp lagging; (4) the iPhone share path not existing.

What I would do, in order of cost:
- Cheapest and honest: retitle the project as 'a personal player for people with a home server', put the requirement above the fold, and keep the audience small. Accept that this is a tool, not a product.
- Guided setup: a single copy-paste command (or a docker-compose that includes a Tailscale sidecar) and a QR/deep link that fills the address and token into Settings, so step 9 is a tap. The relay could print `https://.../?relay=<url>#token=<token>` as a QR code at startup. This removes the typing and cuts the burden to about 5 steps for someone who already has Docker.
- A different default: hide 'Free servers' from first run; make 'Connect a relay' the primary, and offer the free servers as a labelled demo.
- A hosted option: not possible for the stated reasons: datacenter IPs are blocked (probing notes), and a hosted relay is exactly the thing the ToS decision rules out. A hosted service would make ypod a download service and a target. Do not build it.
- A different product shape (worth one experiment): a podcast-feed generator. The roadmap's own 'podcast-feed source' points that way: the relay would expose a private RSS feed per playlist/channel that Overcast or Pocket Casts subscribe to. This gets the best player on iOS (real background audio, sleep timer, downloads, lock-screen, resume) for free and removes the web-app risk (F1, F7) entirely. It is less novel, still needs a relay, and has the same ToS exposure, but it makes success on iPhone far more likely. I would test this before building any more UI.

ToS posture: the README states that fetching YouTube audio through a relay or Invidious "may go against YouTube's terms of service. Use it for personal listening at your own risk", and the roadmap decision is no hosted relay, no download or sharing features, and revisit if promoted beyond people who run their own. I agree with that and think it is the right place to stop. Consequences: (a) it is not publishable to the App Store and I would not try; (b) the project should not be promoted as a way to get around Premium; (c) the page is on a shared github.io origin that stores relay tokens, which the roadmap already says to fix before any announcement; (d) the repo is public and names YouTube, so a takedown notice is possible but a low-probability event for a small project.

## Question 3: scope and first-run

What the first run teaches: paste, tap Play, install to Home Screen. It does not teach: that a server is needed, that free servers fail, how sharing works (collapsed FAQ), or that 'Play audio files from this device' is a different feature. The help questions are phrased well but are at the very bottom.

Is 'Load, then Play' right? Yes (F6). The mental model matches the card ("read the link, show what it is, then choose"), and it handles playlists and channels naturally.

## Question 4: risk register (likelihood x impact)

| # | Risk | L | I | Cheap retiring experiment |
|---|------|---|---|--------------------------|
| R1 | iOS stops audio on lock or between tracks (unverified, F1/F7) | Medium | Critical | One evening on a real iPhone, 3-track list, screen locked 10 minutes. If auto-advance fails, build prefetch; if playback fails, the project is a podcast-feed generator instead |
| R2 | A newcomer cannot get a working source (relay too hard, free servers down) | High | High | Give the README link to 3 people who have a home server and time them; give one person with none and watch where they quit |
| R3 | YouTube/yt-dlp changes break the relay | High (recurring) | Medium | Make the Docker image update yt-dlp on start (the docs say it does; build and run it); put the yt-dlp version in the relay's /v1/check answer and show it in Settings |
| R4 | Legal / ToS exposure from promotion | Low now, rises with reach | High | Keep unannounced; no hosted relay; no download feature; keep the disclosure on the first screen, not only in the README |
| R5 | Token on a shared github.io origin | Medium | Medium | Custom domain before any announcement (decided); until then treat installs as throwaway |
| R6 | Single maintainer: support and breakage | High if announced | Medium | Say 'no support' in the README; keep audience small; pin a known-working yt-dlp version in docs |
| R7 | The Shortcut is not buildable/signable as designed, or opens Safari instead of the installed app | Medium | Medium | Build it on a Mac and test it (half a day) |
| R8 | Store-ability (App Store) | n/a | n/a | Do not pursue; the ToS posture rules it out and a web app is the point |
| R9 | The relay is exposed to the internet without a rate limit through a tunnel | Medium | Medium | Document Tailscale as the only recommended route; move the Cloudflare option to an 'advanced' note |

## (c) Roadmap: the next five, in order

1. **Run the real-world test (owner, 1 evening).** Relay on the home connection, real iPhone, Home Screen app, 3-track playlist, lock for 10 minutes; also test a Safari tab to see whether standalone matters. Why: R1 decides everything. Cheapest validation: the test itself; record it as a dated checkpoint, including the duration anomaly. Pass criteria: audio continues, track 2 starts while locked, controls work.
2. **Make first run honest and the relay the front door (1 day).** Start-screen line about sources, an error card that leads with the relay, 'Free servers' labelled as a demo, and README order (caveat first). Why: F2/F5. Validate: hand the app to two people cold and see whether they can say what they need within 30 seconds.
3. **One-tap relay setup (2 days).** The relay prints a QR or link with address and token that opens ypod and fills Settings; ship a docker-compose including Tailscale; build and run the Docker image once. Why: F3, the biggest burden is typing and wiring. Validate: time a person who has Docker from 'git clone' to playing; target under 15 minutes.
4. **Build and test the Apple Shortcut (half a day on a Mac), and fix the iPhone sharing copy.** Why: F4, it is the headline feature and does not exist. Validate: Share > Play in ypod from Safari in the simulator and on the real phone, and check whether it opens Safari or the Home Screen app.
5. **Sleep timer, plus a spike on a podcast-feed route (`/v1/feed`).** The timer is a small, expected feature for screen-off listening. The spike: have the relay serve a private RSS feed for a playlist and subscribe to it in Overcast. Why: a dramatically more reliable iOS path if R1 fails or auto-advance is poor. Validate: does Overcast play it locked, with downloads.

Explicitly do NOT: build a hosted relay or any shared infrastructure; add downloads, offline listening or export; add search, history, subscriptions or accounts (all need a backend or invite the ToS problem); move to a custom domain or announce before item 1 passes; invest further in failover for free servers; add more source types; add reordering or other queue polish; pursue the App Store; write more UX documentation before the product is validated.

Success metrics a project with no backend and no analytics can observe: (1) the owner uses it weekly for 4 weeks in place of another way of listening; (2) number of GitHub stars, issues and forks that mention a successful setup (an issue 'it works' counts); (3) a short, public 'it worked for me' thread or checkpoint list from at least 3 people other than the owner, each with a time-to-first-play; (4) the ratio of 'cannot connect' issues to 'works' issues; (5) the relay's own optional log line (a counter on the person's own machine, not sent anywhere) of requests per day, which each user can report; (6) the number of days between a yt-dlp breakage report and a fix in the docs.

## (d) What I could not verify, and how that limits confidence

- No real iPhone and no iOS Simulator: I could not check lock-screen playback, track changes while locked, Safari's duration anomaly, the Shortcut flow, the standalone-versus-Safari behaviour after the Shortcut, or the Paste clipboard prompt. My central judgement (F1, F7) is therefore a reasoned risk, not a measured failure. A pass would raise my confidence in the product considerably; a failure would move the plan to the podcast-feed route.
- No real YouTube: all my runs used the mock relay and mock Invidious servers. I did not test yt-dlp, the Docker image, or the free server pool. The claim that free servers are unreliable rests on the project's own probing notes from 2026-11-09, which is a snapshot I could not refresh.
- No users: my estimates of setup time and who can finish it are derived from reading relay.md, not from watching anyone. Treat the 30 to 90 minutes and the 'typical user cannot' as informed estimates.
- I did not review the code for security or correctness beyond what the docs and the running app show, and I did not run the full e2e suite (the checkpoint reports 41 end-to-end and 48 unit tests passing; I did not rerun them).
- Screenshots are Chromium at 390x844 (the first set with an iPhone user agent, the second with the default one); they show layout and wording, not Safari rendering. Shots 1, 3 and 5 were taken with the install tip not yet dismissed, which is the true first-run state.

## Verdict on PR #2 (sharing help becomes a permanent collapsed FAQ)

Good decision in principle, with two changes.

Good: the previous device-specific cards appeared and disappeared with the view and the platform, so the app looked different per phone and per screen, which is hard to test and hard to describe in docs. One consistent place, native `details`, and no user-agent sniffing hiding content (the phone only changes order) is simpler and matches the 'reuse before inventing' principle. Wording as questions is clear. Tests were rewritten to match, including that the FAQ stays through load and play.

Change 1: do not let it carry the iPhone entry point. On iPhone the Shortcut is the main way into the app, and right now the answer is a no-Shortcut fallback hidden below a collapsed question under the queue (screenshot 5 shows it below a long queue and the install tip). Either keep one short visible line on the start screen ("On iPhone: share to ypod with the Shortcut" with the button once it exists) or make the first question open by default on the start view only. A collapsed FAQ is right for a thing that is learned once; the install-and-share step is a first-run step.
Change 2: fix the copy, not just the layout. The Apple answer currently says "Add ypod to your Home Screen, copy a YouTube link, open ypod and tap Paste", which is a no-sharing answer under a 'How do I share' question. Rename the question honestly for as long as there is no Shortcut ("How do I get a link into ypod from my iPhone?"). Also, as the Shortcut is not built, the README's 'Share a link to it' section should say so up front.

Minor: the Android answer assumes the install-from-browser flow; fine. The queue's 'Clear what's up next' button and the install tip both sit above the FAQ and the page grows long on the playing view, so keep the FAQ out of the playing view if space is a concern (it takes 2 rows, which is acceptable).

Merge it, then do the two copy/visibility changes in the same PR or the next one. It is a small matter next to roadmap items 1 to 4.
