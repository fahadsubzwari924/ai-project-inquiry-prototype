"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

// "?demo=1" on any page starts the self-running demo tour (for a screen recording, local use).
// Without the flag this renders nothing and loads nothing: the tour code is fetched only then.
// It lives in the root layout, so it survives the tour's in-app page changes.
export function DemoTourGate() {
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("demo") !== "1") return;
    document.documentElement.dataset.demoTour = "on"; // also keeps the explainer popup closed
    let cancelled = false;
    let remove: (() => void) | undefined;
    void Promise.all([import("@/lib/demo-tour/engine"), import("@/lib/briefdesk-tour")]).then(([engine, tour]) => {
      if (cancelled) return;
      remove = engine.startTour({ ...tour.briefdeskTour, navigate: (href) => routerRef.current.push(href) });
    });
    return () => {
      cancelled = true;
      remove?.();
    };
  }, []);

  return null;
}
