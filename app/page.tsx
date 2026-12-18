import Link from "next/link";
import ConnectYouTube from "@/components/ConnectYouTube";
import TakeoutUpload from "@/components/TakeoutUpload";

export default function Home() {
  return (
    <div className="flex flex-col items-center text-center gap-8 pt-12">
      <h1 className="text-4xl sm:text-5xl font-bold tracking-tight">SubsToStreams</h1>
      <p className="text-lg text-neutral-600 dark:text-neutral-400 max-w-xl">
        See which creators you subscribe to on YouTube also stream live, and who is live right now.
      </p>
      <ConnectYouTube />
      <div className="flex items-center gap-3 w-full max-w-xs text-xs text-neutral-500">
        <span className="h-px flex-1 bg-black/10 dark:bg-white/15" />
        or
        <span className="h-px flex-1 bg-black/10 dark:bg-white/15" />
      </div>
      <TakeoutUpload />
      <Link
        href="/demo"
        className="rounded-xl border border-purple-600/40 text-purple-700 dark:text-purple-300 px-5 py-3 hover:bg-purple-50 dark:hover:bg-purple-950/30"
      >
        <span className="block font-semibold">Try demo</span>
        <span className="block text-xs opacity-80">Sample creators, no sign-in</span>
      </Link>
    </div>
  );
}