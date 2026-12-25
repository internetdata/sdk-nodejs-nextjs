import type { LookupResponse } from '@internetdata/internetdata';
import { bindSelectors, createCore, warnUnknownOptions } from '@internetdata/internetdata/middleware';
import type { IpSelector, Lookup, MiddlewareOptions } from '@internetdata/internetdata/middleware';

import { NextResponse } from 'next/server.js';
import type { NextRequest } from 'next/server.js';

export type {
    BlockCondition, IpSelector, Lookup, NumericBound,
} from '@internetdata/internetdata/middleware';

/**
 * The header the answer is forwarded on, so a Server Component or Route
 * Handler can read what the proxy already looked up.
 */
export const LOOKUP_HEADER = 'x-internetdata';

/** What `readLookup` gives back. The answer is carried through as served, with its wire names. */
export interface ForwardedLookup {
    ip?: string;
    blocked: boolean;
    error?: string;
    result?: LookupResponse;
}

export interface Options extends MiddlewareOptions<NextRequest> {
    /**
     * How a blocked request is answered. Defaults to `403` with a short JSON
     * body. Return a `NextResponse`; a handler that returns nothing gets the default. One that goes on to
     * your app, by `next()` or a rewrite, never carries the visitor's own copy of {@link LOOKUP_HEADER}.
     */
    onBlocked?: (request: NextRequest, lookup: Lookup) => NextResponse | Promise<NextResponse>;
    /**
     * Forward the answer to your app on {@link LOOKUP_HEADER}, so a Server
     * Component or Route Handler can read it with `readLookup`. Defaults to
     * true. The proxy runs in its own context, so a header is the only way the
     * answer reaches the rest of your app.
     */
    forward?: boolean;
}

/**
 * A ready-made `proxy` export.
 *
 * ```ts
 * // proxy.ts
 * export const proxy = createProxy({ apiKey: process.env.INTERNETDATA_API_KEY });
 * ```
 *
 * If your proxy already does other work, use {@link createGuard} instead and
 * call it from your own function.
 */
export function createProxy(options: Options = {}) {
    const guard = createGuard(options);
    const onBlocked = options.onBlocked ?? refuse;

    return async function proxy(request: NextRequest): Promise<NextResponse> {
        const lookup = await guard(request);
        if (lookup?.blocked) {
            // Copied first, since `onBlocked` may write to the request's headers.
            const received = new Headers(request.headers);
            // Next reads nothing returned as "carry on", and plain JavaScript can return nothing.
            return withoutVisitorHeader((await onBlocked(request, lookup)) || refuse(), received);
        }
        return guard.forward(request, lookup);
    };
}

// `onBlocked` may go on to the app, by `NextResponse.next()` or a rewrite, and the visitor's own copy of
// LOOKUP_HEADER must not go with it. Next hands the app the request headers a response lists, or every
// one the request came with where it lists none.
function withoutVisitorHeader(response: NextResponse, received: Headers): NextResponse {
    const sent = received.get(LOOKUP_HEADER);
    const goesOn = response.headers.has('x-middleware-next') || response.headers.has('x-middleware-rewrite');
    if (sent === null || !goesOn) {
        return response;
    }
    // A copy is written to, since `onBlocked` may hand one response to every request.
    const headers = new Headers(response.headers);
    const listed = headers.get('x-middleware-override-headers');
    if (!listed) {
        const kept = new Headers(received);
        kept.delete(LOOKUP_HEADER);
        // Next's own `next()` writes the list, so its form is the installed Next's.
        for (const [name, value] of NextResponse.next({ request: { headers: kept } }).headers) {
            if (name !== 'x-middleware-next') {
                headers.set(name, value);
            }
        }
    } else if (headers.get(`x-middleware-request-${LOOKUP_HEADER}`) === sent) {
        // Only the visitor's value goes: one the app set itself is its own.
        const names = listed.split(',').filter((name) => name !== LOOKUP_HEADER);
        headers.set('x-middleware-override-headers', names.join(','));
        headers.delete(`x-middleware-request-${LOOKUP_HEADER}`);
    }
    // Next also lays a response's own headers over the request's.
    if (headers.get(LOOKUP_HEADER) === sent) {
        headers.delete(LOOKUP_HEADER);
    }
    return new NextResponse(response.body, {
        status: response.status, statusText: response.statusText, headers: headers,
    });
}

/**
 * Look up the visitor, for a proxy that does other work too.
 *
 * ```ts
 * const guard = createGuard({ apiKey: process.env.INTERNETDATA_API_KEY });
 *
 * export async function proxy(request: NextRequest) {
 *     const lookup = await guard(request);
 *     if (lookup?.result?.isTor) {
 *         return NextResponse.redirect(new URL('/verify', request.url));
 *     }
 *     return guard.forward(request, lookup);
 * }
 * ```
 */
export function createGuard(options: Options = {}) {
    warnUnknownOptions(options, Object.keys(ADAPTER_OPTIONS));
    const core = createCore<NextRequest>(options, defaultIpSelector, selectors.userAgentSelector);
    const forwarding = options.forward !== false;

    const guard = async (request: NextRequest): Promise<Lookup | undefined> =>
        core.evaluate(request);

    /**
     * Continue to your app, carrying the answer on {@link LOOKUP_HEADER}.
     *
     * **Any copy the caller sent is deleted first**, which is the entire basis
     * of trusting it downstream: without that overwrite a visitor could set the
     * header themselves and tell your app whatever they liked about their own
     * address.
     */
    guard.forward = (request: NextRequest, lookup: Lookup | undefined): NextResponse => {
        const headers = new Headers(request.headers);
        headers.delete(LOOKUP_HEADER);
        if (forwarding && lookup !== undefined) {
            headers.set(LOOKUP_HEADER, asciiJson(toForwarded(lookup)));
        }
        return NextResponse.next({ request: { headers: headers } });
    };

    return guard;
}

/**
 * Read what the proxy found, from a Server Component or Route Handler.
 *
 * ```ts
 * import { headers } from 'next/headers';
 * const lookup = readLookup(await headers());
 * ```
 *
 * It believes whatever the header holds, and only `guard.forward` and `createProxy` remove a copy the visitor
 * sent. So keep a page that reads the answer inside the proxy's `matcher`, and in a proxy of your own build
 * each response on `guard.forward`. Answers `undefined` when there is no header, as after `guard.forward` for a
 * request `skip` claimed, or with `forward` turned off.
 */
export function readLookup(source: Headers | { get(name: string): string | null }):
    ForwardedLookup | undefined {
    const raw = source.get(LOOKUP_HEADER);
    if (raw === null || raw === '') {
        return undefined;
    }
    try {
        return JSON.parse(raw) as ForwardedLookup;
    } catch {
        return undefined;
    }
}

// Typed over the interface, so `tsc` fails once Options gains a key this list lacks.
const ADAPTER_OPTIONS: Record<Exclude<keyof Options, keyof MiddlewareOptions<NextRequest>>, true> = {
    onBlocked: true,
    forward: true,
};

const view = (request: NextRequest) => ({
    header: (name: string) => request.headers.get(name) ?? undefined,
    frameworkIp: () => firstForwarded(request),
});

// Each of these is annotated rather than inferred: the inferred shape reaches
// through `next`'s own types into its transitive ones, which TypeScript refuses
// to name in a declaration file a consumer would have to resolve.
const selectors = bindSelectors<NextRequest>(view);

/**
 * The left-most `X-Forwarded-For` entry.
 *
 * **Next has no socket peer to offer.** `NextRequest.ip` was removed in Next
 * 15, and a proxy runs ahead of the server, so a forwarded header is the only
 * address available - which makes this the one adapter whose default is a
 * header rather than a connection.
 *
 * That is safe exactly when the platform in front of you OVERWRITES the header
 * (Vercel does, and so does any ingress you control that is configured to).
 * Behind something that APPENDS, the left-most entry is whatever the visitor
 * sent: use `headerIpSelector` for your platform's own header, or
 * `xffIpSelector({ depth })` to count from the right.
 */
export const defaultIpSelector: IpSelector<NextRequest> = selectors.defaultIpSelector;

/**
 * An address from `X-Forwarded-For`, left-most by default. `depth: 1` is the
 * address your nearest proxy saw, for a known number of trusted hops.
 */
export const xffIpSelector: (options?: { depth?: number }) => IpSelector<NextRequest>
    = selectors.xffIpSelector;

/**
 * An address from a single-value header your platform writes -
 * `headerIpSelector('CF-Connecting-IP')` behind Cloudflare,
 * `headerIpSelector('True-Client-IP')` behind Akamai.
 */
export const headerIpSelector: (name: string) => IpSelector<NextRequest>
    = selectors.headerIpSelector;

function firstForwarded(request: NextRequest): string | undefined {
    const chain = request.headers.get('x-forwarded-for');
    if (chain === null) {
        return undefined;
    }
    const first = chain.split(',')[0]?.trim();
    return first === '' ? undefined : first;
}

// Deliberately compact. This rides on a request header, which has a size limit
// every proxy in front of you enforces, so it carries the decision and the
// served body rather than a second copy of the idiomatic view.
// A header value is bytes, so `Headers.set` throws on anything past U+00FF: a flag emoji, a currency
// sign such as the euro's, an AS name in another script. JSON's own escapes carry those as ASCII,
// and `JSON.parse` in `readLookup` reads them back unchanged.
function asciiJson(value: ForwardedLookup): string {
    return JSON.stringify(value)
        .replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function toForwarded(lookup: Lookup): ForwardedLookup {
    return {
        ...(lookup.ip === undefined ? {} : { ip: lookup.ip }),
        ...(lookup.result === undefined ? {} : { result: lookup.result.raw }),
        ...(lookup.error === undefined ? {} : { error: lookup.error.kind }),
        blocked: lookup.blocked,
    };
}

function refuse(): NextResponse {
    return NextResponse.json({ error: 'access denied' }, { status: 403 });
}
