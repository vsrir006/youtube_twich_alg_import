# SubsToStreams

Find which creators you subscribe to on YouTube also stream on Twitch, and who is live right now.
Not affiliated with Twitch or YouTube. See [PLAN.md](PLAN.md) for the full build plan.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in the Twitch and Google keys
npm run dev                  # http://localhost:3000
npm test                     # Vitest: matching logic + input validation
```

## Layout

- `lib/match.ts`: pure matching logic (candidate logins, confidence, sorting, pipeline)
- `lib/twitch.ts`: Twitch Helix client (server only; holds the client secret)
- `lib/validate.ts`: `/api/match` request validation
- `app/api/match/route.ts`: `POST /api/match`
