# Interface components

ypod looks like a clean, well-made web page that uses the browser's own elements, in the same system as [FediTap](https://github.com/kasparsd/fedi-tap/blob/main/docs/ux/components.md): monochrome, outlines instead of fills, no decoration. All of it is in [`src/app.css`](../../src/app.css), one file.

## Principles

- **Reuse before inventing.** Style the HTML elements first (`h1`, `p`, `label`, `input`, `button`, `details`, `dialog`). A class exists only where an element alone can't do the job: `.row`, `.field`, `.actions`, `.list`, `.card`, `.problem`, `.quiet`, `.primary`, `.bare`, `.dock`.
- **Monochrome.** System colours only (`Canvas`, `CanvasText` and mixes of the two), light and dark from `color-scheme`. There is no brand colour: the one filled button on a screen area is `CanvasText` with a `Canvas` label, so the primary action is the inverted one. The only other colour is the red of an error.
- **One prominent action per screen area.** Load, Play, Continue, Connect and the player's play/pause are filled. Everything else that acts is a bordered, tinted button.
- **No decoration.** No shadows, gradients, emoji, tinted boxes or side borders. A tint means "this can be pressed". A card holds one object: the link just read, or the queue to continue. The current choice (the selected source, the playing queue row) is a full outline in `CanvasText`, bold, and a check mark where there is room, never a stripe on one edge.
- **State is told in one place each.** A status is one quiet line under the form (`role="status"`); an error is the `.problem` card (a danger outline, a bold first line, what to do in a `details`, buttons); a source's health is words ("Answers", "Not responding"), not a coloured dot.
- **Two font sizes** (1rem, 0.875rem), **two weights** (400, 600), **four spaces** (0.5, 1, 1.5, 2.5rem), **one radius** (0.5rem), **one border** (1px, `CanvasText` at 45%), **one focus ring** (2px `CanvasText`).
- **44 px targets, `rem` sizes, system fonts.** The browser's text size scales everything.
- **No inline styles.** The CSP forbids them and `npm run check` fails on them.

## Parts

| Part | Element and classes |
|---|---|
| Header | `header.row`: the name as an `h1` at body size and weight 600, and the source as a `.bare` button with a caret. A pulsing dot shows while a link is read |
| Link field | `.field`: an input with a small Paste button inside its trailing end, then the primary Load |
| Loaded link | `section.card`: kind and title, a primary Play, and `.actions` (Play next, Add to queue, Clear) |
| Problem | `.problem`, with `role="alert"` |
| Player | `.dock`, fixed to the bottom on the page's own colour with a rule above it. Transport buttons are `.bare`; play/pause is the round primary; speed is bordered |
| Queue | `details` with `ol.list.queue`: borderless rows until one is current |
| Settings | A bottom-docked `dialog` with `ul.list`: a pick button (check mark, name, kind and health) with Check and Remove beside it |

New screens are built from these before anything new is added. A new class needs a screen that can't be built without it.
