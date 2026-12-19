"use client";

import type { SuggestionSection } from "@/lib/recommend-client";
import type { CategoryInterest } from "@/lib/topics";

export type SuggestionsState =
  | { step: "loading"; message: string }
  | { step: "done"; sections: SuggestionSection[]; interests: CategoryInterest[]; likes: number }
  | { step: "error"; message: string };

export default function Suggestions({ state }: { state: SuggestionsState }) {
  return (
    <section className="w-full flex flex-col gap-5 mt-6 text-left">
      <header className="text-center">
        <h2 className="text-2xl font-bold">Suggested live streams</h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          New streamers, based on the games and kinds of videos you&apos;ve liked on YouTube.
        </p>
      </header>

      {state.step === "loading" && (
        <div aria-live="polite" className="flex flex-col gap-3">
          <p className="text-center text-sm text-neutral-500">{state.message}</p>
          <div className="h-40 rounded-2xl bg-black/5 dark:bg-white/10 animate-pulse" />
        </div>
      )}

      {state.step === "error" && (
        <p role="alert" className="text-center text-sm text-red-700 dark:text-red-300">
          Couldn&apos;t load suggestions: {state.message}
        </p>
      )}

      {state.step === "done" && state.sections.length === 0 && (
        <div className="rounded-2xl border border-dashed border-black/15 dark:border-white/20 p-6 text-center text-sm">
          {state.likes === 0 ? (
            <p>
              We couldn&apos;t find any liked videos. Like a few videos on YouTube (Shorts don&apos;t count) and
              try again.
            </p>
          ) : state.interests.length === 0 ? (
            <p>Your liked videos didn&apos;t name any games or categories we could find on Twitch.</p>
          ) : (
            <p>
              Nobody new is live in {state.interests.map((i) => i.category.name).join(", ")} right now. Check back
              later.
            </p>
          )}
        </div>
      )}

      {state.step === "done" &&
        state.sections.map((section) => (
          <div key={section.key} className="flex flex-col gap-3">
            <h3 className="font-semibold">{section.title}</h3>
            <ul className="grid gap-3 sm:grid-cols-3">
              {section.streams.map((s) => (
                <li key={s.login}>
                  <a
                    href={`https://www.twitch.tv/${s.login}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex flex-col rounded-2xl border border-black/10 dark:border-white/15 overflow-hidden hover:border-purple-500 h-full"
                  >
                    <div className="relative aspect-video bg-black/10 dark:bg-white/10">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={s.thumbnailUrl} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                      <span className="absolute left-2 top-2 rounded bg-red-600 px-1.5 py-0.5 text-xs font-semibold text-white">
                        LIVE
                      </span>
                      <span className="absolute left-2 bottom-2 rounded bg-black/70 px-1.5 py-0.5 text-xs text-white">
                        {formatViewers(s.viewerCount)}
                      </span>
                    </div>
                    <div className="p-3 flex flex-col gap-1">
                      <p className="font-semibold group-hover:text-purple-600">{s.displayName}</p>
                      <p className="text-sm text-neutral-600 dark:text-neutral-400 line-clamp-2 break-words">
                        {s.title}
                      </p>
                      {s.formatMatch && (
                        <span className="self-start mt-1 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-200 px-2 py-0.5 text-xs font-medium">
                          Matches what you watch
                        </span>
                      )}
                    </div>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
    </section>
  );
}

function formatViewers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M watching`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K watching`;
  return `${n} watching`;
}
