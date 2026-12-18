# SubsToStreams — Build Plan

> Working name. Avoid "Twitch" in the app name and don't use Twitch logos (brand guidelines); add a "Not affiliated with Twitch or YouTube" line in the footer.

## Goal

A live web app at a public URL that:

1. Signs a user in with Google and reads their **YouTube subscriptions** (read-only).
2. Finds which of those creators have **Twitch channels**.
3. Shows matches with a **confidence label**, a **"Live now"** badge, and a **Follow on Twitch** link (opens twitch.tv/<login> in a new tab — Twitch removed the API for following on a user's behalf in 2021, so the user clicks Follow themselves).
4. Has a **Demo mode** (sample data, no sign-in) so recruiters can click the link and see it work instantly.

Fallback input: upload Google Takeout `subscriptions.csv` (no Google sign-in needed).

**Target: live link in 1–2 weekends.** Deploy on day one and keep the link working the whole time.

## Stack (chosen for speed)

| Piece | Choice | Why |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript** | Frontend + API routes in one repo |
| Styling | Tailwind CSS | Fast, no design system needed |
| Hosting | **Vercel (Hobby, free)** | Push to GitHub → live URL; env vars built in |
| YouTube auth | **Google Identity Services, token model (in the browser)** | No backend OAuth, no database, no sessions |
| YouTube data | YouTube Data API v3, called **from the browser** with the user's token | User data never touches our server |
| Twitch data | Twitch Helix API, called **only from a server route** | Needs the client secret, which must never reach the browser |
| Database | **None** | Nothing stored = simpler + easier privacy story |

## Architecture

```
Browser                                   Vercel server route          Twitch Helix
-------                                   -------------------          ------------
1. Sign in with Google (youtube.readonly)
2. GET subscriptions.list?mine=true  -->  YouTube API (direct from browser)
3. GET channels.list?id=... (descriptions, handles)
4. POST /api/match { channels: [...] } --> 5. get app access token (cached)
                                           6. GET /users?login=... (batch 100)  -->
                                           7. GET /search/channels (fallback)    -->
                                           8. GET /streams?user_login=...        -->
                                      <--  9. return matches + live status
10. Render results (Live now first)
```

Quota check: subscriptions.list = 1 unit per page of 50; channels.list = 1 unit per 50 channels. A user with 500 subs costs ~20 units. Default YouTube quota is 10,000 units/day, which is plenty. Twitch app-token rate limit is ~800 requests/min, so cap fuzzy searches per request (e.g. 150).

## Phase 0 — Accounts & keys (≈45 min, do first)

1. **GitHub**: create empty repo.
2. **Vercel**: sign in with GitHub.
3. **Google Cloud Console**
   - New project → enable **YouTube Data API v3**.
   - OAuth consent screen → **External**. App name, support email, scope `https://www.googleapis.com/auth/youtube.readonly`.
   - Add yourself (and a friend or two) as **Test users** for now.
   - Credentials → **OAuth client ID → Web application**.
     - Authorized JavaScript origins: `http://localhost:3000` and (after first deploy) `https://<your-app>.vercel.app`.
   - Copy the **Client ID** (public, fine in browser).
4. **Twitch Developer Console** (dev.twitch.tv/console)
   - Register app → Category "Website Integration" → OAuth redirect `http://localhost:3000` (required field, unused).
   - Copy **Client ID** and generate **Client Secret** (secret = server only).

### Environment variables

```
NEXT_PUBLIC_GOOGLE_CLIENT_ID=...    # browser-safe
TWITCH_CLIENT_ID=...                # server only
TWITCH_CLIENT_SECRET=...            # server only — NEVER prefix with NEXT_PUBLIC_
```

Put them in `.env.local` (gitignored) and in Vercel → Project → Settings → Environment Variables.

## Phase 1 — Scaffold + deploy (≈1 hr)

- `npx create-next-app@latest` (TypeScript, Tailwind, App Router).
- Landing page: one-line pitch, three buttons: **Connect YouTube**, **Upload Takeout file**, **Try demo**.
- Footer: privacy link + "Not affiliated" line.
- Push to GitHub → import in Vercel → **you now have the link**.
- Add the Vercel URL to Google's Authorized JavaScript origins.

✅ Done when: the URL loads on your phone.

## Phase 2 — Twitch server route (≈2–3 hrs)

`app/api/match/route.ts`

- `getAppToken()`: POST `https://id.twitch.tv/oauth2/token` with `grant_type=client_credentials`; cache in module memory until near expiry.
- Helper `helix(path, params)` adds `Client-Id` + `Authorization: Bearer` headers; handles 429 with one retry.
- Input: `{ channels: [{ youtubeId, title, handle, descriptionTwitchLogins: string[] }] }` (cap 1,000).
- Output: `{ matches: [{ youtubeId, youtubeTitle, twitchLogin, twitchDisplayName, profileImageUrl, confidence, isLive, gameName?, viewerCount? }] }`.
- Validate input; never log user data.

Test it with curl and a hard-coded list (e.g. channels you know stream on both) before touching YouTube.

## Phase 3 — Matching logic (≈2–3 hrs, the core of the project)

Put this in `lib/match.ts` as pure functions with unit tests (Vitest).

### Candidate logins per YouTube channel

- Twitch links found in the YouTube channel description: regex `twitch\.tv/([A-Za-z0-9_]{4,25})`.
- YouTube handle (`customUrl`), minus `@`, with `.` and `-` removed, lowercased.
- Title normalized: lowercase, strip everything except `a-z0-9_`.
- Keep only strings matching Twitch login rules: `^[a-z0-9_]{4,25}$`.

### Lookup order

1. Batch **Get Users** (`/helix/users?login=a&login=b…`, 100 per call) for all candidates.
2. For channels with no hit, **Search Channels** (`/helix/search/channels?query=<title>&first=5`) — accept only results whose normalized display name equals the normalized YouTube title.
3. Batch **Get Streams** (`/helix/streams?user_login=…`, 100 per call) for all matched logins → live status, game, viewers.

### Confidence

| Label | Rule |
|---|---|
| **Confirmed** | YouTube description links to that Twitch login, **or** the Twitch user's description links back to this YouTube channel/handle |
| **Likely** | Exact login match on handle or normalized title |
| **Possible** | Search-result match on normalized display name |

Sort: Live now → Confirmed → Likely → Possible. Let users hide a "Not them" match (local state only).

## Phase 4 — YouTube sign-in + fetch (≈2–3 hrs)

- Load `https://accounts.google.com/gsi/client`.
- `google.accounts.oauth2.initTokenClient({ client_id, scope: 'https://www.googleapis.com/auth/youtube.readonly', callback })` → `requestAccessToken()` on button click.
- Paginate `GET https://www.googleapis.com/youtube/v3/subscriptions?part=snippet&mine=true&maxResults=50&pageToken=…`.
- Batch `GET https://www.googleapis.com/youtube/v3/channels?part=snippet&id=<50 ids>` → `description`, `customUrl`.
- Build the `/api/match` payload **in the browser**, sending only titles/handles/extracted logins (not the raw descriptions).
- Show progress: "Found 312 subscriptions → checking Twitch…".
- Keep the token in memory only; add a "Disconnect" button that calls `google.accounts.oauth2.revoke`.

## Phase 5 — Results UI (≈2 hrs)

- "**X of your YouTube creators are on Twitch — Y are live right now**" header.
- Card: avatar, YouTube name → Twitch name, confidence chip, live badge with game + viewers, **Follow on Twitch ↗** button.
- Empty state + error states (quota, popup blocked, no subscriptions / private subscriptions).
- Mobile-friendly; most recruiters will open it on a phone.

## Phase 6 — Demo mode + Takeout fallback (≈1–2 hrs)

- **Demo**: `/demo` uses a bundled JSON list of ~30 well-known creators who are on both platforms, run through the real `/api/match` so live badges are real. This is the link to put in your application.
- **Takeout**: accept `subscriptions.csv` (columns: Channel Id, Channel Url, Channel Title), parse in the browser, skip the description step (title-only matching → lower confidence), send to `/api/match`.

## Phase 7 — Ship it (≈1–2 hrs)

- `/privacy` page: what's read (subscription list), that it's processed in your browser and Twitch lookups use only channel names, nothing stored, how to revoke access (Google Account → Third-party connections).
- Google consent screen: add homepage + privacy URLs + authorized domain, then **Publish app → In production**. It stays **unverified**: users see a "Google hasn't verified this app" warning they can click through, capped at **100 users** until verified. Fine for a portfolio project; demo mode needs no sign-in at all. Optionally submit for verification later (typically a few business days; needs a demo video of the consent flow).
- README: one-paragraph pitch, screenshot/GIF, architecture diagram above, "what I'd do with Twitch's internal APIs" section (one-click follow during onboarding, seeding the Discovery Feed).
- Put the **demo URL** in the application essay/portfolio field.

## Definition of done (MVP)

- [ ] Public Vercel URL loads
- [ ] `/demo` shows real matches + live badges with no sign-in
- [ ] Google sign-in → your own subscriptions → matches in < 20 seconds
- [ ] Takeout CSV upload works
- [ ] Twitch secret never appears in client bundle (check browser devtools → Sources)
- [ ] Privacy page live; consent screen published

## Stretch (only after MVP is live)

- Cache Twitch lookups for public channel names (Vercel KV) to cut API calls.
- "Share my overlap" image card.
- Suggest Twitch **categories** from creators who don't stream (e.g. speedrun videos → speedrunning category).
- Basic anonymous analytics (match rate) to quote in interviews: "~X% of a typical user's subscriptions have a Twitch channel."
