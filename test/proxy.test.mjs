// The adapter, driven with real NextRequest/NextResponse objects.
//
// Next has no socket peer to offer - `NextRequest.ip` was removed in Next 15 -
// so every address here arrives on a header. That is not a shortcut in the
// test: it is the only thing the runtime exposes, which is why this adapter's
// default selector is a header rather than a connection.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { NextRequest, NextResponse } from 'next/server.js';
import { InternetData } from '@internetdata/internetdata';

import {
    LOOKUP_HEADER, createGuard, createProxy, defaultIpSelector, headerIpSelector, readLookup,
    xffIpSelector,
} from '../dist/index.js';

const data = JSON.parse(readFileSync(new URL('../testdata/testdata.json', import.meta.url), 'utf8'));
// Served answers from the lookup corpus: the free plan's basics, and a paid plan's.
const FREE = data.lookup.find((c) => c.name === 'free-answer').body;
const PAID = data.lookup.find((c) => c.name === 'paid-full-shape').body;
const PUBLIC_IP = PAID.ip;

function stubClient(body = PAID) {
    const asked = [];
    const client = new InternetData({
        cache: false,
        retries: 0,
        fetch: async (input) => {
            const url = new URL(typeof input === 'string' ? input : input.url);
            const ip = decodeURIComponent(url.pathname.slice(1));
            asked.push(ip);
            return new Response(JSON.stringify({ ...body, ip: ip }), {
                status: 200, headers: { 'content-type': 'application/json' },
            });
        },
    });
    return { client: client, asked: asked };
}

function request(headers = {}, url = 'https://example.test/') {
    return new NextRequest(new Request(url, { headers: headers }));
}

const fixedIp = () => PUBLIC_IP;

test('continues and forwards the answer to the app', async () => {
    const { client: client, asked: asked } = stubClient(FREE);
    const proxy = createProxy({ client: client, ipSelector: fixedIp });

    const response = await proxy(request());
    assert.equal(response.status, 200);

    const forwarded = readLookup(overriddenHeaders(response));
    assert.equal(forwarded.ip, PUBLIC_IP);
    assert.equal(forwarded.result.location.country, 'AT');
    assert.equal(forwarded.blocked, false);
    assert.deepEqual(asked, [PUBLIC_IP]);
});

// A header carries bytes, so an answer with a flag emoji or a currency sign must still go through,
// and read back as it was served: a paid answer carries both, and every member in full.
test('forwards an answer carrying text a header cannot hold as it is', async () => {
    const { client: client } = stubClient(PAID);
    const proxy = createProxy({ client: client, ipSelector: fixedIp });

    const response = await proxy(request());
    assert.equal(response.status, 200);

    const forwarded = readLookup(overriddenHeaders(response));
    assert.equal(forwarded.result.location.currency_symbol, PAID.location.currency_symbol);
    assert.equal(forwarded.result.location.flag_emoji, PAID.location.flag_emoji);
    assert.deepEqual(forwarded.result, PAID);
});

// NextResponse.next({ request: { headers } }) does not put the headers on the
// response; it records them for the server to replay onto the onward request.
// Reading them back is the only way to assert what the app will actually see.
function overriddenHeaders(response) {
    const overridden = {};
    for (const [name, value] of response.headers) {
        const match = name.match(/^x-middleware-request-(.+)$/);
        if (match) {
            overridden[match[1]] = value;
        }
    }
    return { get: (name) => overridden[name.toLowerCase()] ?? null };
}

test('blocks with 403 on a country condition, and passes another country', async () => {
    const blocking = createProxy({
        client: stubClient(FREE).client, ipSelector: fixedIp,
        blockCondition: { location: { country: ['DE', 'AT'] } },
    });
    const denied = await blocking(request());
    assert.equal(denied.status, 403);
    assert.deepEqual(await denied.json(), { error: 'access denied' });

    const allowing = createProxy({
        client: stubClient(FREE).client, ipSelector: fixedIp,
        blockCondition: { location: { country: 'DE' } },
    });
    assert.equal((await allowing(request())).status, 200);
});

test('blocks on a network type, and on anonymity, and passes a clean answer', async () => {
    const hosting = createProxy({
        client: stubClient(PAID).client, ipSelector: fixedIp,
        blockCondition: { asn: { type: 'hosting' } },
    });
    assert.equal((await hosting(request())).status, 403);

    const anonymous = createProxy({
        client: stubClient(PAID).client, ipSelector: fixedIp,
        blockCondition: [{ isTor: true }, { isVpn: true }],
    });
    assert.equal((await anonymous(request())).status, 403);

    const passing = createProxy({
        client: stubClient({ ...PAID, is_vpn: false, vpn: {} }).client, ipSelector: fixedIp,
        blockCondition: [{ isTor: true }, { isVpn: true }],
    });
    assert.equal((await passing(request())).status, 200);
});

// Every answer carries `is_bot`, on every plan, so a condition on it blocks a
// crawler's public address and passes any other visitor's.
test('blocks a bot on isBot from its public address, and passes another visitor', async () => {
    const bot = data.lookup.find((c) => c.name === 'paid-bot').body;
    const { client: client, asked: asked } = stubClient(bot);
    const blocking = createProxy({
        client: client, ipSelector: () => bot.ip, blockCondition: { isBot: true },
    });
    assert.equal((await blocking(request())).status, 403);
    assert.deepEqual(asked, [bot.ip]);

    const allowing = createProxy({
        client: stubClient(FREE).client, ipSelector: fixedIp, blockCondition: { isBot: true },
    });
    assert.equal((await allowing(request())).status, 200);
});

// `is_place` and `place` are a paid plan's: a condition on either blocks a place's public address and passes any
// other visitor, and on the basics, which lack both, it passes with a warning.
test('blocks a place on isPlace and place.category from its public address, and passes another visitor', async () => {
    const place = data.lookup.find((c) => c.name === 'paid-every-detail').body;
    assert.equal(place.is_place, true);
    for (const blockCondition of [{ isPlace: true }, { place: { category: 'airport' } }]) {
        const { client: client, asked: asked } = stubClient(place);
        const blocking = createProxy({
            client: client, ipSelector: () => place.ip, blockCondition: blockCondition,
        });
        assert.equal((await blocking(request())).status, 403, JSON.stringify(blockCondition));
        assert.deepEqual(asked, [place.ip]);

        const allowing = createProxy({
            client: stubClient(PAID).client, ipSelector: fixedIp, blockCondition: blockCondition,
        });
        assert.equal((await allowing(request())).status, 200, JSON.stringify(blockCondition));
    }
    const hotel = createProxy({
        client: stubClient(place).client, ipSelector: () => place.ip, blockCondition: { place: { category: 'hotel' } },
    });
    assert.equal((await hotel(request())).status, 200);

    const warnings = [];
    const basics = createProxy({
        client: stubClient(FREE).client, ipSelector: fixedIp, blockCondition: { isPlace: true },
        onWarn: (message) => warnings.push(message),
    });
    assert.equal((await basics(request())).status, 200);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /isPlace/);
});

// The basics carry no company, so the forwarded record has none, and a term inside it never blocks, an empty
// one included, and is reported under the object's name; the same term blocks a paid answer's company.
test('a condition on company over an answer without one never blocks and is reported as company', async () => {
    const warnings = [];
    const lacking = createProxy({
        client: stubClient(FREE).client, ipSelector: fixedIp, blockCondition: { company: { name: '' } },
        onWarn: (m) => warnings.push(m),
    });
    const response = await lacking(request());
    assert.equal(response.status, 200);
    const forwarded = readLookup(overriddenHeaders(response));
    assert.equal(forwarded.blocked, false);
    assert.equal('company' in forwarded.result, false, 'the forwarded record carries what the API sent');
    assert.equal('abuse' in forwarded.result, false);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /names company, which your plan does not include/);

    const sent = createProxy({
        client: stubClient(PAID).client, ipSelector: fixedIp,
        blockCondition: { company: { name: PAID.company.name } }, onWarn: (m) => warnings.push(m),
    });
    assert.equal((await sent(request())).status, 403);
    assert.equal(warnings.length, 1, 'a company the answer carries is no plan gap');
});

// A capped answer is a failed lookup: nothing forwarded but the error, the request let through, one error-level
// log naming quota_exceeded however many requests fail open, and a refusal under failClosed.
test('a capped answer fails open with nothing attached, refuses under failClosed, and logs once', async () => {
    const capped = data.middleware.capped;
    const logs = [];
    const open = createProxy({
        client: stubClient(capped.body).client, ipSelector: fixedIp, blockCondition: { isVpn: true },
        onError: (m) => logs.push(m),
    });
    for (let i = 0; i < 3; i++) {
        const response = await open(request());
        assert.equal(response.status, 200);
        const forwarded = readLookup(overriddenHeaders(response));
        assert.equal(forwarded.result, undefined, 'the basics are not forwarded');
        assert.equal(forwarded.error, 'quota_exceeded');
        assert.equal(forwarded.blocked, false);
    }
    assert.equal(logs.length, 1, 'one log however many requests fail open');
    assert.match(logs[0], /quota_exceeded/);

    const closed = createProxy({
        client: stubClient(capped.body).client, ipSelector: fixedIp, blockCondition: { isVpn: true },
        failClosed: true, onError: () => {},
    });
    const refused = await closed(request());
    assert.equal(refused.status, 403);
    assert.deepEqual(await refused.json(), { error: 'access denied' });
});

test('a capped answer is logged through console.error unless onError says otherwise', async (t) => {
    const logged = t.mock.method(console, 'error', () => {});
    const proxy = createProxy({ client: stubClient(data.middleware.capped.body).client, ipSelector: fixedIp });
    assert.equal((await proxy(request())).status, 200);
    assert.equal(logged.mock.callCount(), 1);
    assert.match(String(logged.mock.calls[0].arguments[0]), /quota_exceeded/);
});

// A key past its quota is refused with a 429 quota_exceeded and no answer (the corpus's quotaSpent), a failed
// lookup like the capped one: nothing forwarded but the error, the request let through, one error-level log
// naming quota_exceeded however many requests fail open, and a refusal under failClosed.
test('a spent quota fails open with nothing attached, refuses under failClosed, and logs once', async () => {
    const q = data.middleware.quotaSpent;
    const spent = () => new InternetData({
        cache: false,
        retries: 0,
        fetch: async () => new Response(JSON.stringify(q.body), {
            status: q.status, headers: { 'content-type': 'application/json', ...q.headers },
        }),
    });
    const logs = [];
    const open = createProxy({
        client: spent(), ipSelector: fixedIp, blockCondition: { isVpn: true }, onError: (m) => logs.push(m),
    });
    for (let i = 0; i < 3; i++) {
        const response = await open(request());
        assert.equal(response.status === 200, q.expect.failOpen.passes);
        const forwarded = readLookup(overriddenHeaders(response));
        assert.equal(forwarded.result, undefined, 'no answer is forwarded');
        assert.equal(forwarded.error, 'quota_exceeded');
        assert.equal(forwarded.blocked, false);
    }
    assert.equal(logs.length, 1, 'one log however many requests fail open');
    assert.match(logs[0], new RegExp(q.expect.log.names));

    const closed = createProxy({
        client: spent(), ipSelector: fixedIp, blockCondition: { isVpn: true }, failClosed: true,
        onError: () => {},
    });
    assert.equal((await closed(request())).status === 200, q.expect.failClosed.passes);
});

test('onBlocked replaces the refusal entirely', async () => {
    const { client: client } = stubClient();
    const proxy = createProxy({
        client: client,
        ipSelector: fixedIp,
        blockCondition: { isVpn: true },
        onBlocked: (req, lookup) => NextResponse.redirect(
            new URL(`/no-vpn?p=${lookup.result.vpn.provider}`, req.url),
        ),
    });
    const response = await proxy(request());
    assert.equal(response.status, 307);
    assert.match(response.headers.get('location'), /\/no-vpn\?p=mullvad$/);
});

// Next reads nothing returned from a proxy as "carry on", which let a visitor the condition matched in.
test('an onBlocked that returns nothing is refused with the default 403', async () => {
    for (const nothing of [undefined, null, false]) {
        for (const onBlocked of [() => nothing, async () => nothing]) {
            const { client: client } = stubClient();
            const proxy = createProxy({
                client: client, ipSelector: fixedIp, blockCondition: { isVpn: true }, onBlocked: onBlocked,
            });
            const response = await proxy(request());
            assert.equal(response?.status, 403, `${onBlocked.constructor.name} ${nothing}`);
            assert.deepEqual(await response.json(), { error: 'access denied' });
        }
    }
});

// The whole basis of trusting the header downstream. Without the delete, a
// visitor sets it themselves and tells the app whatever they like.
test('a forged lookup header from the caller is deleted before ours is set', async () => {
    const { client: client } = stubClient();
    const proxy = createProxy({ client: client, ipSelector: fixedIp });

    const forged = JSON.stringify({ ip: '8.8.8.8', blocked: false, result: { is_vpn: false } });
    const response = await proxy(request({ [LOOKUP_HEADER]: forged }));

    const forwarded = readLookup(overriddenHeaders(response));
    assert.equal(forwarded.ip, PUBLIC_IP, 'the forgery survived into the app');
    assert.equal(forwarded.result.is_vpn, true);
});

test('a forged header is deleted even when nothing was looked up', async () => {
    const { client: client } = stubClient();
    const proxy = createProxy({
        client: client, ipSelector: fixedIp, skip: () => true,
    });
    const forged = JSON.stringify({ ip: '8.8.8.8', blocked: false, result: { is_vpn: false } });
    const response = await proxy(request({ [LOOKUP_HEADER]: forged }));
    assert.equal(readLookup(overriddenHeaders(response)), undefined,
        'a skipped request must not carry a caller-supplied answer');
});

// The headers the app is handed after a response that goes on to it, as Next's router builds them: the ones
// the response lists in x-middleware-override-headers, or every one the request came with where it lists
// none, then the response's own headers over them.
function appHeaders(sent, response) {
    const listed = response.headers.get('x-middleware-override-headers');
    const headers = new Headers(listed ? [] : sent);
    for (const name of listed ? listed.split(',') : []) {
        headers.set(name, response.headers.get(`x-middleware-request-${name}`));
    }
    for (const [name, value] of response.headers) {
        if (!name.startsWith('x-middleware-')) {
            headers.set(name, value);
        }
    }
    return headers;
}

const FORGED = JSON.stringify({ ip: '8.8.8.8', blocked: false, result: { is_vpn: false } });

function blockedProxy(onBlocked) {
    return createProxy({
        client: stubClient(PAID).client, ipSelector: fixedIp, blockCondition: { isVpn: true }, onBlocked: onBlocked,
    });
}

// Returns `headers` with one more, as an app setting its own would.
function withHeader(headers, name, value) {
    const copy = new Headers(headers);
    copy.set(name, value);
    return copy;
}

test('an onBlocked that goes on to the app never carries the visitor\'s lookup header', async () => {
    const other = (req) => new URL('/other', req.url);
    const ways = {
        'a bare next': () => NextResponse.next(),
        'next with the request\'s headers': (req) => NextResponse.next({ request: { headers: req.headers } }),
        'next with a header of its own': (req) => NextResponse.next({
            request: { headers: withHeader(req.headers, 'x-added', '2') },
        }),
        'a bare rewrite': (req) => NextResponse.rewrite(other(req)),
        'a rewrite with the request\'s headers': (req) => NextResponse.rewrite(other(req), {
            request: { headers: req.headers },
        }),
        'the request\'s headers as the response\'s': (req) => NextResponse.next({ headers: req.headers }),
    };
    for (const [way, onBlocked] of Object.entries(ways)) {
        const visit = request({ [LOOKUP_HEADER]: FORGED, 'x-kept': '1', cookie: 'a=1' });
        const sent = new Headers(visit.headers);
        const response = await blockedProxy(onBlocked)(visit);
        const app = appHeaders(sent, response);
        assert.equal(app.get(LOOKUP_HEADER), null, way);
        assert.deepEqual([app.get('x-kept'), app.get('cookie')], ['1', 'a=1'], way);
        assert.equal(app.get('x-added'), way === 'next with a header of its own' ? '2' : null, way);
        assert.equal(response.headers.has('x-middleware-rewrite'), way.includes('rewrite'), way);
    }
});

test('an onBlocked keeps the lookup header it set itself, and what else it wrote', async () => {
    const guard = createGuard({ client: stubClient(PAID).client, ipSelector: fixedIp, blockCondition: { isVpn: true } });
    const visit = () => request({ [LOOKUP_HEADER]: FORGED });
    const appSees = async (onBlocked) => {
        const visitor = visit();
        const sent = new Headers(visitor.headers);
        return appHeaders(sent, await blockedProxy(onBlocked)(visitor));
    };

    const own = await appSees((req) => NextResponse.next({
        request: { headers: withHeader(req.headers, LOOKUP_HEADER, 'the app\'s own') },
    }));
    assert.equal(own.get(LOOKUP_HEADER), 'the app\'s own');
    const forward = (req, lookup) => guard.forward(req, lookup);
    const forwarded = readLookup(await appSees(forward));
    assert.deepEqual([forwarded.ip, forwarded.blocked], [PUBLIC_IP, true]);
    // A visitor can work out what the app would be sent, and sending it must not have it taken off.
    const guessed = (await appSees(forward)).get(LOOKUP_HEADER);
    const again = request({ [LOOKUP_HEADER]: guessed, 'x-kept': '1' });
    const sent = new Headers(again.headers);
    assert.equal(appHeaders(sent, await blockedProxy(forward)(again)).get(LOOKUP_HEADER), guessed);

    const response = await blockedProxy(() => {
        const next = NextResponse.next({ status: 200, headers: { 'x-seen': 'yes' } });
        next.cookies.set('seen', '1');
        return next;
    })(visit());
    assert.equal(response.headers.get('x-seen'), 'yes');
    assert.equal(response.cookies.get('seen')?.value, '1');
});

// Next reads an empty list of headers as none, and passes on every header the visitor sent.
test('an onBlocked that lists the lookup header alone does not have the visitor\'s passed on', async () => {
    const visit = request({ [LOOKUP_HEADER]: FORGED, 'x-kept': '1' });
    const sent = new Headers(visit.headers);
    const response = await blockedProxy((req) => NextResponse.next({
        request: { headers: new Headers({ [LOOKUP_HEADER]: req.headers.get(LOOKUP_HEADER) ?? '' }) },
    }))(visit);
    assert.equal(readLookup(appHeaders(sent, response)), undefined);
});

// One response object may answer every request, so what one visitor sent must not be written into it.
test('a response onBlocked reuses never carries another visitor\'s headers', async () => {
    const shared = NextResponse.next();
    const written = [...shared.headers];
    const proxy = blockedProxy(() => shared);
    for (const cookie of ['a=1', 'b=2']) {
        const visit = request({ [LOOKUP_HEADER]: FORGED, cookie: cookie });
        const sent = new Headers(visit.headers);
        const app = appHeaders(sent, await proxy(visit));
        assert.deepEqual([app.get('cookie'), app.get(LOOKUP_HEADER)], [cookie, null]);
    }
    assert.deepEqual([...shared.headers], written);
});

test('a redirect or a plain response from onBlocked, or a visitor with no header, changes nothing', async () => {
    const forging = { [LOOKUP_HEADER]: FORGED };
    for (const [headers, answer] of [
        [forging, NextResponse.redirect('https://example.test/unavailable')],
        [forging, NextResponse.json({ error: 'no' }, { status: 451 })],
        [forging, new Response('no', { status: 403 })],
        [{}, NextResponse.next()],
        [{}, NextResponse.rewrite('https://example.test/other')],
    ]) {
        const written = [...answer.headers];
        const response = await blockedProxy(() => answer)(request(headers));
        assert.equal(response, answer);
        assert.deepEqual([...response.headers], written);
    }
});

test('forward: false leaves the header off entirely', async () => {
    const { client: client } = stubClient();
    const proxy = createProxy({ client: client, ipSelector: fixedIp, forward: false });
    const response = await proxy(request());
    assert.equal(readLookup(overriddenHeaders(response)), undefined);
});

test('createGuard composes with a proxy that does other work', async () => {
    const { client: client } = stubClient();
    const guard = createGuard({ client: client, ipSelector: fixedIp });

    const req = request();
    const lookup = await guard(req);
    assert.equal(lookup.result.isVpn, true);
    assert.equal(lookup.blocked, false);

    const response = guard.forward(req, lookup);
    assert.equal(readLookup(overriddenHeaders(response)).result.is_vpn, true);
});

test('skip claims the request and costs no lookup', async () => {
    const { client: client, asked: asked } = stubClient();
    const proxy = createProxy({
        client: client, ipSelector: fixedIp, blockCondition: { isVpn: true },
        skip: (req) => req.nextUrl.pathname === '/',
    });
    assert.equal((await proxy(request())).status, 200);
    assert.deepEqual(asked, []);
});

test('a failing lookup lets the visitor through', async () => {
    const failing = new InternetData({
        retries: 0,
        fetch: async () => new Response('{"error":"boom"}', { status: 500 }),
    });
    const proxy = createProxy({
        client: failing, ipSelector: fixedIp, blockCondition: { isVpn: true },
    });
    const response = await proxy(request());
    assert.equal(response.status, 200);
    assert.equal(readLookup(overriddenHeaders(response)).error, 'server_error');
});

// A repeated header is one list (RFC 9110 section 5.3): the platform hands over two X-Forwarded-For lines, a
// Headers object reads them as one joined value, and depth 1 counts hops over both, so the proxy's own line is the
// one it reads, never the visitor's first. Both addresses are public: a bogon is answered locally, and the test
// would pass without the selector ever mattering.
test('a repeated X-Forwarded-For is one list, so depth 1 reads the last line', async () => {
    const twoLines = () => {
        const headers = new Headers();
        headers.append('X-Forwarded-For', '6.6.6.6');
        headers.append('X-Forwarded-For', '8.8.4.4');
        return request(headers);
    };
    assert.equal(twoLines().headers.get('x-forwarded-for'), '6.6.6.6, 8.8.4.4');
    for (const [selector, want] of [[xffIpSelector({ depth: 1 }), '8.8.4.4'], [xffIpSelector(), '6.6.6.6']]) {
        const { client: client, asked: asked } = stubClient();
        const proxy = createProxy({ client: client, ipSelector: selector });
        assert.equal((await proxy(twoLines())).status, 200);
        assert.deepEqual(asked, [want]);
    }
});

test('selectors read what they say they read', () => {
    const chained = request({ 'x-forwarded-for': `${PUBLIC_IP}, 70.41.3.18, 150.172.238.178` });
    assert.equal(defaultIpSelector(chained), PUBLIC_IP);
    assert.equal(xffIpSelector()(chained), PUBLIC_IP);
    assert.equal(xffIpSelector({ depth: 1 })(chained), '150.172.238.178');

    const cf = request({ 'cf-connecting-ip': '45.83.91.9' });
    assert.equal(headerIpSelector('CF-Connecting-IP')(cf), '45.83.91.9');
    assert.equal(defaultIpSelector(request({})), undefined,
        'Next has no socket peer, so with no forwarded header there is no address');
});

test('no resolvable address fails open rather than blocking everyone', async () => {
    const { client: client } = stubClient();
    const warnings = [];
    const proxy = createProxy({
        client: client, blockCondition: { isVpn: true }, onWarn: (m) => warnings.push(m),
    });
    const response = await proxy(request({}));
    assert.equal(response.status, 200);
    assert.match(warnings[0], /could not resolve a client address/);
});

test('the deadline bounds the request rather than the visitor waiting on us', async () => {
    const hung = new InternetData({ retries: 0, fetch: () => new Promise(() => {}) });
    const proxy = createProxy({
        client: hung, ipSelector: fixedIp, timeoutMs: 150, blockCondition: { isVpn: true },
    });
    const started = Date.now();
    const response = await proxy(request());
    assert.equal(response.status, 200);
    assert.equal(readLookup(overriddenHeaders(response)).error, 'network');
    assert.ok(Date.now() - started < 3000, 'the visitor was held past the budget');
});

test('a condition that constrains nothing is refused at construction', () => {
    assert.throws(() => createProxy({ blockCondition: { isVpn: false } }), /constrains nothing/);
    assert.throws(() => createGuard({ blockCondition: {} }), /constrains nothing/);
});

// A key it does not read did nothing: a misspelled `blockCondition` blocked nobody without a word.
// createProxy builds its guard, so it warns once and not twice.
test('a key the proxy does not read warns once at construction, naming the options', () => {
    for (const build of [createProxy, createGuard]) {
        const warned = [];
        build({ apiKey: 'key', blockConditon: { isVpn: true }, onWarn: (message) => warned.push(message) });
        assert.deepEqual(warned, [
            'internetdata: unknown option "blockConditon", which does nothing. The options are allowBots, '
            + 'apiKey, baseUrl, blockCondition, cache, client, failClosed, forward, ipSelector, onBlocked, '
            + 'onError, onMissingField, onWarn, retries, skip, timeoutMs.',
        ], build.name);
    }
});

test('every option it reads, onBlocked and forward included, warns nothing at construction', () => {
    for (const build of [createProxy, createGuard]) {
        const warned = [];
        build({
            client: stubClient().client,
            apiKey: 'key',
            baseUrl: 'https://example.test',
            cache: false,
            timeoutMs: 1000,
            retries: 0,
            ipSelector: fixedIp,
            blockCondition: { isVpn: true },
            failClosed: false,
            allowBots: false,
            onMissingField: 'warn',
            skip: () => false,
            onWarn: (message) => warned.push(message),
            onError: () => {},
            onBlocked: () => NextResponse.json({}, { status: 403 }),
            forward: false,
        });
        assert.deepEqual(warned, [], build.name);
    }
});

// Built exactly as the README builds it: an API key from the environment and nothing
// else. Every other test passes a client, so none could see the proxy fail to start,
// or send no key, the README's way.
test('builds as the README does, with the key set and unset', async () => {
    const realFetch = globalThis.fetch;
    const savedKey = process.env.INTERNETDATA_API_KEY;
    const sent = [];
    globalThis.fetch = async (input, init) => {
        const outgoing = new Request(input, init);
        if (new URL(outgoing.url).hostname !== 'api.internetdata.io') {
            return realFetch(input, init);
        }
        sent.push({ path: new URL(outgoing.url).pathname, auth: outgoing.headers.get('authorization') });
        return new Response(JSON.stringify(FREE), {
            status: 200, headers: { 'content-type': 'application/json' },
        });
    };
    try {
        for (const key of ['readme-key', undefined]) {
            if (key === undefined) {
                delete process.env.INTERNETDATA_API_KEY;
            } else {
                process.env.INTERNETDATA_API_KEY = key;
            }
            sent.length = 0;

            const proxy = createProxy({ apiKey: process.env.INTERNETDATA_API_KEY });

            const response = await proxy(request({ 'x-forwarded-for': PUBLIC_IP }));
            assert.equal(response.status, 200, `key ${key}`);
            assert.equal(readLookup(overriddenHeaders(response))?.result?.location.country, 'AT', `key ${key}`);
            assert.deepEqual(sent, [{ path: `/${PUBLIC_IP}`, auth: key === undefined ? null : `Bearer ${key}` }]);
        }
    } finally {
        globalThis.fetch = realFetch;
        if (savedKey === undefined) {
            delete process.env.INTERNETDATA_API_KEY;
        } else {
            process.env.INTERNETDATA_API_KEY = savedKey;
        }
    }
});

// allowBots as the README builds it, with a public visitor on X-Forwarded-For:
// the agent that reaches the API is the visitor's own, a verified crawler passes
// the condition it meets, a spoofed or not_bot one is refused, and off sends none.
// A NextRequest built here carries no User-Agent of its own.
test('allowBots sends the visitor\'s User-Agent and lets only a verified crawler through', async () => {
    const realFetch = globalThis.fetch;
    const googlebot = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
    const sent = [];
    let verdict = 'verified';
    globalThis.fetch = async (input, init) => {
        const outgoing = new Request(input, init);
        const url = new URL(outgoing.url);
        if (url.hostname !== 'api.internetdata.io') {
            return realFetch(input, init);
        }
        const agent = url.searchParams.get('user_agent');
        sent.push({ path: url.pathname, agent: agent });
        return new Response(JSON.stringify({
            ...PAID, ip: PUBLIC_IP, is_bot: true,
            ...(agent === null ? {} : { user_agent: { agent: 'Googlebot', kind: 'bot', verdict: verdict } }),
        }), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const visitor = (headers) => request({ 'x-forwarded-for': PUBLIC_IP, ...headers });
    try {
        assert.equal(visitor({}).headers.get('user-agent'), null);
        const on = createProxy({ apiKey: 'readme-key', cache: false, onWarn: () => {}, blockCondition: { isBot: true }, allowBots: true });
        for (const [v, status] of [['verified', 200], ['spoofed', 403], ['not_bot', 403], ['unverifiable', 403]]) {
            verdict = v;
            sent.length = 0;
            const response = await on(visitor({ 'user-agent': googlebot }));
            assert.equal(response.status, status, v);
            assert.deepEqual(sent, [{ path: `/${PUBLIC_IP}`, agent: googlebot }], `${v}: the visitor's own agent arrived`);
            if (status === 200) {
                assert.ok(response.headers.get('x-middleware-override-headers').split(',').includes(LOOKUP_HEADER));
                assert.equal(readLookup(overriddenHeaders(response)).result.user_agent.verdict, 'verified');
            }
        }
        verdict = 'verified';
        for (const headers of [{}, { 'user-agent': '' }]) {
            sent.length = 0;
            assert.equal((await on(visitor(headers))).status, 403, JSON.stringify(headers));
            assert.deepEqual(sent, [{ path: `/${PUBLIC_IP}`, agent: null }], `${JSON.stringify(headers)} sends none`);
        }
        const off = createProxy({ apiKey: 'readme-key', cache: false, onWarn: () => {}, blockCondition: { isBot: true } });
        sent.length = 0;
        assert.equal((await off(visitor({ 'user-agent': googlebot }))).status, 403);
        assert.deepEqual(sent, [{ path: `/${PUBLIC_IP}`, agent: null }], 'off sends none');
        const forged = createProxy({
            apiKey: 'readme-key', cache: false, onWarn: () => {}, blockCondition: { userAgent: { verdict: 'spoofed' } },
            allowBots: true,
        });
        verdict = 'spoofed';
        assert.equal((await forged(visitor({ 'user-agent': googlebot }))).status, 403);
        verdict = 'verified';
        assert.equal((await forged(visitor({ 'user-agent': googlebot }))).status, 200);
    } finally {
        globalThis.fetch = realFetch;
    }
});

// The bound, through a real request cycle from public peers: with a stub answering `verified` to
// any agent, four crawler agents an address reach the API, the fifth arrives bare and is refused,
// a known one is sent again, a browser's is never sent, and another address has its own four.
test('allowBots sends only a crawler\'s User-Agent, at most four an address', async () => {
    const realFetch = globalThis.fetch;
    const crawler = (n) => `Mozilla/5.0 (compatible; Examplebot/${n}.0)`;
    const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36';
    const OTHER_IP = '66.249.66.2';
    const sent = [];
    globalThis.fetch = async (input, init) => {
        const url = new URL(new Request(input, init).url);
        if (url.hostname !== 'api.internetdata.io') {
            return realFetch(input, init);
        }
        const agent = url.searchParams.get('user_agent');
        const ip = decodeURIComponent(url.pathname.slice(1));
        sent.push({ ip: ip, agent: agent });
        return new Response(JSON.stringify({
            ...PAID, ip: ip, is_bot: true, bot: {},
            ...(agent === null ? {} : { user_agent: { agent: 'Examplebot', kind: 'bot', verdict: 'verified' } }),
        }), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const proxy = createProxy({ apiKey: 'readme-key', cache: false, onWarn: () => {}, blockCondition: { isBot: true }, allowBots: true });
    const get = async (ip, agent) => (await proxy(request({ 'x-forwarded-for': ip, 'user-agent': agent }))).status;
    try {
        for (const n of [1, 2, 3, 4]) {
            assert.equal(await get(PUBLIC_IP, crawler(n)), 200, `agent ${n}`);
        }
        assert.equal(await get(PUBLIC_IP, crawler(5)), 403, 'the fifth arrives bare and is refused');
        assert.equal(await get(PUBLIC_IP, crawler(1)), 200, 'a known agent is still sent');
        assert.equal(await get(PUBLIC_IP, chrome), 403, 'a browser\'s agent is never sent');
        assert.equal(await get(OTHER_IP, crawler(5)), 200, 'each address has its own four');
        assert.deepEqual(sent, [
            ...[1, 2, 3, 4].map((n) => ({ ip: PUBLIC_IP, agent: crawler(n) })),
            { ip: PUBLIC_IP, agent: null },
            { ip: PUBLIC_IP, agent: crawler(1) },
            { ip: PUBLIC_IP, agent: null },
            { ip: OTHER_IP, agent: crawler(5) },
        ]);
    } finally {
        globalThis.fetch = realFetch;
    }
});

// The README's own proxy for a crawler whose agent was not sent, run as written but for its types and imports.
// A paid plan serves `bot`, `{}` for an address that is no bot's, and a plan without it leaves the member out.
test('the README\'s withheld-agent proxy refuses only where bot was served and is not verified', async () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    const block = /```ts\n(import \{ NextResponse \}[^`]*agentWithheld[^`]*)```/.exec(readme)[1];
    const code = block.replace(/^import .*\n/gm, '').replace('export async function', 'async function')
        .replace(': NextRequest', '');
    // A crawler's name past the cut, so the lookup goes without the agent.
    const padded = `${'x'.repeat(1100)} Googlebot`;
    const realFetch = globalThis.fetch;
    const savedKey = process.env.INTERNETDATA_API_KEY;
    process.env.INTERNETDATA_API_KEY = 'readme-key';
    try {
        for (const [body, status] of [[{ ...PAID, bot: {} }, 403], [{ ...PAID, bot: { verified: true } }, 200], [FREE, 200]]) {
            globalThis.fetch = async () => new Response(JSON.stringify({ ...body, ip: PUBLIC_IP }), {
                status: 200, headers: { 'content-type': 'application/json' },
            });
            const proxy = new Function('createGuard', 'NextResponse', `${code}\nreturn proxy;`)(createGuard, NextResponse);
            const res = await proxy(request({ 'x-forwarded-for': PUBLIC_IP, 'user-agent': padded }));
            assert.equal(res.status, status, JSON.stringify(body.bot));
        }
    } finally {
        globalThis.fetch = realFetch;
        if (savedKey === undefined) {
            delete process.env.INTERNETDATA_API_KEY;
        } else {
            process.env.INTERNETDATA_API_KEY = savedKey;
        }
    }
});

// Plain JavaScript can pass an `async` ipSelector. What it resolves to is checked, and one that rejects fails the
// request, so the app never runs for a visitor nobody looked up.
test('an async ipSelector is waited for, and one that rejects fails the request', async () => {
    const { client: client, asked: asked } = stubClient(PAID);
    const visit = (ipSelector) => createProxy({
        client: client, ipSelector: ipSelector, blockCondition: { isVpn: true },
    })(request());
    assert.equal((await visit(async () => PUBLIC_IP)).status, 403);
    await assert.rejects(visit(async () => {
        throw new Error('edge down');
    }), /edge down/);
    await assert.rejects(visit(() => Promise.reject(undefined)), Error);
    assert.deepEqual(asked, [PUBLIC_IP]);
});
