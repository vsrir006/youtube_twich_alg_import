"use client";

import { useState } from "react";
import type { Confidence, Match } from "@/lib/match";

// Basic results list. Phase 5 polishes the cards and the empty/error states.

const CHIP: Record<Confidence, string> = {
  confirmed: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  likely: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  possible: "bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300",
};

export default function MatchList({ total, matches }: { total: number; matches: Match[] }) {
  // "Not them" hides a match locally; nothing is stored.
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const visible = matches.filter((m) => !hidden.has(m.youtubeId));
  const live = visible.filter((m) => m.isLive).length;

  return (
    <div className="w-full flex flex-col gap-4 mt-4">
      <h2 className="text-xl font-semibold text-center">
        {visible.length} of your {total} YouTube creators are on Twitch — {live} live right now
      </h2>
      {visible.length === 0 && (
        <p className="text-center text-neutral-500">No matches this time.</p>
      )}
      <ul className="flex flex-col gap-3">
        {visible.map((m) => (
          <li
            key={m.youtubeId}
            className="flex items-center gap-3 rounded-xl border border-black/10 dark:border-white/15 p-3"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.profileImageUrl} alt="" width={48} height={48} className="rounded-full shrink-0" />
            <div className="flex-1 min-w-0 text-left">
              <p className="truncate font-medium">
                {m.youtubeTitle} → {m.twitchDisplayName}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs mt-1">
                <span className={`rounded-full px-2 py-0.5 capitalize ${CHIP[m.confidence]}`}>{m.confidence}</span>
                {m.isLive && (
                  <span className="rounded-full px-2 py-0.5 bg-red-600 text-white">
                    Live{m.gameName ? ` · ${m.gameName}` : ""}
                    {m.viewerCount !== undefined ? ` · ${m.viewerCount.toLocaleString()} viewers` : ""}
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1 shrink-0">
              <a
                href={`https://www.twitch.tv/${m.twitchLogin}`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-purple-600 text-white text-sm px-3 py-1.5"
              >
                Follow on Twitch ↗
              </a>
              <button
                type="button"
                onClick={() => setHidden((h) => new Set(h).add(m.youtubeId))}
                className="text-xs text-neutral-500 underline underline-offset-2"
              >
                Not them
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
