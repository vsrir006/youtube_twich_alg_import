"use client";

import { useEffect, useRef, useState } from "react";
import type { Match } from "@/lib/match";
import { loadGoogle, requestYoutubeToken, revokeToken, SignInError } from "@/lib/google";
import { fetchChannelDetails, fetchSubscriptions, toMatchPayload, YoutubeError } from "@/lib/youtube";
import MatchList from "./MatchList";

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

type Status =
  | { step: "idle" }
  | { step: "signing-in" }
  | { step: "subscriptions"; count: number }
  | { step: "details"; count: number }
  | { step: "matching"; count: number }
  | { step: "done"; total: number; matches: Match[] }
  | { step: "error"; message: string };

type GoogleOAuth2 = Awaited<ReturnType<typeof loadGoogle>>;

export default function ConnectYouTube() {
  const [status, setStatus] = useState<Status>({ step: "idle" });
  const [google, setGoogle] = useState<GoogleOAuth2 | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Token stays in memory only (a ref, never storage).
  const tokenRef = useRef<string | null>(null);
  const [connected, setConnected] = useState(false);

  // Preload the GIS script so the click handler can open the popup synchronously.
  useEffect(() => {
    if (!CLIENT_ID) return;
    loadGoogle()
      .then(setGoogle)
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  async function connect() {
    if (!google || !CLIENT_ID) return;
    // Called before any await so the browser treats the popup as user-initiated.
    const tokenPromise = requestYoutubeToken(google, CLIENT_ID);
    setStatus({ step: "signing-in" });
    try {
      const token = await tokenPromise;
      tokenRef.current = token;
      setConnected(true);

      setStatus({ step: "subscriptions", count: 0 });
      const subs = await fetchSubscriptions(token, (count) => setStatus({ step: "subscriptions", count }));
      if (subs.length === 0) {
        setStatus({
          step: "error",
          message: "No subscriptions found on this account. Try another Google account, or the demo.",
        });
        return;
      }

      setStatus({ step: "details", count: subs.length });
      const channels = toMatchPayload(await fetchChannelDetails(token, subs));

      setStatus({ step: "matching", count: subs.length });
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channels }),
      });
      const data = (await res.json()) as { matches?: Match[]; error?: string };
      if (!res.ok || !data.matches) throw new Error(data.error ?? "Twitch lookup failed, try again shortly.");

      setStatus({ step: "done", total: subs.length, matches: data.matches });
    } catch (e) {
      const message =
        e instanceof SignInError || e instanceof YoutubeError || e instanceof Error
          ? e.message
          : "Something went wrong.";
      setStatus({ step: "error", message });
    }
  }

  async function disconnect() {
    const token = tokenRef.current;
    tokenRef.current = null;
    setConnected(false);
    if (token) await revokeToken(token);
    setStatus({ step: "idle" });
  }

  if (!CLIENT_ID) {
    return (
      <p className="text-sm text-neutral-500">
        Connect YouTube isn&apos;t configured yet (NEXT_PUBLIC_GOOGLE_CLIENT_ID is missing).
      </p>
    );
  }

  const busy = ["signing-in", "subscriptions", "details", "matching"].includes(status.step);

  return (
    <section className="w-full flex flex-col items-center gap-4">
      <div className="flex gap-3">
        <button
          type="button"
          onClick={connect}
          disabled={!google || busy}
          className="rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 px-5 py-3 font-semibold disabled:opacity-60"
        >
          {busy ? "Working…" : connected ? "Refresh" : "Connect YouTube"}
        </button>
        {connected && (
          <button
            type="button"
            onClick={disconnect}
            disabled={busy}
            className="rounded-xl border border-black/15 dark:border-white/20 px-5 py-3 disabled:opacity-60"
          >
            Disconnect
          </button>
        )}
      </div>

      {loadError && <p className="text-sm text-red-600">{loadError}</p>}
      <p aria-live="polite" className="text-sm text-neutral-600 dark:text-neutral-400 min-h-5">
        {progressText(status)}
      </p>
      {status.step === "error" && (
        <p role="alert" className="text-sm text-red-600 max-w-md text-center">
          {status.message}
        </p>
      )}
      {status.step === "done" && <MatchList total={status.total} matches={status.matches} />}
    </section>
  );
}

function progressText(s: Status): string {
  switch (s.step) {
    case "signing-in":
      return "Waiting for Google sign-in…";
    case "subscriptions":
      return `Reading your subscriptions… ${s.count}`;
    case "details":
      return `Found ${s.count} subscriptions → reading channel details…`;
    case "matching":
      return `Found ${s.count} subscriptions → checking Twitch…`;
    default:
      return "";
  }
}
