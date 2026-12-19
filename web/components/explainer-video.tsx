"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { btn } from "@/components/ui";

// 25-second explainer on "/". Opens once per browser (remembered in localStorage), and again from
// "Watch how it works". It's mounted only while open, so the page itself never loads the video.
const SEEN_KEY = "bd_explainer_seen";
const SRC = "/briefdesk-explainer.mp4";
const POSTER = "/briefdesk-explainer-poster.png";

function readSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function saveSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Private mode or storage off: the video may show again next visit. That's fine.
  }
}

function PlayIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4" fill="currentColor">
      <path d="M6.5 4.6v10.8a.6.6 0 0 0 .9.5l8.4-5.4a.6.6 0 0 0 0-1L7.4 4.1a.6.6 0 0 0-.9.5Z" />
    </svg>
  );
}

function VideoModal({ auto, onClose }: { auto: boolean; onClose: () => void }) {
  const titleId = useId();
  const video = useRef<HTMLVideoElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const latest = useRef({ onClose, auto });
  latest.current = { onClose, auto };
  const [muted, setMuted] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    first.current?.focus();
    const v = video.current;
    const noMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduced(noMotion);
    if (v) {
      v.muted = true;
      // Autoplay muted, never under reduced motion. A refused play() just leaves the play button.
      if (!noMotion) v.play().catch(() => undefined);
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return latest.current.onClose();
      if (e.key !== "Tab" || !dialog.current) return;
      // Keep Tab inside the dialog.
      const items = Array.from(dialog.current.querySelectorAll<HTMLElement>("button, video[controls]"));
      if (items.length === 0) return;
      const a = items[0];
      const z = items[items.length - 1];
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault();
        z.focus();
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault();
        a.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener?.isConnected && opener !== document.body) opener.focus();
    };
  }, []);

  // The sound button goes away when the video fails; keep focus inside the dialog.
  useEffect(() => {
    if (failed) first.current?.focus();
  }, [failed]);

  function soundOn() {
    const v = video.current;
    if (!v) return;
    v.muted = false;
    v.currentTime = 0;
    v.play().catch(() => undefined);
  }

  function soundOff() {
    if (video.current) video.current.muted = true;
  }

  function onError() {
    // Opened by itself on the first visit: close quietly so nothing blocks the page.
    if (latest.current.auto) latest.current.onClose();
    else setFailed(true);
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-text/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="bd-in flex max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col gap-4 overflow-y-auto rounded-lg border border-border bg-surface p-4 shadow-pop sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="text-lg font-semibold">
          How BriefDesk works <span className="font-normal text-muted">(25 s)</span>
        </h2>

        {failed ? (
          <p role="alert" className="rounded-md bg-danger-soft px-4 py-3 text-sm font-medium text-danger">
            The video didn&apos;t load. Close this and use the steps on the page instead.
          </p>
        ) : (
          <video
            ref={video}
            src={SRC}
            poster={POSTER}
            preload="metadata"
            playsInline
            muted
            controls
            aria-describedby={reduced ? `${titleId}-hint` : undefined}
            className="aspect-video w-full rounded-md bg-subtle"
            onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
            onEnded={onClose}
            onError={onError}
          >
            {/* Captions are burned into the video. */}
          </video>
        )}

        {reduced && !failed && (
          <p id={`${titleId}-hint`} className="-mt-2 text-sm text-muted">
            Press play to watch. Captions are in the video.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3">
          {!failed && (
            // One button whose label flips, so focus stays on it.
            <button ref={first} type="button" onClick={muted ? soundOn : soundOff} className={btn.secondary}>
              {muted ? "Sound on" : "Sound off"}
            </button>
          )}
          <button ref={failed ? first : undefined} type="button" onClick={onClose} className={btn.primary}>
            {failed ? "Close" : "Skip"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// The "Watch how it works" button, plus the modal. Add "?video=off" to the URL to stop the
// first-visit popup (for testing); the button still works.
export function ExplainerVideo() {
  const [open, setOpen] = useState<null | "auto" | "manual">(null);

  useEffect(() => {
    if (readSeen()) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("video") === "off" || params.get("demo") === "1") return;
    // Wait until the page has loaded, so the video never competes with the page's own requests.
    // Never during the demo tour (it sets data-demo-tour on <html>).
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = () => {
      timer = setTimeout(() => {
        if (!document.documentElement.dataset.demoTour) setOpen("auto");
      }, 400);
    };
    if (document.readyState === "complete") show();
    else window.addEventListener("load", show, { once: true });
    return () => {
      window.removeEventListener("load", show);
      if (timer) clearTimeout(timer);
    };
  }, []);

  function close() {
    saveSeen();
    setOpen(null);
  }

  return (
    <>
      <button type="button" onClick={() => setOpen("manual")} className={`${btn.quiet} -ml-2.5 w-fit`}>
        <PlayIcon />
        Watch how it works
      </button>
      {open && <VideoModal auto={open === "auto"} onClose={close} />}
    </>
  );
}
