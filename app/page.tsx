const buttons = [
  { label: "Connect YouTube", hint: "Sign in with Google (read-only)" },
  { label: "Upload Takeout file", hint: "subscriptions.csv, no sign-in" },
  { label: "Try demo", hint: "Sample creators, no sign-in" },
];

export default function Home() {
  return (
    <div className="flex flex-col items-center text-center gap-8 pt-12">
      <h1 className="text-4xl sm:text-5xl font-bold tracking-tight">SubsToStreams</h1>
      <p className="text-lg text-neutral-600 dark:text-neutral-400 max-w-xl">
        See which creators you subscribe to on YouTube also stream live, and who is live right now.
      </p>
      <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
        {buttons.map((b) => (
          <button
            key={b.label}
            type="button"
            disabled
            title="Coming soon"
            className="rounded-xl border border-black/15 dark:border-white/20 px-5 py-3 text-left sm:text-center disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <span className="block font-semibold">{b.label}</span>
            <span className="block text-xs text-neutral-500">{b.hint}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-neutral-500">Buttons go live as each step ships.</p>
    </div>
  );
}
