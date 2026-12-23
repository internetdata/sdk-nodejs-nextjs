import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { createGuard } from 'internetdata-next';
import { NextResponse } from 'next/server';
import { internetdata } from '@/lib/internetdata';
import { matchesOf } from '@/lib/screen';
import { TURN_AWAY } from '@/rules';

// The sign-up pages, where a visitor the rules match is sent to /no-sign-up before Clerk's form loads. Clerk's form
// posts to Clerk's own Frontend API, which this never sees, so the webhook in app/api/webhooks/clerk is what catches
// every sign-up; this only turns most of them away earlier.
const isSignUp = createRouteMatcher(['/sign-up(.*)']);

const guard = createGuard({ client: internetdata });

export const proxy = clerkMiddleware(async (_auth, request) => {
    if (!isSignUp(request)) {
        // Still drops any copy of the lookup's header that the visitor sent, so no page can take one for ours.
        return guard.forward(request, undefined);
    }
    const lookup = await guard(request);
    // A lookup that failed has no result, and the visitor goes through.
    if (lookup?.result && matchesOf(lookup.result, TURN_AWAY).length > 0) {
        return NextResponse.redirect(new URL('/no-sign-up', request.url));
    }
    return guard.forward(request, lookup);
});

export const config = {
    matcher: ['/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)', '/(api|trpc)(.*)'],
};
