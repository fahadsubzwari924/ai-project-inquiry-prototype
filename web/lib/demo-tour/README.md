# Demo tour

A self-running walk-through for screen recordings. Open a page with `?demo=1`. The page looks normal, with no start screen and no text. Start recording, then click anywhere. That first click only starts the tour and doesn't activate anything on the page. The tour then clicks, types and waits on its own. Esc stops it; before the start, or after the end, Esc removes everything.

What's on screen while it plays:
- A caption at the top, right under the page header (`captionUnder`), centred, with no box. "Now: ..." is large, bold and in the accent colour. Below it, smaller and muted: "Step n/N · Next: ... · Esc stops".
  - Its height is reserved as a bottom margin on the header, so at the top of the page it covers nothing.
  - Once the header scrolls away, the caption sticks to the top of the window. Its strip is the page's ground colour, so it still looks like no background and keeps its space clear.
  - `scroll-padding-top` keeps scrolled-to elements below it.
- A visible cursor, and a ring around the element being used.
- At most one small one-line label beside the ringed element (`say`). It goes to the right, left, above or below, whichever fits, and is hidden when none fits. It never covers the element.
- At the end, the caption line shows the closing text (`doneText`). There are no panels, cards or popups at any point.

`engine.ts` knows nothing about the product. Each prototype adds one steps file and a small gate component.

## Add it to another prototype

1. Copy this folder (`lib/demo-tour/`) as it is.
2. Write `lib/<product>-tour.ts`, which exports `{ steps, pace, doneText, captionUnder }` (see `lib/briefdesk-tour.ts`).
   - `doneText` can be a function of `ctx`.
   - `captionUnder` is a CSS selector for your header, for example `"header"`. Without it, the caption sits at the top of the page.
3. Copy `components/demo-tour-gate.tsx`, change its import to your steps file, and render `<DemoTourGate />` once in the root layout. The gate does nothing without `?demo=1`, and the tour code is only downloaded when the flag is there.

The look uses the template's theme variables (`--color-ground`, `--color-text`, `--color-muted`, `--color-accent`, `--color-accent-contrast`, `--color-danger`, `--font-sans`).

## Pace and time

Timing lives in one `pace` object, in ms:

| Field | Meaning | Default |
|---|---|---|
| `move` | Cursor travel time | 750 |
| `scroll` | Wait for smooth scrolling | 450 |
| `afterClick` | Pause after a click | 450 |
| `type` | Ms per typed character | 40 |
| `step` | Hold when a step starts | 1600 |
| `caption` | Hold after a mid-step caption | 2200 |

Use `hold: 0` on a caption that a `highlight` follows: the highlight's `ms` is the reading time. Give results longer highlights (3 to 5 s) than plain clicks.

When a run ends, the console prints `Demo tour: N s`. If it's too long, type less before you cut a step: use `quick: true` for secondary fields and shorter texts.

## Steps

A step is `{ title, now?, next?, actions }`.
- `title` is short. The step before shows it as "Next: <title>".
- `now` is the caption while the step runs (default: the title).
- `now` and `next` can be functions of `ctx`, so a caption can quote what the page shows.

Actions:

| Action | What it does |
|---|---|
| `{ do: "goto", href, via?, direct? }` | Clicks a visible link to `href` (or `via`, a target). With `direct: true`, or when there's no link, it calls `navigate(href)`. Waits for the new path. |
| `{ do: "click", target, say? }` | Waits until the target is visible and enabled, moves the cursor to it, rings it and clicks. The label defaults to `Click "<text>"`. |
| `{ do: "type", target, text, delay?, quick?, say? }` | Types into an input or textarea (`delay` ms per character, 0 fills at once). `quick: true` fills it without the cursor, for secondary fields. Works with React-controlled fields. |
| `{ do: "waitFor", target?, until?, timeout?, fail }` | Waits for an element and/or a condition. Stops the tour with `fail` if it doesn't happen. |
| `{ do: "highlight", target, ms, say? }` | Scrolls to the target, points at it and rings it for `ms`, with an optional one-line label. |
| `{ do: "caption", now?, next?, hold? }` | Changes the caption mid-step, then holds for reading (`pace.caption`, or `hold`). |
| `{ do: "pause", ms }` | Waits. |
| `{ do: "run", fn }` | Runs code, such as resetting demo data or saving an ID into `ctx.vars`. Throw an `Error` to stop with its message. |

Targets are found the way a person would find them:
- `{ text: "Save project", kind: "button" }`: exact visible text. Add `contains: true` for part of the text.
- `{ label: "Title" }`: a form field, found by the start of its label.
- `{ css: "#summary" }`: a CSS selector. Combine it with `text` to filter.
- `within: "<css>"` limits the search, `last: true` takes the last match, and `name` is the wording for error messages.

## Rules that keep a recording honest

- Go through the real UI and the real API. Never fake a result.
- Every caption that states a result reads it from the page (a function of `ctx` or the DOM), never a hard-coded number.
- After each action that should change the page, add a `waitFor` with a plain `fail` message. If the page doesn't respond, the tour stops and says why instead of clicking on.
- Navigate only inside the app (client-side). A full page load ends the tour.
- Captions are short and plain: what's happening now, what comes next. Labels (`say`) are a few words.
- Start the tour from the home page (for BriefDesk, `/?demo=1`). The first step resets the demo data.
