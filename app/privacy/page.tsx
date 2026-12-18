import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy · SubsToStreams" };

export default function Privacy() {
  return (
    <article className="flex flex-col gap-4 leading-relaxed">
      <h1 className="text-3xl font-bold">Privacy</h1>
      <p className="text-sm text-neutral-500">Placeholder: the full policy ships with sign-in.</p>
      <ul className="list-disc pl-5 flex flex-col gap-2">
        <li>
          <strong>What is read:</strong> your YouTube subscription list, read-only, only after you
          choose to connect.
        </li>
        <li>
          <strong>Where it is processed:</strong> in your browser. Twitch lookups send only channel
          names and handles to our server, which asks Twitch about them.
        </li>
        <li>
          <strong>What is stored:</strong> nothing. There is no database and request contents are
          not logged.
        </li>
        <li>
          <strong>Revoking access:</strong> use Disconnect in the app, or Google Account → Security →
          Third-party connections.
        </li>
      </ul>
    </article>
  );
}
