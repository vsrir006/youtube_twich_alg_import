"use client";

import { useState } from "react";
import type { Confidence, Match } from "@/lib/match";

const CONFIDENCE: Record<Confidence, { label: string; hint: string; className: string }> = {
  confirmed: {
    label: "Confirmed",
    hint: "One of the two channels links to the other.",
    className: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  },
  likely: {
    label: "Likely",
    hint: "Same name on both platforms, but neither links to the other.",
    className: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  },
  possible: {
    label: "Possible",
    hint: "Found by searching Twitch for the channel name. Double-check it's them.",
    className: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  },
};

export default function MatchList({ total, matches }: { total: number; matches: Match[] }) {
  // "Not them" hides a match in this tab only; nothing is stored.
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const visible = matches.filter((m) => !hidden.has(m.youtubeId));
  const live = visible.filter((m) => m.isLive);
  const notLive = visible.filter((m) => !m.isLive);

  return (
    <div className="w-full flex flex-col gap-6 mt-2 text-left">
      <header className="text-center">
        <h2 className="text-2xl font-bold">
          {visible.length} of your {total.toLocaleString()} YouTube creators are on Twitch
        </h2>
        <p className="mt-1 text-neutral-600 dark:text-neutral-400">
          {live.length > 0 ? (
            <>
              <span className="inline-block size-2 rounded-full bg-red-600 mr-1.5 align-middle animate-pulse" />
              {live.length} live right now
            </>
          ) : (
            "Nobody is live right now"
          )}
        </p>
      </header>

      {visible.length === 0 ? (
        <EmptyState total={total} anyHidden={hidden.size > 0} />
      ) : (
        <>
          {live.length > 0 && <Section title="Live now" matches={live} onHide={hide} />}
          {notLive.length > 0 && (
            <Section title={live.length > 0 ? "Also on Twitch" : undefined} matches={notLive} onHide={hide} />
          )}
        </>
      )}

      {hidden.size > 0 && (
        <p className="text-center text-sm text-neutral-500">
          {hidden.size} hidden ·{" "}
          <button type="button" onClick={() => setHidden(new Set())} className="underline underline-offset-2">
            Show again
          </button>
        </p>
      )}

      <details className="text-sm text-neutral-600 dark:text-neutral-400">
        <summary className="cursor-pointer select-none">What do the labels mean?</summary>
        <ul className="mt-2 flex flex-col gap-1.5">
          {(Object.keys(CONFIDENCE) as Confidence[]).map((c) => (
            <li key={c}>
              <ConfidenceChip confidence={c} /> {CONFIDENCE[c].hint}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );

  function hide(youtubeId: string) {
    setHidden((h) => new Set(h).add(youtubeId));
  }
}

function Section({
  title,
  matches,
  onHide,
}: {
  title?: string;
  matches: Match[];
  onHide: (youtubeId: string) => void;
}) {
  return (
    <section className="flex flex-col gap-3">
      {title && <h3 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">{title}</h3>}
      <ul className="flex flex-col gap-3">
        {matches.map((m) => (
          <MatchCard key={m.youtubeId} match={m} onHide={() => onHide(m.youtubeId)} />
        ))}
      </ul>
    </section>
  );
}

function MatchCard({ match: m, onHide }: { match: Match; onHide: () => void }) {
  const sameName = m.youtubeTitle.trim().toLowerCase() === m.twitchDisplayName.trim().toLowerCase();
  return (
    <li
      className={`rounded-2xl border p-4 flex flex-col gap-3 sm:flex-row sm:items-center ${
        m.isLive ? "border-red-500/40 bg-red-50/50 dark:bg-red-950/20" : "border-black/10 dark:border-white/15"
      }`}
    >
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <Avatar src={m.profileImageUrl} name={m.twitchDisplayName} live={m.isLive} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold break-words">{m.twitchDisplayName}</p>
          {!sameName && (
            <p className="text-sm text-neutral-500 break-words">on YouTube as {m.youtubeTitle}</p>
          )}
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-xs">
            <ConfidenceChip confidence={m.confidence} />
            {m.isLive && (
              <span className="rounded-full px-2 py-0.5 bg-red-600 text-white font-medium">
                LIVE
                {m.gameName && <span className="font-normal"> · {m.gameName}</span>}
                {m.viewerCount !== undefined && (
                  <span className="font-normal"> · {formatViewers(m.viewerCount)}</span>
                )}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-3 sm:flex-col sm:items-end sm:gap-1.5 shrink-0">
        <a
          href={`https://www.twitch.tv/${m.twitchLogin}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 sm:flex-none text-center rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold px-4 py-2.5"
        >
          {m.isLive ? "Watch on Twitch ↗" : "Follow on Twitch ↗"}
        </a>
        <button
          type="button"
          onClick={onHide}
          className="text-sm text-neutral-500 underline underline-offset-2 px-1 py-2 sm:py-0"
        >
          Not them
        </button>
      </div>
    </li>
  );
}

function ConfidenceChip({ confidence }: { confidence: Confidence }) {
  const c = CONFIDENCE[confidence];
  return (
    <span title={c.hint} className={`rounded-full px-2 py-0.5 font-medium ${c.className}`}>
      {c.label}
    </span>
  );
}

function Avatar({ src, name, live }: { src: string; name: string; live: boolean }) {
  const [failed, setFailed] = useState(false);
  const ring = live ? "ring-2 ring-red-600 ring-offset-2 ring-offset-white dark:ring-offset-neutral-950" : "";
  if (!src || failed) {
    return (
      <div
        aria-hidden
        className={`size-14 shrink-0 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-200 grid place-items-center text-lg font-bold ${ring}`}
      >
        {name.trim().charAt(0).toUpperCase() || "?"}
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={56}
      height={56}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`size-14 shrink-0 rounded-full object-cover ${ring}`}
    />
  );
}

function EmptyState({ total, anyHidden }: { total: number; anyHidden: boolean }) {
  return (
    <div className="rounded-2xl border border-dashed border-black/15 dark:border-white/20 p-6 text-center">
      <p className="font-semibold">
        {anyHidden ? "You've hidden every match." : `None of your ${total.toLocaleString()} creators matched.`}
      </p>
      {!anyHidden && (
        <p className="mt-1 text-sm text-neutral-500">
          Many YouTubers don&apos;t stream, or use a different name on Twitch.
        </p>
      )}
    </div>
  );
}

export function formatViewers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M watching`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K watching`;
  return `${n} watching`;
}