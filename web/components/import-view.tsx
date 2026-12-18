"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, apiUrl } from "@/lib/api";
import type { ImportResult, PullResult, Workspace } from "@/lib/types";
import { Disclosure, InfoTip, PageIntro, btn, card, field, useFocusHeading } from "@/components/ui";

const MAX_BYTES = 200 * 1024;
const IMPORT_ERROR = "Couldn't import. Nothing was changed. Please try again.";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      disabled={!text}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
      className={btn.secondary}
    >
      {copied ? "Copied" : label}
    </button>
  );
}

function ResultBox({ result, heading }: { result: ImportResult; heading?: string }) {
  return (
    <div role="status" className="bd-in rounded-md bg-success-soft p-4 text-sm">
      {heading && <p className="text-muted">{heading}</p>}
      <p className="font-semibold">
        {result.created} new, {result.updated} updated, {result.unchanged} unchanged
      </p>
      {result.rows.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1">
          {result.rows.map((r) => (
            <li key={r.id}>
              <Link href={`/briefs/${encodeURIComponent(r.id)}`} className="inline-flex min-h-6 items-center font-mono text-accent hover:underline">
                {r.id}
              </Link>{" "}
              <span className="text-muted">{r.outcome}</span>
            </li>
          ))}
        </ul>
      )}
      {result.skipped.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1 text-warn">
          {result.skipped.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      )}
      <Link href="/" className="mt-3 inline-flex min-h-8 items-center font-medium text-accent hover:underline">
        See the inquiry list
      </Link>
    </div>
  );
}

// "Pull from REST API": the api fetches briefs from a sample REST source (in a real build, the
// client's own API) and imports them with the same ID matching as a CSV.
function PullSection({ onDone }: { onDone: () => void }) {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<PullResult | null>(null);
  const [error, setError] = useState("");
  const busy = useRef(false);

  async function pull() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    setResult(null);
    const res = await api<PullResult>("/import/pull", { method: "POST", fallback: IMPORT_ERROR });
    busy.current = false;
    setPending(false);
    if (res.ok) {
      setResult(res.data);
      onDone();
    } else setError(res.message);
  }

  return (
    <section aria-labelledby="pull-heading" className={`${card} flex flex-col gap-4 p-5 sm:p-8`}>
      <div>
        <h2 id="pull-heading" className="text-lg font-semibold">
          Pull from a REST API
        </h2>
        <p className="mt-1 text-sm text-muted">
          Pulls from a sample inquiry API. In the real build this points at your system. The same id matching
          applies, so pulling twice never creates a duplicate.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void pull()} disabled={pending} className={btn.primary}>
          {pending ? "Pulling briefs..." : "Pull from REST API"}
        </button>
        <a href="/api/sample-source/briefs" target="_blank" rel="noopener" className={btn.quiet}>
          See the sample feed
        </a>
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-danger-soft px-4 py-3 text-sm font-medium text-danger">
          {error}
        </p>
      )}
      {result && (
        <ResultBox
          result={result}
          heading={`Pulled ${typeof result.fetched === "number" ? `${result.fetched} ${result.fetched === 1 ? "brief" : "briefs"} ` : ""}from ${result.source || "the sample source"}`}
        />
      )}
    </section>
  );
}

export function ImportView() {
  const heading = useFocusHeading(true);
  const [ws, setWs] = useState<Workspace | null>(null);
  const [wsError, setWsError] = useState("");
  const [origin, setOrigin] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const loadWorkspace = useCallback(async () => {
    setWsError("");
    const res = await api<Workspace>("/workspace", { fallback: "Couldn't load your import token. Please try again." });
    if (res.ok) setWs(res.data);
    else setWsError(res.message);
  }, []);

  useEffect(() => {
    setOrigin(window.location.origin);
    void loadWorkspace();
  }, [loadWorkspace]);

  async function loadSample(variant: "sample" | "updated") {
    setLoadingSample(true);
    setError("");
    try {
      const res = await fetch(apiUrl(`/import/sample?variant=${variant}`, ""), { cache: "no-store" });
      if (!res.ok) throw new Error();
      setText(await res.text());
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      setResult(null);
    } catch {
      setError("Couldn't load the sample CSV. Please try again.");
    }
    setLoadingSample(false);
  }

  function chooseFile(f: File | undefined) {
    setResult(null);
    setError("");
    if (!f) return setFile(null);
    if (!f.name.toLowerCase().endsWith(".csv")) {
      setError("Choose a .csv file.");
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    if (f.size > MAX_BYTES) {
      setError("Files can be up to 200 KB.");
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      return;
    }
    setFile(f);
  }

  async function runImport() {
    if (busy.current) return;
    setError("");
    setResult(null);
    if (!file) {
      if (!text.trim()) {
        setError("Paste CSV text or choose a file first.");
        return;
      }
      if (new Blob([text]).size > MAX_BYTES) {
        setError("Files can be up to 200 KB.");
        return;
      }
    }
    busy.current = true;
    setPending(true);
    let res;
    if (file) {
      const form = new FormData();
      form.append("file", file);
      res = await api<ImportResult>("/import/file", { method: "POST", body: form, fallback: IMPORT_ERROR });
    } else {
      res = await api<ImportResult>("/import", {
        method: "POST",
        body: JSON.stringify({ format: "csv", text }),
        fallback: IMPORT_ERROR,
      });
    }
    busy.current = false;
    setPending(false);
    if (res.ok) {
      setResult(res.data);
      void loadWorkspace();
    } else setError(res.message);
  }

  const token = ws?.import_token ?? "";
  const curl = `curl -X POST ${origin || "https://<this-site>"}/api/import \\
  -H "Content-Type: application/json" \\
  -H "X-Import-Token: ${token || "<your token>"}" \\
  -d '{"briefs":[{"id":"INQ-3001","received_at":"2026-12-18","client":"Online shop","title":"Returns portal","budget":"EUR 7,000","brief":"We need a returns portal for our online shop."}]}'`;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageIntro
        headingRef={heading}
        title="Import briefs"
        lead="Add inquiries from a CSV or pull them from a REST API. Rows are matched by id, so importing the same brief twice updates it and never creates a duplicate. New briefs show up in the inquiry list, ready to analyse."
      />

      <section aria-labelledby="csv-heading" className={`${card} flex flex-col gap-5 p-5 sm:p-8`}>
        <div>
          <div className="flex flex-wrap items-center gap-1">
            <h2 id="csv-heading" className="text-lg font-semibold">
              Import from CSV
            </h2>
            <InfoTip label="How the import matches rows">
              <span className="block">Same id and same text: unchanged. Same id with new text: updated, and the brief is marked &quot;Brief changed&quot;; your questions and decision stay.</span>
              <span className="mt-1 block">New id: added as &quot;Not analysed&quot;. A row without an id is skipped and listed.</span>
            </InfoTip>
          </div>
          <p className="mt-1 text-sm text-muted">
            Header row: <code className="font-mono text-xs break-all">id,received_at,client,title,budget,brief</code>. Up to 20 briefs and
            200 KB per import.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={loadingSample || pending} onClick={() => void loadSample("sample")} className={btn.secondary}>
            Load sample CSV
          </button>
          <button type="button" disabled={loadingSample || pending} onClick={() => void loadSample("updated")} className={btn.secondary}>
            Load updated INQ-2041
          </button>
          <a href="/api/import/sample?download=1" download="sample-briefs.csv" className={btn.quiet + " min-h-10"}>
            Download sample-briefs.csv
          </a>
        </div>

        <div>
          <label htmlFor="csv-text" className="text-sm font-medium">
            Paste CSV
          </label>
          <textarea
            id="csv-text"
            rows={8}
            value={text}
            disabled={!!file}
            onChange={(e) => {
              setText(e.target.value);
              setResult(null);
            }}
            spellCheck={false}
            className={`${field} mt-1.5 font-mono text-xs leading-relaxed disabled:opacity-60 sm:text-xs`}
            placeholder={"id,received_at,client,title,budget,brief\nINQ-3001,2026-12-18,Online shop,Returns portal,\"EUR 7,000\",We need a returns portal."}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className={`${btn.secondary} cursor-pointer focus-within:outline-2 focus-within:outline-accent`}>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => chooseFile(e.target.files?.[0])}
            />
            Choose CSV file
          </label>
          {file ? (
            <span className="flex min-w-0 items-center gap-2 text-sm">
              <span className="break-all">{file.name}</span>
              <span className="text-muted">({Math.ceil(file.size / 1024)} KB)</span>
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  if (fileInput.current) fileInput.current.value = "";
                }}
                className={btn.quiet}
              >
                Remove file
              </button>
            </span>
          ) : (
            <span className="text-sm text-muted">or paste the rows above</span>
          )}
        </div>

        <div className="border-t border-border pt-5">
          <button type="button" onClick={() => void runImport()} disabled={pending} className={btn.primary}>
            {pending ? "Importing..." : "Import CSV"}
          </button>
        </div>

        {error && (
          <p role="alert" className="rounded-md bg-danger-soft px-4 py-3 text-sm font-medium text-danger">
            {error}
          </p>
        )}

        {result && <ResultBox result={result} />}
      </section>

      <PullSection onDone={() => void loadWorkspace()} />

      <Disclosure summary="Import with the REST API (your token and an example request)">
        <div className="flex min-w-0 flex-col gap-4">
        <p className="text-muted">
          For a script or your inquiry tool. The token names this workspace; the same matching rules apply. A wrong token
          gets an error and nothing is imported. Reset keeps the token.
        </p>
        <div>
          <p className="text-sm font-medium">Your import token</p>
          {wsError ? (
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <p role="alert" className="text-sm font-medium text-danger">{wsError}</p>
              <button type="button" onClick={() => void loadWorkspace()} className={btn.secondary}>
                Try again
              </button>
            </div>
          ) : (
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <code className="rounded-md bg-subtle px-3 py-2 font-mono text-sm break-all">{token || "Loading..."}</code>
              <CopyButton text={token} label="Copy token" />
            </div>
          )}
          <p className="mt-1 text-xs text-muted">Private to this workspace. Send it in the X-Import-Token header.</p>
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">Example request</p>
            <CopyButton text={token ? curl : ""} label="Copy command" />
          </div>
          <pre className="mt-2 max-w-full overflow-x-auto rounded-md bg-subtle p-3 font-mono text-xs leading-relaxed">
            {curl}
          </pre>
        </div>
        </div>
      </Disclosure>
    </div>
  );
}
