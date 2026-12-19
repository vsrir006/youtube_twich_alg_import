import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy · SubsToStreams",
  description: "What SubsToStreams reads, where it is processed, and how to revoke access.",
};

const UPDATED = "December 2026";

export default function Privacy() {
  return (
    <article className="flex flex-col gap-6 leading-relaxed">
      <header>
        <h1 className="text-3xl font-bold">Privacy</h1>
        <p className="mt-1 text-sm text-neutral-500">Last updated {UPDATED}</p>
        <p className="mt-4 text-lg">
          Short version: SubsToStreams reads your YouTube subscription list in your browser, asks Twitch
          about those channel names, and stores nothing.
        </p>
      </header>

      <Section title="What we read">
        <ul className="list-disc pl-5 flex flex-col gap-2">
          <li>
            <strong>Connect YouTube:</strong> with your permission, Google gives your browser read-only
            access (the <code>youtube.readonly</code> scope) to your subscription list and those
            channels&apos; public names, handles and descriptions. We can&apos;t post, comment, subscribe
            or change anything on your account.
          </li>
          <li>
            <strong>Suggestions:</strong> with the same permission, the titles, tags and lengths of up to 200 of
            your most recently liked videos. They are read in your browser to work out which games and kinds of
            videos you like. Shorts are skipped.
          </li>
          <li>
            <strong>Takeout upload:</strong> the <code>subscriptions.csv</code> file you choose. It is
            read in your browser and never uploaded as a file.
          </li>
          <li>
            <strong>Demo:</strong> nothing about you. It uses a fixed list of public creators.
          </li>
        </ul>
      </Section>

      <Section title="Where it is processed">
        <p>
          Your Google access token and your subscription list stay in your browser. Channel descriptions
          are scanned there for Twitch links and are not sent anywhere. To check Twitch, your browser
          sends our server only each channel&apos;s YouTube id, name, handle and any Twitch usernames
          found in its description. For suggestions it sends only short topic phrases taken from your liked
          videos (such as &ldquo;elden ring&rdquo;) and the names of broad franchises they belong to (such as &ldquo;Star Wars&rdquo;), never the video titles themselves. The language analysis of titles runs entirely in your browser. Our server asks Twitch&apos;s public API about those names and sends
          the results back.
        </p>
      </Section>

      <Section title="What we store">
        <p>
          Nothing. There is no database and no account. We don&apos;t log the channels you send, and we
          don&apos;t use cookies, analytics or ads. Your Google token is kept in memory only and is gone
          when you close or reload the tab. &ldquo;Not them&rdquo; choices are also kept only in that tab.
        </p>
        <p className="mt-2">
          Our hosting provider (Vercel) keeps standard short-lived server logs, such as IP addresses and
          request times, for security and to enforce rate limits.
        </p>
      </Section>

      <Section title="Who we share it with">
        <ul className="list-disc pl-5 flex flex-col gap-2">
          <li>
            <strong>Google / YouTube</strong>, when you connect: your browser talks to Google directly to
            sign in and read your subscriptions.
          </li>
          <li>
            <strong>Twitch</strong>: our server sends the channel names described above to Twitch&apos;s
            API. It doesn&apos;t send anything that identifies you.
          </li>
        </ul>
        <p className="mt-2">We don&apos;t sell or share data with anyone else.</p>
      </Section>

      <Section title="Google API Services">
        <p>
          SubsToStreams&apos; use of information received from Google APIs adheres to the{" "}
          <a
            href="https://developers.google.com/terms/api-services-user-data-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2"
          >
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements. YouTube data is used only to show you which of your
          creators are on Twitch, and is governed by the{" "}
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2"
          >
            Google Privacy Policy
          </a>{" "}
          and{" "}
          <a
            href="https://www.youtube.com/t/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2"
          >
            YouTube Terms of Service
          </a>
          .
        </p>
      </Section>

      <Section title="Revoking access">
        <ul className="list-disc pl-5 flex flex-col gap-2">
          <li>
            Click <strong>Disconnect</strong> in the app. This revokes the token with Google immediately.
          </li>
          <li>
            Or go to your{" "}
            <a
              href="https://myaccount.google.com/connections"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2"
            >
              Google Account → Third-party connections
            </a>{" "}
            and remove SubsToStreams.
          </li>
        </ul>
      </Section>

      <Section title="Contact">
        <p>
          Questions about this policy: open an issue on the project&apos;s GitHub repository.
        </p>
      </Section>

      <p className="text-sm text-neutral-500">
        SubsToStreams is not affiliated with Twitch or YouTube.{" "}
        <Link href="/" className="underline underline-offset-2">
          Back to the app
        </Link>
      </p>
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-semibold mb-2">{title}</h2>
      {children}
    </section>
  );
}
