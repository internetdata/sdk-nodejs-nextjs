// The shared conformance corpus, asserted through a real proxy rather than
// against the core directly. The core has its own suite in the client
// SDK; what this adds is proof that the adapter wires it up - that a matching
// condition actually refuses the request and a plan gap actually surfaces.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { NextRequest } from 'next/server.js';
import { InternetData } from '@internetdata/internetdata';

import { createProxy, readLookup } from '../dist/index.js';

const data = JSON.parse(readFileSync(new URL('../testdata/testdata.json', import.meta.url), 'utf8'));

// The corpus speaks the wire's names so every language can read it. Only the
// top-level members are renamed, exactly as a response is: the objects under
// them keep their wire keys in this SDK too, so a path such as `location.city`
// renames its first segment alone.
const camel = (name) => name.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const idiomPath = (path) => path.replace(/^[^.]+/, camel);

function toIdiom(condition) {
    if (Array.isArray(condition)) {
        return condition.map(toIdiom);
    }
    return Object.fromEntries(Object.entries(condition).map(([k, v]) => [camel(k), v]));
}

function request() {
    return new NextRequest(new Request('https://example.test/'));
}

// The headers NextResponse.next() records for the server to replay onto the onward request.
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

for (const c of data.middleware.conditions) {
    test(`corpus: ${c.name}`, async () => {
        const ip = c.bogon ?? c.body.ip;
        const client = new InternetData({
            cache: false,
            retries: 0,
            fetch: async () => new Response(JSON.stringify(c.body ?? {}), {
                status: 200, headers: { 'content-type': 'application/json' },
            }),
        });
        const warnings = [];
        const proxy = createProxy({
            client: client,
            ipSelector: () => ip,
            blockCondition: toIdiom(c.condition),
            onWarn: (m) => warnings.push(m),
        });
        const res = await proxy(request());

        assert.equal(res.status, c.expect.blocked ? 403 : 200, c.why);
        if (!c.expect.blocked) {
            // A 200 alone passes with the proxy removed: the answer it forwarded is the proof.
            const forwarded = readLookup(overriddenHeaders(res));
            assert.equal(forwarded?.ip, ip, c.why);
            assert.equal(forwarded.blocked, false, c.why);
            // A bogon never reached the API, so it forwards no served body to read the address from. A served
            // answer is forwarded as served, with is_vpn where the API sent it and nowhere else.
            if (c.bogon === undefined) {
                assert.equal(forwarded.result?.ip, ip, c.why);
                assert.equal('is_vpn' in forwarded.result, c.body.is_vpn !== undefined, c.why);
                assert.equal(forwarded.result.is_vpn, c.body.is_vpn, c.why);
            }
        }
        const missing = c.expect.missing.map(idiomPath);
        const reported = warnings.filter((w) => w.includes('does not include'));
        assert.equal(reported.length, missing.length === 0 ? 0 : 1, c.why);
        for (const member of missing) {
            assert.ok(reported[0].includes(member), `${c.why} (${member} not named in: ${reported[0]})`);
        }
    });
}

for (const c of data.middleware.invalidConditions) {
    test(`corpus: refuses ${c.name}`, () => {
        assert.throws(
            () => createProxy({ blockCondition: toIdiom(c.condition) }),
            /constrains nothing/,
            c.why,
        );
    });
}

test('the corpus is the one emitted for this repo', () => {
    assert.ok(data.middleware.conditions.length > 0, 'no middleware corpus - run emit.mjs');
    assert.ok(data.isBogon.length > 0, 'no bogon corpus - run emit.mjs');
});
