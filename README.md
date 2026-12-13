# Which Ride?

One screen to compare Lyft (live), Uber, Waymo and Empower for a trip.

## Why it isn't fully automatic
- Uber's price API needs partner approval and its terms forbid price comparison with competitors.
- Waymo has no public price API.
- Lyft's cost estimate API is open to developers, so Lyft is live. For the rest, tap Open, read the price, type it in.

## Turn on live Lyft prices
1. Create an app at https://www.lyft.com/developers and copy the Client ID and Client Secret.
2. In Vercel, add environment variables `LYFT_CLIENT_ID` and `LYFT_CLIENT_SECRET`.
3. Redeploy.

Without them the app still works; Lyft just becomes a typed-in price too.

## Deploy
Vercel: import the repo, no build settings. `api/lyft.js` is the serverless function. Set the env vars above in Project Settings.
