// Demo tour engine: plays a scripted walk-through of a web app for a screen recording.
// Generic on purpose: it knows nothing about the product. A steps file (see README.md) says what
// to click and type and what the caption says. Plain DOM, no React, no dependencies.
//
// It finds elements the way a person would (button text, link text, field label), moves a visible
// cursor to them, rings them, clicks or types, and waits for the real UI to answer. If an element
// or a result doesn't show up in time, it stops with a plain message instead of going on.
//
// On screen: a caption with no box at the top, under the page header, in space the page gives up
// for it (it covers nothing; once scrolled it sticks to the top on a ground-coloured strip), and a
// small one-line label beside the ringed element, placed so it never covers that element.

export type Ctx = {
  /** Values a step saved for later steps (for example an ID read from the page). */
  vars: Record<string, string>;
};

export type Dyn<T> = T | ((ctx: Ctx) => T);

export type Target = {
  /** CSS selector. Combine with `text` to filter the matches by their text. */
  css?: string;
  /** Visible text of a button, link or summary (exact, spaces collapsed). */
  text?: string;
  /** Which elements `text` looks at. Default: links, buttons and summaries. */
  kind?: "button" | "link" | "any";
  /** Match `text` anywhere in the element's text instead of exactly. */
  contains?: boolean;
  /** A form field, found by the start of its <label> text. */
  label?: string;
  /** Only search inside this CSS selector. */
  within?: string;
  /** Use the last match instead of the first. */
  last?: boolean;
  /** Plain name for error messages, e.g. 'the "Save project" button'. */
  name?: string;
};

export type Action =
  /** Navigate inside the app: click `via` or a visible link to `href`; `direct` (or no link) calls navigate(href). */
  | { do: "goto"; href: Dyn<string>; via?: Target; direct?: boolean; fail?: string }
  | { do: "click"; target: Target; say?: Dyn<string>; timeout?: number; fail?: string }
  /**
   * Type into an input or textarea. `delay` is ms per character (default: pace.type).
   * `quick` fills the field at once without moving the cursor (for secondary fields).
   */
  | { do: "type"; target: Target; text: Dyn<string>; delay?: number; quick?: boolean; say?: Dyn<string>; fail?: string }
  /** Wait until the target is on screen and/or `until` returns true. */
  | { do: "waitFor"; target?: Target; until?: (ctx: Ctx) => boolean; timeout?: number; fail: string }
  /** Scroll to the target, point at it and ring it for `ms`, with an optional one-line label. */
  | { do: "highlight"; target: Target; ms?: number; say?: Dyn<string>; timeout?: number; fail?: string }
  /** Change the caption mid-step, then hold for reading (`hold`, default pace.caption; 0 when a highlight follows). */
  | { do: "caption"; now?: Dyn<string>; next?: Dyn<string>; hold?: number }
  | { do: "pause"; ms: number }
  /** Run code (reset data, read a value into ctx.vars). Throw an Error to stop with its message. */
  | { do: "run"; fn: (ctx: Ctx) => unknown | Promise<unknown>; fail?: string };

export type Step = {
  /** Short title. Shown as "Next: <title>" while the step before runs. */
  title: string;
  /** Caption while the step runs. Default: the title. */
  now?: Dyn<string>;
  /** Override the "Next:" text. Default: the next step's title. */
  next?: Dyn<string>;
  actions: Action[];
};

/** Timing in ms. Slower numbers make a calmer recording; check the total still fits. */
export type Pace = {
  /** Cursor travel time. */
  move: number;
  /** Wait for smooth scrolling before the cursor moves. */
  scroll: number;
  /** Pause after a click lands. */
  afterClick: number;
  /** Default ms per typed character. */
  type: number;
  /** Hold at the start of each step, so its caption can be read. */
  step: number;
  /** Default hold after a mid-step caption. */
  caption: number;
};

export const DEFAULT_PACE: Pace = { move: 750, scroll: 450, afterClick: 450, type: 40, step: 1600, caption: 2200 };

export type TourOptions = {
  steps: Step[];
  /** Client-side navigation (e.g. Next.js router.push). Never a full page load: that ends the tour. */
  navigate: (href: string) => void;
  /** Closing caption, left on the caption line after the last step. */
  doneText?: Dyn<string>;
  /** Default wait for elements, in ms. */
  timeout?: number;
  pace?: Partial<Pace>;
  /**
   * CSS selector of the element the caption sits under (usually the page header). The engine
   * reserves the caption's height as a bottom margin on it. Missing: the caption sits at the top.
   */
  captionUnder?: string;
};

class Stop extends Error {}

const STYLE = `
html[data-demo-tour]{scroll-padding-top:var(--demo-tour-caption,0px)}
.dt-root{position:fixed;inset:0;pointer-events:none;z-index:2147483000;font-family:var(--font-sans),system-ui,sans-serif}
.dt-bar{position:fixed;left:0;right:0;top:0;display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 20px 14px;text-align:center;background:var(--color-ground);pointer-events:auto}
.dt-now{max-width:1100px;font-size:26px;line-height:1.25;font-weight:700;color:var(--color-accent);text-wrap:balance}
.dt-meta{display:flex;flex-wrap:wrap;justify-content:center;column-gap:10px;font-size:15px;line-height:1.35;color:var(--color-muted)}
.dt-meta>span+span::before{content:"\\00b7";margin-right:10px}
.dt-step{font-variant-numeric:tabular-nums}
.dt-k{font-weight:600}
.dt-bar.dt-stop .dt-now{color:var(--color-danger)}
.dt-cursor{position:fixed;left:0;top:0;width:28px;height:28px;filter:drop-shadow(0 1px 2px color-mix(in srgb,var(--color-text) 40%,transparent))}
.dt-ring{position:fixed;border:2px solid var(--color-accent);border-radius:8px;box-shadow:0 0 0 4px color-mix(in srgb,var(--color-accent) 18%,transparent);opacity:0;transition:opacity .2s ease}
.dt-on{opacity:1}
.dt-say{position:fixed;left:0;top:0;max-width:340px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:3px 10px;border-radius:999px;background:var(--color-accent);color:var(--color-accent-contrast);font-size:14px;font-weight:500;opacity:0;transition:opacity .2s ease}
.dt-tap{position:fixed;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:999px;background:color-mix(in srgb,var(--color-accent) 40%,transparent);animation:dt-tap .5s ease-out forwards}
@keyframes dt-tap{from{transform:scale(.3);opacity:1}to{transform:scale(1.4);opacity:0}}
@media (max-width:640px){.dt-now{font-size:19px}.dt-meta{font-size:13px}.dt-esc{display:none}}
`;

const CURSOR_SVG =
  '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M4 2.5v17.2l4.7-4.4 3 6.7 3-1.3-3-6.6h6.4z" fill="var(--color-text)" stroke="var(--color-surface)" stroke-width="1.6" stroke-linejoin="round"/></svg>';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = cls;
  parent?.appendChild(node);
  return node;
}

function textOf(node: Element): string {
  return ((node as HTMLElement).innerText ?? node.textContent ?? "").replace(/\s+/g, " ").trim();
}

function visible(node: Element): boolean {
  const r = node.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(node).visibility !== "hidden";
}

export function describe(t: Target): string {
  if (t.name) return t.name;
  if (t.label) return `the "${t.label}" field`;
  if (t.text) return `"${t.text}"`;
  return "the next item";
}

export function find(t: Target, root: ParentNode = document): HTMLElement | null {
  const scope = t.within ? root.querySelector(t.within) : root;
  if (!scope) return null;
  let list: Element[];
  if (t.label) {
    list = Array.from(scope.querySelectorAll("label"))
      .filter((l) => textOf(l).startsWith(t.label as string))
      .map((l) => l.control ?? (l.htmlFor ? document.getElementById(l.htmlFor) : null))
      .filter((n): n is HTMLElement => !!n);
  } else {
    const sel =
      t.css ?? (t.kind === "button" ? "button,[role=button]" : t.kind === "link" ? "a[href]" : "a[href],button,[role=button],summary");
    list = Array.from(scope.querySelectorAll(sel));
    if (t.text) {
      const want = t.text;
      list = list.filter((n) => (t.contains ? textOf(n).includes(want) : textOf(n) === want));
    }
  }
  list = list.filter((n) => visible(n) && !n.closest(".dt-root"));
  return ((t.last ? list[list.length - 1] : list[0]) as HTMLElement | undefined) ?? null;
}

/** Arms the tour: nothing shows until the first click anywhere, which plays it. Returns a function that removes it. */
export function startTour(opts: TourOptions): () => void {
  const ctx: Ctx = { vars: {} };
  const timeout = opts.timeout ?? 10000;
  const pace: Pace = { ...DEFAULT_PACE, ...opts.pace };
  let stopped = false;
  let finished = false;
  let ringTarget: HTMLElement | null = null;
  let raf = 0;

  const style = document.createElement("style");
  style.textContent = STYLE;
  document.head.appendChild(style);
  const root = el("div", "dt-root", document.body);
  document.documentElement.dataset.demoTour = "on";

  // No start screen: the page looks normal until the first click anywhere (see swallow() below).
  let started = false;

  // Caption line, cursor, ring, pointer label (all hidden until the tour starts)
  const bar = el("div", "dt-bar", root);
  bar.setAttribute("role", "status");
  bar.setAttribute("aria-live", "polite");
  bar.hidden = true;
  // Line 1: "Now: ..." large, bold, accent. Line 2, small and muted: step · Next: ... · Esc stops.
  const nowEl = el("div", "dt-now", bar);
  const metaEl = el("div", "dt-meta", bar);
  const stepEl = el("span", "dt-step", metaEl);
  const nextEl = el("span", "dt-next", metaEl);
  const escEl = el("span", "dt-esc", metaEl);
  escEl.textContent = "Esc stops";
  let under: HTMLElement | null = null; // the element the caption sits under, with its margin reserved
  let reserved = -1;
  const cursor = el("div", "dt-cursor", root);
  cursor.innerHTML = CURSOR_SVG;
  cursor.hidden = true;
  cursor.style.transition = `transform ${pace.move}ms cubic-bezier(.3,.7,.3,1)`;
  const ring = el("div", "dt-ring", root);
  const say = el("div", "dt-say", root);
  let cx = window.innerWidth / 2;
  let cy = window.innerHeight - 80;
  cursor.style.transform = `translate(${cx}px,${cy}px)`;

  const val = <T,>(v: Dyn<T> | undefined): T | undefined => (typeof v === "function" ? (v as (c: Ctx) => T)(ctx) : v);

  function labelled(node: HTMLElement, key: string, text: string) {
    node.textContent = "";
    el("span", "dt-k", node).textContent = `${key}: `;
    node.append(text);
  }

  function setNow(text: string) {
    labelled(nowEl, "Now", text);
  }

  function setNext(text: string | undefined) {
    nextEl.hidden = !text;
    if (text) labelled(nextEl, "Next", text);
  }

  // Reserve the caption's height under the anchor element (or at the top of the page), so it
  // covers nothing at the top of the page.
  function reserve(h: number) {
    if (h === reserved) return;
    reserved = h;
    if (opts.captionUnder && (!under || !under.isConnected)) under = document.querySelector<HTMLElement>(opts.captionUnder);
    if (under) under.style.marginBottom = h ? `${h}px` : "";
    else document.body.style.paddingTop = h ? `${h}px` : "";
    document.documentElement.style.setProperty("--demo-tour-caption", `${h}px`);
  }

  // Keep the caption under the anchor (stuck to the top once that scrolls away; its ground-coloured
  // strip then keeps the space clear), keep the ring and its label on the element.
  function frame() {
    const vw = window.innerWidth;
    const barH = bar.hidden ? 0 : bar.offsetHeight;
    reserve(barH);
    const anchorBottom = under && under.isConnected ? under.getBoundingClientRect().bottom : 0;
    const top = Math.max(0, anchorBottom);
    bar.style.top = `${top}px`;
    const minY = top + barH + 8;
    if (ringTarget && ringTarget.isConnected) {
      const r = ringTarget.getBoundingClientRect();
      const box = { left: r.left - 6, top: r.top - 6, right: r.right + 6, bottom: r.bottom + 6 };
      Object.assign(ring.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.right - box.left}px`, height: `${box.bottom - box.top}px` });
      if (say.textContent) {
        // Right, left, above, below: the first spot that fits on screen. None fits: hide it.
        const w = say.offsetWidth;
        const h = say.offsetHeight;
        const maxY = window.innerHeight - 8;
        const midY = (box.top + box.bottom) / 2 - h / 2;
        const clampX = (x: number) => Math.min(Math.max(x, 8), vw - w - 8);
        const spots = [
          { x: box.right + 12, y: midY },
          { x: box.left - 12 - w, y: midY },
          { x: clampX(box.left), y: box.top - 10 - h },
          { x: clampX(box.left), y: box.bottom + 10 },
        ];
        const spot = spots.find((s) => s.x >= 8 && s.x + w <= vw - 8 && s.y >= minY && s.y + h <= maxY);
        if (spot) {
          say.style.transform = `translate(${spot.x}px,${spot.y}px)`;
          say.style.opacity = "1";
        } else say.style.opacity = "0";
      }
    }
    raf = requestAnimationFrame(frame);
  }

  function wait(ms: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const end = Date.now() + ms;
      const tick = () => {
        if (stopped) return reject(new Stop("stopped"));
        if (Date.now() >= end) return resolve();
        setTimeout(tick, Math.min(50, end - Date.now()));
      };
      tick();
    });
  }

  async function waitFor(check: () => boolean, ms: number, message: string) {
    const end = Date.now() + ms;
    while (!check()) {
      if (Date.now() > end) throw new Stop(message);
      await wait(100);
    }
  }

  async function waitEl(t: Target, ms: number, message: string, enabled = false): Promise<HTMLElement> {
    let found: HTMLElement | null = null;
    await waitFor(
      () => {
        found = find(t);
        return !!found && !(enabled && (found as HTMLButtonElement).disabled);
      },
      ms,
      message,
    );
    return found as unknown as HTMLElement;
  }

  async function point(node: HTMLElement, label: string | undefined, atStart = false) {
    node.scrollIntoView({ block: "center", behavior: "smooth" });
    await wait(pace.scroll);
    const r = node.getBoundingClientRect();
    cx = atStart ? r.left + Math.min(28, r.width / 2) : r.left + r.width / 2;
    cy = r.top + Math.min(r.height / 2, 22);
    cursor.hidden = false;
    cursor.style.transform = `translate(${cx - 4}px,${cy - 3}px)`;
    ringTarget = node;
    say.textContent = label ?? "";
    say.style.opacity = "0";
    ring.classList.add("dt-on");
    await wait(pace.move + 100);
  }

  function unring() {
    ringTarget = null;
    ring.classList.remove("dt-on");
    say.textContent = "";
    say.style.opacity = "0";
  }

  async function click(node: HTMLElement, label?: string) {
    const text = textOf(node);
    await point(node, label ?? (text && text.length <= 40 ? `Click "${text}"` : "Click"));
    const tap = el("div", "dt-tap", root);
    Object.assign(tap.style, { left: `${cx}px`, top: `${cy}px` });
    setTimeout(() => tap.remove(), 550);
    await wait(200);
    node.click();
    await wait(pace.afterClick);
    unring();
  }

  function setValue(node: HTMLInputElement | HTMLTextAreaElement, value: string) {
    // React and similar libraries watch the native setter, so set it there and fire "input".
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node), "value")?.set;
    if (setter) setter.call(node, value);
    else node.value = value;
    node.dispatchEvent(new Event("input", { bubbles: true }));
  }

  async function typeInto(node: HTMLElement, text: string, delay: number, quick: boolean, label?: string) {
    if (!(node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement)) throw new Stop("That field can't be typed into.");
    if (quick) {
      setValue(node, text);
      await wait(150);
      return;
    }
    await point(node, label ?? "Typing", true);
    node.focus();
    setValue(node, "");
    if (delay <= 0) setValue(node, text);
    else {
      // Several characters per tick for very short delays, so the browser keeps up.
      const step = Math.max(1, Math.round(16 / delay));
      for (let i = step; i < text.length + step; i += step) {
        setValue(node, text.slice(0, i));
        node.scrollTop = node.scrollHeight;
        await wait(delay * step);
      }
    }
    await wait(400);
    unring();
  }

  async function perform(a: Action) {
    switch (a.do) {
      case "pause":
        return wait(a.ms);
      case "caption": {
        const nowText = val(a.now);
        if (nowText !== undefined) setNow(nowText);
        if (a.next !== undefined) setNext(val(a.next));
        return wait(a.hold ?? pace.caption);
      }
      case "run":
        try {
          await a.fn(ctx);
        } catch (e) {
          if (e instanceof Stop) throw e;
          throw new Stop(a.fail ?? (e instanceof Error && e.message ? e.message : "A step didn't work."));
        }
        return;
      case "goto": {
        const href = val(a.href) as string;
        const link = a.direct ? null : find(a.via ?? { css: `a[href="${href}"]` });
        if (link) await click(link);
        else if (a.via && !a.direct) throw new Stop(a.fail ?? `Couldn't find ${describe(a.via)} on this page.`);
        else opts.navigate(href);
        const path = href.split("?")[0];
        await waitFor(() => window.location.pathname === path, timeout, a.fail ?? `The page ${path} didn't open.`);
        await wait(400);
        return;
      }
      case "click": {
        const node = await waitEl(a.target, a.timeout ?? timeout, a.fail ?? `Couldn't find ${describe(a.target)} on this page.`, true);
        return click(node, val(a.say));
      }
      case "type": {
        const node = await waitEl(a.target, timeout, a.fail ?? `Couldn't find ${describe(a.target)} on this page.`);
        return typeInto(node, val(a.text) as string, a.delay ?? pace.type, !!a.quick, val(a.say));
      }
      case "highlight": {
        const node = await waitEl(a.target, a.timeout ?? timeout, a.fail ?? `Couldn't find ${describe(a.target)} on this page.`);
        await point(node, val(a.say));
        await wait(a.ms ?? 2000);
        unring();
        return;
      }
      case "waitFor": {
        const t = a.target;
        const until = a.until;
        return waitFor(() => (!t || !!find(t)) && (!until || until(ctx)), a.timeout ?? timeout, a.fail);
      }
    }
  }

  async function play() {
    const { steps } = opts;
    bar.hidden = false;
    raf = requestAnimationFrame(frame);
    const t0 = Date.now();
    try {
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        stepEl.textContent = `Step ${i + 1}/${steps.length}`;
        setNow(val(s.now) ?? s.title);
        setNext(val(s.next) ?? steps[i + 1]?.title);
        await wait(pace.step);
        for (const a of s.actions) await perform(a);
      }
      finished = true;
      stepEl.textContent = "Done";
      nowEl.textContent = val(opts.doneText) ?? "That's the whole flow.";
      setNext(undefined);
      escEl.textContent = "Esc closes";
    } catch (e) {
      finished = true;
      bar.classList.add("dt-stop");
      stepEl.textContent = "Stopped";
      nowEl.textContent = stopped ? "Demo stopped." : e instanceof Error ? e.message : "Something went wrong.";
      setNext(undefined);
      escEl.textContent = "Esc closes";
    } finally {
      unring();
      cursor.hidden = true;
      // For timing the run while editing steps.
      console.info(`Demo tour: ${Math.round((Date.now() - t0) / 1000)} s`);
    }
  }

  function remove() {
    stopped = true;
    cancelAnimationFrame(raf);
    document.removeEventListener("keydown", onKey, true);
    unlisten();
    root.remove();
    style.remove();
    delete document.documentElement.dataset.demoTour;
    reserve(0);
    document.documentElement.style.removeProperty("--demo-tour-caption");
  }

  function onKey(e: KeyboardEvent) {
    if (e.key !== "Escape") return;
    // Not started yet or finished: close everything. While playing: stop after the current action.
    if (!started || finished) return remove();
    stopped = true;
  }

  // The first click anywhere starts the tour. That whole click (pointerdown, mousedown, mouseup,
  // click) is swallowed in the capture phase, so it doesn't activate anything on the page.
  const swallowTypes = ["pointerdown", "mousedown", "pointerup", "mouseup", "click"] as const;
  function swallow(e: Event) {
    if (!e.isTrusted) return; // the tour's own clicks always pass
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (e.type === "pointerdown" && !started) {
      started = true;
      setTimeout(unlisten, 1000); // in case the gesture never ends in a click (a drag)
      void play();
    }
    // The click event ends the gesture; after it the page gets clicks again.
    if (e.type === "click") unlisten();
  }
  function unlisten() {
    for (const t of swallowTypes) window.removeEventListener(t, swallow, true);
  }
  for (const t of swallowTypes) window.addEventListener(t, swallow, true);
  document.addEventListener("keydown", onKey, true);
  return remove;
}
