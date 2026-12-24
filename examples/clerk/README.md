# Clerk

A Next.js app on Clerk that screens sign-ups with InternetData by country, network and company, and by how someone connects: a VPN, a proxy or Tor. It does it two ways, and you can keep either or both.

- `proxy.ts` puts `internetdata-next` in front of `/sign-up`, so a visitor your rules match is sent to `/no-sign-up` before Clerk's form loads.
- `app/api/webhooks/clerk/route.ts` takes Clerk's `user.created` webhook, looks up the address the sign-up came from, keeps where it was in the user's `privateMetadata.internetdata` and bans the user when your rules say so. Clerk's form posts to Clerk rather than to your app, so this is the one that sees every sign-up, a native app's included.

`rules.ts` holds both sets of rules, and `lib/screen.ts` is what reads them. A rule on residential proxies or hosting would also turn away people on iCloud Private Relay, Apple's service for iPhone and Mac users, so `lib/screen.ts` counts neither against a relay.

## Run it

```sh
cp .env.example .env.local
npm install
npm run dev
```

Put your InternetData key and your Clerk instance's keys in `.env.local`. In the Clerk Dashboard, add a webhook endpoint at `https://<your host>/api/webhooks/clerk` for `user.created`, and put its signing secret in `CLERK_WEBHOOK_SIGNING_SECRET`.

The proxy takes the visitor's address from the left of `X-Forwarded-For`, which is right on Vercel and behind anything else that overwrites that header. Behind a proxy that appends to it, pass `ipSelector` as the package's README says.

A rule on something your key isn't answered matches nobody, and the log says so once. When a lookup fails, the proxy lets the visitor through, and the webhook answers `503`, so Clerk sends the event again later. A user you create from your own server or the Dashboard fires the same event, so don't ban on `hosting` if you do that.
