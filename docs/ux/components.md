# Interface components

ypod looks like a clean, well-made web page that uses the browser's own elements, in the same system as [FediTap](https://github.com/kasparsd/fedi-tap/blob/main/docs/ux/components.md): monochrome, outlines instead of fills, no decoration. All of it is in [`src/app.css`](../../src/app.css), one file.

## Principles

- **Reuse before inventing.** Style the HTML elements first (`h1`, `p`, `label`, `input`, `button`, `details`, `dialog`). A class exists only where an element alone can't do the job: `.row`, `.field`, `.actions`, `.list`, `.card`, `.problem`, `.quiet`, `.primary`, `.bare`, `.dock`.
- **Monochrome.** System colours only (`Canvas`, `CanvasText` and mixes of the two), light and dark from `color-scheme`. There is no brand colour: the one filled button on a screen area is `CanvasText` with a `Canvas` label, so the primary action is the inverted one. The only other colour is the red of an error.
- **One prominent action per screen area.** Whatever the person should do next is the filled button: Load while the field is the thing to act on, Play once a link has been read (Load is then a bordered button), Continue, Connect, and the player's play/pause. Everything else that acts is a bordered, tinted button.
- **No decoration.** No shadows, gradients, emoji, tinted boxes or side borders. A tint means "this can be pressed". A card holds one object: the link just read, or the queue to continue. Only two things are boxes: **inputs** (bordered, untinted) and **buttons** (bordered, tinted). Nothing else may look like either. A list of things to choose from (a playlist's videos, the queue, the sources) is **rows**, not a stack of bordered bars: no border or tint at rest, a hairline between rows, a tint only while hovered or pressed. The current row (the selected source, the playing queue item) is bold with a mark in front of it (a check, or the play symbol), `aria-current="true"` on the button itself, never an outline or a stripe on one edge.
- **State is told in one place each.** A notice is a **pill** laid over the bottom of the screen, above the player when there is one (`.pill`, `role="status"`): inverted colours, no room in the page, so nothing moves when one comes or goes; progress ("Loading…", "Buffering…") stays until it is done, a result goes by itself after a few seconds, and the slow-server notice carries its Cancel; an error is the `.problem` card (a danger outline, a bold first line, what to do in a `details`, buttons); a source's health is words ("Answers", "Not responding"), not a coloured dot.
- **Two font sizes** (1rem, 0.875rem), **two weights** (400, 600), **four spaces** (0.5, 1, 1.5, 2.5rem), **one radius** (0.5rem), **one border** (1px, `CanvasText` at 45%), **one focus ring** (2px `CanvasText`).
- **44 px targets, `rem` sizes, system fonts.** The root font size is left unset and the page says `<meta name="text-scale" content="scale">`, so the phone's text size applies where the browser supports it, and `rem` scales it everywhere else. `prefers-contrast: more` makes lines, supportive text and button fills stronger.
- **No inline styles.** The CSP forbids them and `npm run check` fails on them.

## Parts

| Part | Element and classes |
|---|---|
| Header | `header.row`: the name as an `h1` at body size and weight 600, and a bare **Settings** button. The active source is shown inside Settings, not in the header. A pulsing dot shows while a link is read |
| Link field | `.field`: an input with a small Paste button inside its trailing end, then the primary Load |
| Loaded link | `section.card`: kind and title, a primary Play (Play all for a list), a full-width **More from {channel}** button with a chevron right under it, and `.actions` (Play next, Add to queue, Clear). A playlist or channel shows its videos as `ul.list.rows.items`, a scrolling list of rows (title in full, length at the end); a tap starts there |
| Problem | `.problem`, with `role="alert"` |
| Notice | `.pill`: a fixed inverted pill over the bottom edge, above the player |
| Loading | `.card.skeleton`: grey bars the size of the card about to arrive, in its place, so what is below doesn't jump |
| Player | `.dock`, fixed to the bottom on the page's own colour with a rule above it. Transport buttons are `.bare`; play/pause is the round primary; speed is a native `select` (one tap, the system picker) styled like a button |
| Queue | `details` with `ol.list.rows.queue`: rows with a hairline between them, the current one bold with a play mark, each with a bare Remove (never on the one playing), and Clear what's up next. No reordering: Play next puts something where it should go, and dragging is poor on touch |
| Help | `section.help`: native `details` as questions ("How do I share a link from my iPhone, iPad or Mac?", "…from Android?"), a hairline between them, collapsed until asked. Always on every screen, the same on every device; only the order follows the phone |
| Settings | A bottom-docked `dialog` with `ul.list`: rows: a pick button (check mark on the selected one, name, kind and health) with Check and Remove buttons under it |

New screens are built from these before anything new is added. A new class needs a screen that can't be built without it.

## Accessibility

- **Announce, then move focus.** The pill (`.pill`, `role="status"`) says what happened: "Loading…", "Loaded First song by Alice Audio.", "Added to the queue.", "Finished." It is always in the page; empty, it is clipped out of view, never `display: none`, so what is put into it is announced. The error card is `role="alert"` and is not also a live region.
- **Focus is never left on `<body>`.** After a link is read, focus goes to Play. After Play, Play next or Add to queue it goes to the player's play/pause button. Cancelling returns it to Load. The player sits in the page before the queue, so a long queue doesn't come before it in the tab order.
- **The docked player never covers focus.** `scroll-padding-block-end` equals the room the page keeps for it, and the player's controls wrap at large text instead of running off the screen.
- **Names carry what is shown.** The seek slider has `aria-valuetext` ("1:05 of 3:20"), the skip buttons are named "−15 seconds" and "+30 seconds", and the per-source buttons name their source ("Check home.example.net").
- **Fields name their own errors.** A refused token marks the token field, not the server field; each field points at the error with `aria-describedby`. The token field takes focus when it appears.
- **Forced colours.** The filled button keeps its inverted look with `forced-color-adjust: none`, because the backplate the browser paints behind its label would otherwise match the label.
- **The sheet** is a native `dialog`: Escape and a tap on the backdrop close it and focus returns to what opened it. Removing a source asks first.

## Stability

Nothing the person is looking at moves because something else loaded.

- **Notices don't take room.** They are the fixed pill, never a line in the page.
- **A control keeps its size.** Load says "Load" always (busy shows in the pulse dot and the pill, and the button is disabled), so the field beside it doesn't resize.
- **A placeholder holds the card's place.** While a link is read, a skeleton card of about the same height sits where the card will arrive; the card takes exactly its position.
- **The start copy gives its place to the placeholder, a problem, or the card, never to a gap.**
- **Tested:** `e2e/normal/a11y.spec.js` measures the form's position and size before and during a load, and that the card arrives at the placeholder's top.
