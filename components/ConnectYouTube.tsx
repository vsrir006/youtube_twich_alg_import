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
  | { step: "error"; kind: ErrorKind; message: string };

type ErrorKind = "popup_blocked" | "cancelled" | "denied" | "quota" | "private" | "empty" | "auth" | "network" | "twitch" | "unknown";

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
          kind: "empty",
          message: "This Google account doesn't subscribe to any YouTube channels. Try another account.",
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
      if (!res.ok || !data.matches) {
        setStatus({ step: "error", kind: "twitch", message: data.error ?? "Twitch lookup failed, try again shortly." });
        return;
      }

      setStatus({ step: "done", total: subs.length, matches: data.matches });
    } catch (e) {
      setStatus({ step: "error", ...describeError(e) });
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
        <ErrorPanel kind={status.kind} message={status.message} onRetry={google ? connect : undefined} />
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

function describeError(e: unknown): { kind: ErrorKind; message: string } {
  if (e instanceof SignInError) {
    const kind: ErrorKind = e.kind === "popup_blocked" || e.kind === "cancelled" ? e.kind : "denied";
    return { kind, message: e.message };
  }
  if (e instanceof YoutubeError) {
    const kind: ErrorKind = e.kind === "quota" || e.kind === "private" || e.kind === "auth" || e.kind === "network" ? e.kind : "unknown";
    return { kind, message: e.message };
  }
  return { kind: "unknown", message: "Something went wrong. Try again." };
}

const ERROR_TITLES: Record<ErrorKind, string> = {
  popup_blocked: "Popup blocked",
  cancelled: "Sign-in cancelled",
  denied: "YouTube access not granted",
  quota: "Daily YouTube limit reached",
  private: "Your subscriptions are private",
  empty: "No subscriptions found",
  auth: "Sign-in expired",
  network: "Connection problem",
  twitch: "Twitch didn't answer",
  unknown: "Something went wrong",
};

function ErrorPanel({ kind, message, onRetry }: { kind: ErrorKind; message: string; onRetry?: () => void }) {
  const retryable = kind !== "quota" && kind !== "empty";
  return (
    <div
      role="alert"
      className="w-full max-w-md rounded-2xl border border-red-500/30 bg-red-50 dark:bg-red-950/30 p-4 text-left"
    >
      <p className="font-semibold text-red-800 dark:text-red-300">{ERROR_TITLES[kind]}</p>
      <p className="mt-1 text-sm text-red-900/80 dark:text-red-200/80">{message}</p>
      {kind === "private" && (
        <p className="mt-2 text-sm text-red-900/80 dark:text-red-200/80">
          On YouTube: profile picture → Settings → Privacy → turn off &ldquo;Keep all my subscriptions private&rdquo;.
        </p>
      )}
      {retryable && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-lg bg-red-700 text-white text-sm font-semibold px-3 py-1.5"
        >
          Try again
        </button>
      )}
    </div>
  );
}