import type { Rules } from '@/lib/screen';

// Who is sent away from the sign-up page before Clerk's form loads.
export const TURN_AWAY: Rules = {
    signals: ['tor', 'vpn', 'proxy'],
    blockCountries: ['CU', 'IR', 'KP'],
};

// Whose new account is banned. Keep it narrower: a ban stays until you lift it.
export const BAN: Rules = {
    signals: ['tor'],
};
