"use client";

import { useEffect, useState } from "react";
import { DEMO_CHANNELS } from "@/lib/demo-channels";
import type { Match } from "@/lib/match";
import { requestMatches } from "@/lib/match-client";
import MatchList from "./MatchList";

type Status = { step: "loading" } | { step: "done"; matches: Match[] } | { step: "error"; message: string };

export default function DemoResults() {
  const [status, setStatus] = useState<Status>({ step: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    requestMatches(DEMO_CHANNELS)
      .then((matches) => !cancelled && setStatus({ step: "done", matches }))
      .catch((e: Error) => !cancelled && setStatus({ step: "error", message: e.message }));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (status.step === "loading") {
    return (
      <div aria-live="polite" className="flex flex-col gap-3 w-full">
        <p className="text-center text-sm text-neutral-500">
          Checking {DEMO_CHANNELS.length} creators on Twitch…
        </p>
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-24 rounded-2xl bg-black/5 dark:bg-white/10 animate-pulse" />
        ))}
      </div>
    );
  }

  if (status.step === "error") {
    return (
      <div role="alert" className="rounded-2xl border border-red-500/30 bg-red-50 dark:bg-red-950/30 p-4">
        <p className="font-semibold text-red-800 dark:text-red-300">The demo couldn&apos;t reach Twitch</p>
        <p className="mt-1 text-sm text-red-900/80 dark:text-red-200/80">{status.message}</p>
        <button
          type="button"
          onClick={() => {
            setStatus({ step: "loading" });
            setAttempt((a) => a + 1);
          }}
          className="mt-3 rounded-lg bg-red-700 text-white text-sm font-semibold px-3 py-1.5"
        >
          Try again
        </button>
      </div>
    );
  }

  return <MatchList total={DEMO_CHANNELS.length} matches={status.matches} />;
}