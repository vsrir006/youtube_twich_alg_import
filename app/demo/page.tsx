import type { Metadata } from "next";
import Link from "next/link";
import DemoResults from "@/components/DemoResults";

export const metadata: Metadata = {
  title: "Demo · SubsToStreams",
  description: "See SubsToStreams match 30 popular YouTube creators to their live channels, no sign-in.",
};

export default function DemoPage() {
  return (
    <div className="flex flex-col items-center gap-6">
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-wide text-purple-600">Demo</p>
        <h1 className="text-3xl font-bold mt-1">A sample subscription list</h1>
        <p className="mt-2 text-neutral-600 dark:text-neutral-400 max-w-lg">
          30 well-known YouTube creators, matched against Twitch right now. Live badges are real.
        </p>
        <Link href="/" className="inline-block mt-3 text-sm underline underline-offset-2">
          ← Try it with your own subscriptions
        </Link>
      </div>
      <DemoResults />
    </div>
  );
}