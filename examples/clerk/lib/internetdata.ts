import { InternetData } from '@internetdata/internetdata';

// Shared by the proxy and the webhook. Each lookup names this example first in its User-Agent, before the SDK's own.
export const internetdata = new InternetData({
    apiKey: process.env.INTERNETDATA_API_KEY,
    fetch: (input, init) => {
        const request = new Request(input, init);
        request.headers.set('User-Agent', `internetdata-clerk/1.0.0 ${request.headers.get('User-Agent') ?? ''}`.trim());
        return fetch(request);
    },
});
