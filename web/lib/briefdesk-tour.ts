// BriefDesk demo tour. Open "/?demo=1"; the page looks normal, and the first click anywhere starts
// it. Product steps only; the engine is lib/demo-tour/engine.ts. Everything goes through the real
// forms and the real API, and every caption that states a result reads it from the page.
//
// Story: a courier company asks for delivery tracking. None of the 12 sample past projects is about
// delivery or GPS, so we add two delivery projects (they should match) and one photography site (it
// shouldn't), add the brief, run the real analysis, check a match, edit a question and decide.
//
// Time budget: 2 minutes including the real AI run (about 20 s). The engine logs the total to the
// console ("Demo tour: N s"). Too long: type less (more `quick` fills, shorter texts) before
// cutting a step or a hold.

import { api } from "@/lib/api";
import { find, type Ctx, type Pace, type Step, type TourOptions } from "@/lib/demo-tour/engine";

const PACE: Partial<Pace> = { move: 900, scroll: 500, afterClick: 550, type: 45, step: 1800, caption: 2600 };

const PROJECTS = [
  {
    title: "Live parcel tracking for a courier",
    client: "Courier company, 40 drivers",
    summary: "Drivers share live GPS from a phone app; customers see the van on a map with an arrival time.",
    capabilities: "Live GPS tracking, Arrival time estimates, Driver mobile app, Dispatch dashboard",
  },
  {
    title: "Route planning and proof of delivery for a grocery delivery service",
    client: "Grocery delivery start-up",
    summary:
      "Plans the day's delivery routes for 25 vans and re-plans when an order changes. Drivers take a photo at each drop as proof of delivery.",
    capabilities: "Route planning, Proof of delivery photos, Driver mobile app",
  },
  {
    title: "Portfolio website for a wedding photographer",
    client: "Wedding photographer",
    summary: "A fast gallery website with private client albums and a contact form for new enquiries.",
    capabilities: "Photo galleries, Private albums, Contact form",
  },
];

const BRIEF = {
  title: "Delivery tracking for our courier vans",
  client: "Regional courier company",
  budget: "EUR 18,000",
  text:
    "Customers keep calling to ask where their parcel is. Drivers should share their live location from a phone app, " +
    "customers should see the van on a map with an arrival time, and dispatch needs one screen with all 30 vans.",
};
const EDITED_QUESTION = "When do you need the driver app live?";

const evidence = "section[aria-labelledby='step-evidence']";
const questions = "section[aria-labelledby='step-questions']";
const decision = "section[aria-labelledby='step-decision']";

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function pageId(prefix: string): string {
  const id = decodeURIComponent(window.location.pathname.split("/").pop() ?? "");
  if (!id.startsWith(prefix)) throw new Error("The new record's ID didn't show up in the address.");
  return id;
}

function textIn(css: string): string {
  return document.querySelector(css)?.textContent ?? "";
}

// IDs of the matches the page shows right now.
function shownMatches(): string[] {
  const box = document.querySelector(evidence);
  if (!box) return [];
  return Array.from(box.querySelectorAll("ol > li"))
    .filter((li) => li.querySelector("a[href^='/projects/']"))
    .map((li) => li.querySelector(".font-mono")?.textContent?.trim() ?? "");
}

const isKeyword = (ctx: Ctx) => /keyword/i.test(ctx.vars.label ?? "");

// Captions stay under about 70 characters, so each fits on one line at 1440 px.

function matchCaption(ctx: Ctx): string {
  // Say "the AI" only when the page's own label says the AI ran (without a key the app uses keywords).
  const actor = isKeyword(ctx) ? "Keyword search" : "The AI";
  return `${actor} found ${plural(shownMatches().length, "matching past project", "matching past projects")}.`;
}

function whichCaption(ctx: Ctx): string {
  const found = shownMatches();
  const ours = [ctx.vars.p1, ctx.vars.p2].filter((id) => found.includes(id));
  const photo = found.includes(ctx.vars.p3);
  if (ours.length === 2 && !photo) return "Both delivery projects match; the photo site doesn't.";
  if (ours.length > 0) return `${ours.join(" and ")} ${ours.length === 1 ? "is" : "are"} ours. Each match has its reason.`;
  return "Each match comes with the reason it fits.";
}

// Saves one project through the real form. `show` types the main fields visibly; otherwise the
// fields fill at once and only the Save click is shown.
function addProject(i: number, show: boolean): Step["actions"] {
  const p = PROJECTS[i];
  return [
    show
      ? { do: "click", target: { text: "Add project", kind: "link" }, say: "Add a past project" }
      : { do: "goto", href: "/projects/new", direct: true },
    { do: "type", target: { css: "#title", name: "the Title field" }, text: p.title, quick: !show },
    { do: "type", target: { css: "#client_type", name: "the Client type field" }, text: p.client, quick: true },
    { do: "type", target: { css: "#summary", name: "the Summary field" }, text: p.summary, delay: 22, quick: !show },
    { do: "type", target: { css: "#capabilities", name: "the Capabilities field" }, text: p.capabilities, quick: true },
    { do: "click", target: { text: "Save project", kind: "button" } },
    {
      do: "waitFor",
      until: () => /^\/projects\/PRJ-/.test(window.location.pathname),
      timeout: 15000,
      fail: "The project wasn't saved.",
    },
    { do: "run", fn: (ctx) => void (ctx.vars[`p${i + 1}`] = pageId("PRJ-")) },
  ];
}

const steps: Step[] = [
  {
    title: "Start from a clean workspace",
    now: "Resetting the demo, then opening the project library.",
    actions: [
      {
        do: "run",
        fn: async () => {
          const res = await api("/workspace/reset", { method: "POST", fallback: "The demo workspace couldn't be reset." });
          if (!res.ok) throw new Error(res.message);
        },
      },
      { do: "goto", href: "/projects" },
      { do: "caption", now: "The past projects the analysis searches. None is about delivery.", hold: 0 },
      { do: "highlight", target: { css: "#projects-heading", name: "the project library" }, say: "Your past projects", ms: 2400 },
    ],
  },
  {
    title: "Add three past projects",
    now: "Adding a past project: live parcel tracking for a courier.",
    actions: [
      ...addProject(0, true),
      { do: "caption", now: "Two more: grocery delivery routes, and a photographer's website." },
      ...addProject(1, false),
      ...addProject(2, false),
    ],
  },
  {
    title: "Add a client's brief",
    now: "A courier company sends an inquiry. We add it as a brief.",
    actions: [
      { do: "goto", href: "/" },
      { do: "click", target: { text: "Add a brief", kind: "link", within: "section[aria-labelledby='own-data-heading']" } },
      { do: "type", target: { css: "#title", name: "the Title field" }, text: BRIEF.title, quick: true },
      { do: "type", target: { css: "#client_type", name: "the Client type field" }, text: BRIEF.client, quick: true },
      { do: "type", target: { css: "#budget", name: "the Budget field" }, text: BRIEF.budget, quick: true },
      { do: "type", target: { css: "#brief", name: "the Brief field" }, text: BRIEF.text, delay: 14, say: "The client's brief" },
      { do: "click", target: { text: "Save brief", kind: "button" } },
      {
        do: "waitFor",
        until: () => /^\/briefs\/INQ-/.test(window.location.pathname) && !!find({ text: "Run analysis", kind: "button" }),
        timeout: 15000,
        fail: "The brief wasn't saved.",
      },
      {
        do: "run",
        fn: (ctx) => {
          ctx.vars.brief = pageId("INQ-");
        },
      },
    ],
  },
  {
    title: "Run the analysis",
    now: "Running the analysis on the brief. About 20 seconds.",
    next: "See the matches and open one",
    actions: [
      { do: "click", target: { text: "Run analysis", kind: "button" } },
      {
        do: "waitFor",
        until: () =>
          !find({ text: "Running analysis...", kind: "button" }) &&
          (!!find({ text: "Run again", kind: "button" }) || !!find({ text: "Retry run", kind: "button" }) || !!document.querySelector(`${evidence} [role=alert]`)),
        timeout: 75000,
        fail: "The analysis didn't finish within 75 seconds.",
      },
      {
        do: "run",
        fn: (ctx) => {
          ctx.vars.label = document.querySelector(`${evidence} span.rounded-full.bg-subtle`)?.textContent?.trim() ?? "";
          const alert = document.querySelector(`${evidence} [role=alert]`)?.textContent?.trim();
          if (alert) throw new Error(alert);
          if (find({ text: "Retry run", kind: "button" })) throw new Error("The analysis didn't finish. The page offers \"Retry run\".");
          if (shownMatches().length === 0) throw new Error("No matching past project came back, so there's no source record to show.");
        },
      },
      { do: "caption", now: matchCaption, next: "Open a match to check its source record", hold: 0 },
      { do: "highlight", target: { css: `${evidence} ol`, name: "the matches" }, say: "Matches, each with the reason", ms: 2800 },
      { do: "caption", now: whichCaption, hold: 2600 },
      { do: "caption", now: "Every match links to the real record in your library.", hold: 0 },
      { do: "click", target: { text: "Open source record", kind: "link", within: evidence }, say: "Open the first match" },
      { do: "waitFor", until: () => window.location.pathname.startsWith("/projects/"), fail: "The source record didn't open." },
      {
        do: "caption",
        now: (ctx) => {
          const id = decodeURIComponent(window.location.pathname.split("/").pop() ?? "");
          const ours = [ctx.vars.p1, ctx.vars.p2, ctx.vars.p3].includes(id);
          return `This is ${id}, the record behind the match.${ours ? " We added it earlier." : ""}`;
        },
        next: "Back to the brief",
        hold: 0,
      },
      { do: "highlight", target: { css: "main h1", name: "the project record" }, say: "The source record", ms: 4000 },
      { do: "click", target: { css: "main a[href^='/briefs/']", name: "the link back to the brief" }, say: "Back to the brief" },
      { do: "waitFor", until: (ctx) => window.location.pathname === `/briefs/${ctx.vars.brief}`, fail: "The brief didn't open again." },
    ],
  },
  {
    title: "Check what's missing",
    now: (ctx) =>
      isKeyword(ctx)
        ? "Fixed rules list what the brief leaves open, with reasons."
        : "The AI lists what the brief leaves open, with reasons.",
    actions: [
      { do: "highlight", target: { css: `${questions} ul`, name: "the questions" }, say: "Questions to ask the client", ms: 3000 },
      { do: "caption", now: "We reword one question in our own words.", hold: 0 },
      { do: "click", target: { text: "Edit", kind: "button", within: questions }, say: "Edit this question" },
      { do: "type", target: { css: `${questions} textarea`, name: "the question box" }, text: EDITED_QUESTION, delay: 40 },
      { do: "click", target: { text: "Save question", kind: "button", within: questions } },
      {
        do: "waitFor",
        until: () => textIn(questions).includes("Edited by you"),
        fail: "The edited question wasn't saved.",
      },
      { do: "highlight", target: { text: "Edited by you", css: `${questions} span`, name: "the edited question" }, say: "Saved as your edit", ms: 2200 },
    ],
  },
  {
    title: "Decide: follow up",
    now: "We mark it for follow-up. The decision stays with us.",
    actions: [
      { do: "click", target: { text: "Mark for follow-up", kind: "button", within: decision } },
      {
        do: "waitFor",
        until: () => textIn(decision).includes("Nothing is sent to the client"),
        fail: "The decision wasn't saved.",
      },
      { do: "caption", now: "Nothing is sent to the client. You contact them yourself.", hold: 0 },
      { do: "highlight", target: { css: `${decision} .bg-success-soft`, name: "the note under the decision" }, say: "Nothing is sent", ms: 3000 },
    ],
  },
];

export const briefdeskTour: Omit<TourOptions, "navigate"> = {
  steps,
  pace: PACE,
  captionUnder: "header", // the site header; the caption sits right under it
  // Closing caption: "AI" only when the page's own label said the AI ran.
  doneText: (ctx) =>
    isKeyword(ctx)
      ? "Done: your own data, matched by keyword search, decided by you."
      : "Done: your own data, a real AI run, decided by you.",
  timeout: 10000,
};
