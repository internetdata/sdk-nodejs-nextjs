import { clerkClient } from '@clerk/nextjs/server';
import { verifyWebhook } from '@clerk/nextjs/webhooks';
import { InternetDataError } from '@internetdata/internetdata';
import type { NextRequest } from 'next/server';
import { internetdata } from '@/lib/internetdata';
import { matchesOf, signalsOf } from '@/lib/screen';
import { BAN } from '@/rules';

// Where each new user signed up from, kept on the user, and the user banned when it matches BAN.
export async function POST(request: NextRequest) {
    let event;
    try {
        // Checks the Svix signature against CLERK_WEBHOOK_SIGNING_SECRET.
        event = await verifyWebhook(request);
    } catch {
        return new Response('not signed by Clerk', { status: 400 });
    }
    if (event.type !== 'user.created') {
        return new Response(null, { status: 204 });
    }
    // Every Clerk webhook event carries the request that caused it; for user.created, the sign-up.
    const ip = event.event_attributes?.http_request?.client_ip;
    if (!ip) {
        return new Response(null, { status: 204 });
    }

    let result;
    try {
        result = await internetdata.lookup(ip, { timeoutMs: 5000, retries: 0 });
    } catch (err) {
        // The user stays as they are, and Clerk sends the event again later, since this answer isn't a success.
        console.error('InternetData lookup failed', err instanceof InternetDataError ? err.kind : err);
        return new Response('the lookup failed', { status: 503 });
    }

    const clerk = await clerkClient();
    await clerk.users.updateUserMetadata(event.data.id, {
        privateMetadata: {
            internetdata: {
                ip,
                country: result.location.country || null,
                network: result.asn.asn ? `AS${result.asn.asn} ${result.asn.name}` : null,
                company: result.company?.name || null,
                signals: signalsOf(result),
                vpnProvider: result.vpn?.provider_name || null,
                checkedAt: new Date().toISOString(),
            },
        },
    });
    if (matchesOf(result, BAN).length > 0) {
        await clerk.users.banUser(event.data.id);
    }
    return new Response(null, { status: 204 });
}
