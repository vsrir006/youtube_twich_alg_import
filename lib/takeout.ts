// Parse Google Takeout's YouTube subscriptions.csv in the browser.
// Expected header: "Channel Id,Channel Url,Channel Title" (headers can be
// localized, so we fall back to column positions 0 / 1 / 2).

import type { YoutubeChannelInput } from "./match";

export const MAX_TAKEOUT_BYTES = 2 * 1024 * 1024;

export class TakeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TakeoutError";
  }
}

/** Minimal RFC 4180 CSV parser: quoted fields, "" escapes, CRLF/LF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

const CHANNEL_ID_RE = /^UC[A-Za-z0-9_-]{22}$/;

/** subscriptions.csv text -> channels for /api/match (title-only matching). */
export function parseTakeoutCsv(text: string): YoutubeChannelInput[] {
  const rows = parseCsv(text.replace(/^\uFEFF/, ""));
  if (rows.length === 0) throw new TakeoutError("That file is empty.");

  const header = rows[0].map((h) => h.trim().toLowerCase());
  let idCol = header.indexOf("channel id");
  let titleCol = header.indexOf("channel title");
  let body = rows.slice(1);
  if (idCol === -1 || titleCol === -1) {
    // Localized or missing header: use Takeout's column order.
    idCol = 0;
    titleCol = 2;
    if (CHANNEL_ID_RE.test(rows[0][0]?.trim() ?? "")) body = rows;
  }

  const seen = new Set<string>();
  const channels: YoutubeChannelInput[] = [];
  for (const r of body) {
    const youtubeId = r[idCol]?.trim() ?? "";
    const title = r[titleCol]?.trim() ?? "";
    if (!CHANNEL_ID_RE.test(youtubeId) || !title || seen.has(youtubeId)) continue;
    seen.add(youtubeId);
    channels.push({ youtubeId, title, descriptionTwitchLogins: [] });
  }
  if (channels.length === 0) {
    throw new TakeoutError("No subscriptions found. Make sure this is YouTube's subscriptions.csv from Google Takeout.");
  }
  return channels;
}