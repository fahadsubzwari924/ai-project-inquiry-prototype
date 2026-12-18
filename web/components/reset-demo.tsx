"use client";

import { useCallback, useState } from "react";
import { api } from "@/lib/api";
import { queueToast } from "@/components/toast";
import { ConfirmPanel } from "@/components/ui";

// Header "Reset demo": an in-page panel, never a browser dialog. Escape or "Cancel" changes nothing.
export function ResetDemo() {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const close = useCallback(() => {
    setOpen(false);
    setError("");
  }, []);

  async function reset() {
    if (pending) return;
    setPending(true);
    setError("");
    const res = await api("/workspace/reset", {
      method: "POST",
      fallback: "Couldn't reset the demo. Nothing was deleted. Please try again.",
    });
    if (!res.ok) {
      setPending(false);
      setError(res.message);
      return;
    }
    queueToast("Your data was deleted. Sample data restored.");
    // A full load so every view shows the restored sample set.
    window.location.assign("/");
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-10 items-center whitespace-nowrap rounded-md px-1.5 text-sm text-muted transition hover:bg-danger-soft hover:text-danger sm:px-3"
      >
        Reset demo
      </button>
      {open && (
        <ConfirmPanel
          title="Reset this workspace?"
          confirmLabel="Delete my data and reset"
          pendingLabel="Deleting..."
          onConfirm={() => void reset()}
          onCancel={close}
          pending={pending}
          error={error}
        >
          This permanently deletes everything you added or changed in this workspace: briefs, library records, runs,
          question edits and decisions. It can&apos;t be undone. The sample set comes back. Runs used today aren&apos;t
          given back.
        </ConfirmPanel>
      )}
    </>
  );
}
