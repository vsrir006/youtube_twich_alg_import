import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "SubsToStreams",
  description: "Find which of your YouTube subscriptions also stream live.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <main className="flex-1 w-full max-w-3xl mx-auto px-5 py-10">{children}</main>
        <footer className="border-t border-black/10 dark:border-white/10 py-6 text-center text-sm text-neutral-500">
          <Link href="/privacy" className="underline underline-offset-2">
            Privacy
          </Link>
          <span className="mx-2">·</span>
          Not affiliated with Twitch or YouTube.
        </footer>
      </body>
    </html>
  );
}
