"use client";

import { useRef, useState } from "react";
import type { Match } from "@/lib/match";
import { requestMatches } from "@/lib/match-client";
import { MAX_TAKEOUT_BYTES, parseTakeoutCsv } from "@/lib/takeout";
import { toMatchPayload } from "@/lib/youtube";
import MatchList from "./MatchList";

const MAX_CHANNELS = 1000;

type Status =
  | { step: "idle" }
  | { step: "matching"; count: number }
  | { step: "done"; total: number; matches: Match[]; truncated: boolean }
  | { step: "error"; message: string };

export default function TakeoutUpload() {
  const [status, setStatus] = useState<Status>({ step: "idle" });
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (inputRef.current) inputRef.current.value = ""; // allow re-picking the same file
    if (file.size > MAX_TAKEOUT_BYTES) {
      setStatus({ step: "error", message: "That file is too big for a subscriptions list (max 2 MB)." });
      return;
    }
    try {
      // Parsed here in the browser; only channel ids and titles are sent on.
      const all = parseTakeoutCsv(await file.text());
      const channels = toMatchPayload(all).slice(0, MAX_CHANNELS);
      setStatus({ step: "matching", count: all.length });
      const matches = await requestMatches(channels);
      setStatus({ step: "done", total: channels.length, matches, truncated: all.length > MAX_CHANNELS });
    } catch (e) {
      setStatus({ step: "error", message: e instanceof Error ? e.message : "Couldn't read that file." });
    }
  }

  const busy = status.step === "matching";

  return (
    <section className="w-full flex flex-col items-center gap-3">
      <label
        className={`rounded-xl border border-black/15 dark:border-white/20 px-5 py-3 text-center cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 ${
          busy ? "opacity-60 pointer-events-none" : ""
        }`}
      >
        <span className="block font-semibold">{busy ? "Checking Twitch…" : "Upload Takeout file"}</span>
        <span className="block text-xs text-neutral-500">subscriptions.csv, no sign-in</span>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          disabled={busy}
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </label>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="text-xs text-neutral-500 underline underline-offset-2"
        aria-expanded={open}
      >
        How do I get this file?
      </button>
      {open && (
        <ol className="text-sm text-left text-neutral-600 dark:text-neutral-400 list-decimal pl-5 max-w-md flex flex-col gap-1">
          <li>
            Go to{" "}
            <a href="https://takeout.google.com" target="_blank" rel="noopener noreferrer" className="underline">
              takeout.google.com
            </a>{" "}
            and click <strong>Deselect all</strong>.
          </li>
          <li>
            Tick <strong>YouTube and YouTube Music</strong>, then under <strong>All YouTube data included</strong>{" "}
            keep only <strong>subscriptions</strong>.
          </li>
          <li>Create the export, download the zip, and open it.</li>
          <li>
            Upload <code>YouTube and YouTube Music/subscriptions/subscriptions.csv</code> here.
          </li>
        </ol>
      )}

      {status.step === "matching" && (
        <p aria-live="polite" className="text-sm text-neutral-600 dark:text-neutral-400">
          Found {status.count} subscriptions → checking Twitch…
        </p>
      )}
      {status.step === "error" && (
        <div
          role="alert"
          className="w-full max-w-md rounded-2xl border border-red-500/30 bg-red-50 dark:bg-red-950/30 p-4 text-left"
        >
          <p className="font-semibold text-red-800 dark:text-red-300">Couldn&apos;t use that file</p>
          <p className="mt-1 text-sm text-red-900/80 dark:text-red-200/80">{status.message}</p>
        </div>
      )}
      {status.step === "done" && (
        <>
          <p className="text-xs text-neutral-500 max-w-md">
            Takeout files have names only, so matches are less certain than with Connect YouTube.
            {status.truncated && ` Only your first ${MAX_CHANNELS} subscriptions were checked.`}
          </p>
          <MatchList total={status.total} matches={status.matches} />
        </>
      )}
    </section>
  );
}