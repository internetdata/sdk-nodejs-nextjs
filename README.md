# [<img src="https://s3.internetdata.io/internetdata-public/brand/mark.svg" alt="InternetData" height="28"/>](https://internetdata.io/?utm_source=readme&utm_medium=referral&utm_campaign=sdk-nodejs-nextjs) InternetData Next.js Middleware

[![npm](https://img.shields.io/npm/v/internetdata-next.svg)](https://www.npmjs.com/package/internetdata-next)
[![license](https://img.shields.io/npm/l/internetdata-next.svg)](LICENSE)

The official [Next.js](https://nextjs.org) proxy middleware for the [InternetData](https://internetdata.io/?utm_source=readme&utm_medium=referral&utm_campaign=sdk-nodejs-nextjs) API.

It looks up the visitor behind each request, where they are, which network they come from and whether it's a VPN, a proxy, Tor or a hosting server, and forwards the answer to your app, where Server Components and Route Handlers can read it. Blocking is opt-in.

## Getting Started

```bash
npm install internetdata-next
```

Requires Node.js 22 or newer and Next.js 15 or newer. The proxy runs on the Node.js runtime and, on Next 15, on the Edge runtime too.

**Start with a free API key**, no card needed: create one in the [console](https://app.internetdata.io/?utm_source=readme&utm_medium=referral&utm_campaign=sdk-nodejs-nextjs) and pass it in. A free key answers the basics on its organization's quota: the Tor, relay and anycast flags, the hostname, `location` to the country and `asn` without its `type`. Past the quota, each lookup fails as `quota_exceeded` until the quota resets ([below](#when-a-lookup-fails)). A paid plan answers more, the company and its abuse contact, the VPN and proxy flags, the city, WHOIS and the services among them, at the volume you need ([pricing](https://internetdata.io/pricing?utm_source=readme&utm_medium=referral&utm_campaign=sdk-nodejs-nextjs)).

Next 16 renamed the file convention from `middleware.ts` to `proxy.ts`, and the export from `middleware` to `proxy`. Both work on 16, where `middleware.ts` logs a deprecation, so use whichever your version supports.

```ts
// proxy.ts
import { createProxy } from 'internetdata-next';

export const proxy = createProxy({ apiKey: process.env.INTERNETDATA_API_KEY });

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
```

On Next 15 the file is `middleware.ts`, and it runs on the Edge runtime unless its `config` asks for `runtime: 'nodejs'`, which is stable from 15.5. Either works:

```ts
// middleware.ts, on Next 15
import { createProxy } from 'internetdata-next';

export const middleware = createProxy({ apiKey: process.env.INTERNETDATA_API_KEY });

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
```

Then read the answer anywhere downstream:

```tsx
// app/page.tsx
import { Suspense } from 'react';
import { headers } from 'next/headers';
import { readLookup } from 'internetdata-next';

async function Greeting() {
    const lookup = readLookup(await headers());
    return `Hello, visitor from ${lookup?.result?.location.country_name ?? 'somewhere'}`;
}

export default function Page() {
    return (
        <main>
            <Suspense fallback="Hello">
                <Greeting />
            </Suspense>
        </main>
    );
}
```

The read of `headers()` sits inside `<Suspense>` because a new Next 16 app turns Cache Components on, and `next build` then refuses a page that reads request data outside one.

By default nothing is blocked. Your own code decides what the answer means: a currency to show, a sign-up to review, a page to keep from some countries.

**Set a `matcher`.** Without one the proxy runs on every request including static assets, which costs a lookup each.

## Blocking

Pass a `blockCondition` and a matching request is answered with `403` and never reaches your app.

```ts
export const proxy = createProxy({
    apiKey: process.env.INTERNETDATA_API_KEY,
    blockCondition: { location: { country: ['CU', 'IR', 'KP'] } },
});
```

A condition is written in the shape of a result, and only the members you name are considered, so it can refuse on anything in the answer. The country works on every plan, and so do `isTor`, `isRelay` and `isAnycast`; the others here need a paid plan that includes them:

```ts
blockCondition: { asn: { type: 'education' } }                        // a school or university network
blockCondition: [{ isAnycast: true }, { isSatellite: true }]          // anycast and satellite space
blockCondition: { isBot: true }                                       // crawlers, monitors and scanners
blockCondition: { isCdn: true }                                       // content delivery networks
blockCondition: [{ isVpn: true }, { isTor: true }]                    // anonymity: a list is OR
blockCondition: { isIspproxy: true }                                  // an ISP proxy, apart from a datacenter proxy
blockCondition: { place: { category: 'airport' } }                    // an airport's network
blockCondition: { isVpn: true, vpn: { provider: 'nordvpn' } }         // one provider
blockCondition: { dcproxy: { hits: { gte: 5 } } }                     // a numeric threshold
```

Values are matched by equality, strings without regard to case. An array means any-of. `{ gte, gt, lte, lt }` compares numbers, and every bound you give must hold, so two of them are a range. A member the answer holds as a list matches when any one element does, every member of an object term on the same element: `{ web: { port: 443 } }`, `{ pubproxy: { protocols: 'socks5' } }`. Members you set to `false` or `null` are ignored, so a condition states the signals you act on; one that constrains nothing would match every request, and is refused when the proxy is created rather than silently blocking all your traffic.

A rule on residential proxies (`isResproxy`, `resproxy.hits`) or on hosting (`isHosting`, `asn.type`) also refuses people on iCloud Private Relay, Apple's service for iPhone and Mac users, whose addresses are often seen as both. To act on either, leave it out of `blockCondition` and decide in your own proxy, testing `isRelay` first:

```ts
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createGuard } from 'internetdata-next';

const guard = createGuard({
    apiKey: process.env.INTERNETDATA_API_KEY,
    blockCondition: { location: { country: ['CU', 'IR', 'KP'] } },
});

export async function proxy(request: NextRequest) {
    const lookup = await guard(request);
    // A guard only looks up: refusing what `blockCondition` matched is yours to do.
    if (lookup?.blocked) {
        return NextResponse.json({ error: 'access denied' }, { status: 403 });
    }
    const result = lookup?.result;
    // A crawler its operator vouches for, such as Googlebot, is left alone.
    if (!result?.isRelay && !result?.bot?.verified && (result?.isResproxy || result?.isHosting)) {
        return NextResponse.json({ error: 'please turn off your proxy' }, { status: 403 });
    }
    return guard.forward(request, lookup);
}
```

Replace the refusal with `onBlocked`. A redirect is usually friendlier than a 403:

```ts
onBlocked: (request) => NextResponse.redirect(new URL('/unavailable', request.url)),
```

## Let a verified crawler through

`allowBots` sends a request's own `User-Agent` with its lookup when it names a crawler, and a request whose answer's `userAgent.verdict` is `verified`, a crawler its operator vouches for such as Googlebot from Google's addresses, is never blocked, whatever `blockCondition` matches. The answer is still forwarded, its `user_agent` included:

```ts
export const proxy = createProxy({
    apiKey: process.env.INTERNETDATA_API_KEY,
    blockCondition: { isBot: true },
    allowBots: true,
});
```

A client claiming to be a crawler from an address its operator does not vouch for reads `spoofed`, so `blockCondition: { userAgent: { verdict: 'spoofed' } }` refuses a forged crawler. Any other agent, or none, is not sent, since its verdict could only be `not_bot`. One address is looked up with at most four crawler agents an hour: past those its lookup sends none, and a request passes as a crawler only where the answer's `bot.verified` is true. It is off by default, and then no agent is sent and the cache keeps one answer per address rather than one per address and agent. A verdict needs a paid plan that includes it: a served answer without one is reported once under `onMissingField`.

The lookup that a guard returns and `onBlocked` is given has `agentWithheld: true` where a crawler's agent was not sent: past those four, or because its name came after the 1,024 bytes the API reads. `readLookup` does not carry that member. No verdict comes back for such a request, so a missing `userAgent` there isn't down to your plan, and a rule on the verdict can't match it: a forged crawler that sends four made-up crawler agents first, or pads its agent so the name falls past the cut, gets past it. To refuse those too, keeping the addresses a bot's operator vouches for, use a guard in your own proxy (`bot` is a paid member too, and on a plan without it the check lets every request through):

```ts
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createGuard } from 'internetdata-next';

const guard = createGuard({
    apiKey: process.env.INTERNETDATA_API_KEY,
    blockCondition: { userAgent: { verdict: 'spoofed' } },
    allowBots: true,
});

export async function proxy(request: NextRequest) {
    const lookup = await guard(request);
    const unproven = lookup?.agentWithheld && lookup.result?.bot && !lookup.result.bot.verified;
    if (lookup?.blocked || unproven) {
        return NextResponse.json({ error: 'access denied' }, { status: 403 });
    }
    return guard.forward(request, lookup);
}
```

## Doing other work in the same proxy

Most apps already have a proxy. Use `createGuard` and call it from yours:

```ts
import { NextResponse } from 'next/server';
import { createGuard } from 'internetdata-next';

const guard = createGuard({ apiKey: process.env.INTERNETDATA_API_KEY });

export async function proxy(request: NextRequest) {
    const lookup = await guard(request);
    if (lookup?.result?.isTor) {
        return NextResponse.redirect(new URL('/verify', request.url));
    }
    return guard.forward(request, lookup);
}
```

`guard.forward` continues to your app carrying the answer. Return it rather than a bare `NextResponse.next()`, or nothing downstream can read the lookup.

## Where the client address comes from

This is the setting that decides whether any of the above works, and Next makes it more your problem than most frameworks do.

**Next has no socket peer to offer.** `NextRequest.ip` was removed in Next 15, and a proxy runs ahead of the server, so a forwarded header is the only address available: this is the one place where the default is a header rather than a connection.

The default reads the left-most `X-Forwarded-For` entry. That is correct when the platform in front of you **overwrites** the header, which Vercel does and any ingress you control can be configured to. Behind something that **appends**, the left-most entry is whatever the visitor sent, so they choose the address that gets looked up.

For a platform that writes its own header, name it:

```ts
import { headerIpSelector } from 'internetdata-next';

createProxy({
    apiKey: process.env.INTERNETDATA_API_KEY,
    ipSelector: headerIpSelector('CF-Connecting-IP'),  // or True-Client-IP, or your own
});
```

That header is read from every connection, whatever your proxy settings, so name it only when your edge is the one way in: let only its published address ranges reach the app, or have your own proxy drop the header from every other connection. Otherwise a visitor who reaches the app directly picks the address that gets looked up.

If you know how many proxies sit in front, count from the right: `xffIpSelector({ depth: 1 })` is the address your nearest proxy saw. Anything else, pass your own function. It receives the `NextRequest` and returns an address.

If the address resolves to a private one, or to nothing at all, the proxy says so once on `console.warn`. That is expected running locally and is the signal to fix your configuration anywhere else.

## The forwarded header

The answer travels to your app on `x-internetdata`, because a proxy runs in its own context and a request header is the only thing that crosses into it.

`guard.forward`, which `createProxy` calls for you, deletes any copy of that header the visitor sent before it writes ours, for a skipped request too. `createProxy` also deletes it before your `onBlocked` runs, and keeps it off a `NextResponse.next()` or a rewrite that handler answers with, where `readLookup` then answers `undefined`. Nothing deletes it on a route outside your `matcher`, or when a proxy of your own answers with a bare `NextResponse.next()` or a rewrite: there the visitor's own header reaches your app as they wrote it, and `readLookup` believes it. So keep every page that reads the answer inside the `matcher`, and build a response of your own on `guard.forward`:

```ts
const response = guard.forward(request, lookup);
response.cookies.set('seen', '1');
return response;
```

A rewrite can't be built on it, so give it the request's headers with the visitor's copy taken out:

```ts
import { LOOKUP_HEADER } from 'internetdata-next';

const headers = new Headers(request.headers);
headers.delete(LOOKUP_HEADER);
return NextResponse.rewrite(new URL('/other', request.url), { request: { headers: headers } });
```

Turn it off with `forward: false` if you only ever block and never read the answer.

## When a lookup fails

The request is let through, and the reason is on `lookup.error`. Our outage should not become yours, so a network failure, a rate limit or a rejected key all fail open. Pass `failClosed: true` to block instead.

Each failure that leaves a request unchecked is logged, at most once a minute per proxy, naming its kind and whether the request was let through or refused. A refused key (`unauthorized` or `forbidden`) goes at error level to `console.error`, or your `onError`, since nothing is checked until you set one that works. `network`, `server_error` and `rate_limited` go as warnings to `console.warn`, or your `onWarn`. No line holds the address or anything from the request, and a `bad_request` isn't logged, since a visitor can cause one.

With no API key, or a blank one, and no `client` of your own, the proxy says so once when it is created: lookups then run on the small quota your server's own address has, with the basic fields alone.

A key whose organization has spent its quota, or with no key an address that has spent its own, is refused with a `429`, which the client library raises as `quota_exceeded`, so the proxy treats it as a failed lookup: the request goes through with no `result` and `error` `quota_exceeded`, and `failClosed: true` refuses it. A spent quota is logged at error level, naming `quota_exceeded`, on `console.error` (or the `onError` you pass) at most once a minute. An answer whose `capReached` is true (none is today) fails the same way, with its basics on a guard's `lookup.error.result`, and shares that log:

```ts
const lookup = await guard(request);
if (lookup?.error?.kind === 'quota_exceeded') {
    // the organization's quota is spent, and resets later
    const basics = lookup.error.result;   // only an answer whose capReached is true carries one
}
return guard.forward(request, lookup);
```

## Cost and latency

Answers are cached for an hour per proxy instance, so a returning visitor costs nothing, and private addresses never leave the process. A cache miss is one request to our API, bounded at 2500 ms by default and not retried: on a request path, failing open quickly beats holding a visitor while we try again.

```ts
createProxy({ apiKey: KEY, timeoutMs: 1000, retries: 1, cache: { max: 50000, ttlMs: 600000 } })
```

A serverless deployment gets less from the cache than a long-running one, because the instance holding it is short-lived. Narrow the `matcher`, or `skip` what you do not care about:

```ts
skip: (request) => request.nextUrl.pathname.startsWith('/api/health'),
```

An option the proxy does not read, such as `blockConditon` or `block_condition`, does nothing, so it is reported through `onWarn` (`console.warn` by default) when the proxy is created, naming the option it may have meant.

Beyond a few million distinct visitors a day, stop calling the API per request: look addresses up locally in [our databases](https://internetdata.io/databases?utm_source=readme&utm_medium=referral&utm_campaign=sdk-nodejs-nextjs) instead.

## Absent is not false

The basics, what a free key answers, leave out `isVpn`, `isHosting`, `isCdn`, the five proxy flags, `isBot`, `isPlace`, `isCarrier`, `isSatellite` and the five service flags, the detail behind them, `user_agent`, `company` and `abuse`, and the paid members inside `location` and `asn`, such as `location.city`. A field the answer leaves out is absent, which means "not in this answer" rather than "checked, and no", `company`, `abuse` and the flags included. The forwarded answer keeps its wire names, so it carries a member only when the API sent it:

```ts
lookup.result?.is_vpn ?? false   // when you only want the flag
```

A `blockCondition` naming a member your plan does not serve, `location.city` or a member of `company` included, can never match, so the proxy warns once instead of failing silently. Set `onMissingField: 'throw'` to make it an error.

## Other Libraries

There are official InternetData client libraries available for many languages including PHP, Python, Go, Java, and Ruby. See our GitHub at https://github.com/internetdata for more.

## About InternetData

Geolocation, anonymity, ownership, network, service and domain data for any IP address, AS or domain, by API or as databases you download.

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://s3.internetdata.io/internetdata-public/brand/logo-dark.svg"><img src="https://s3.internetdata.io/internetdata-public/brand/logo.svg" alt="InternetData" height="40"/></picture>](https://internetdata.io/?utm_source=readme&utm_medium=referral&utm_campaign=sdk-nodejs-nextjs)

## License

This project is licensed under the [MIT License](LICENSE).
