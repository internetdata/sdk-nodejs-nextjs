import type { Result } from '@internetdata/internetdata';

// How someone can connect, and the fields of an answer that say so.
const SIGNALS = {
    vpn: ['isVpn'],
    tor: ['isTor'],
    proxy: ['isResproxy', 'isDcproxy', 'isIspproxy', 'isMobproxy', 'isPubproxy'],
    relay: ['isRelay'],
    hosting: ['isHosting'],
    smtp: ['isSmtp'],
} as const satisfies Record<string, readonly (keyof Result)[]>;

export type Signal = keyof typeof SIGNALS;

/** What to act on. Leave out what you don't use, and set one of `blockCountries` and `allowCountries`. */
export interface Rules {
    signals?: Signal[];
    /** Two-letter codes of the countries to act on, such as `GB`. */
    blockCountries?: string[];
    /** Two-letter codes of the only countries to leave alone. */
    allowCountries?: string[];
    /** AS numbers. */
    networks?: number[];
    /** Domains or whole names. */
    companies?: string[];
}

/**
 * How an address connects. iCloud Private Relay, Apple's service for iPhone and Mac users, is often seen as a
 * hosting server and a residential proxy too, so on a relay neither of those two counts.
 */
export function signalsOf(result: Result): Signal[] {
    return (Object.keys(SIGNALS) as Signal[]).filter((signal) => {
        if (result.isRelay && signal === 'hosting') {
            return false;
        }
        return SIGNALS[signal].some((field) => result[field] === true && !(result.isRelay && field === 'isResproxy'));
    });
}

/**
 * Which of the rules an answer matches. What your key isn't answered is unknown rather than clean, so it matches
 * nothing, and neither does a country that isn't known or a bot its operator vouches for, such as Googlebot.
 */
export function matchesOf(result: Result, rules: Rules): string[] {
    const { signals = [], blockCountries = [], allowCountries = [], networks = [], companies = [] } = rules;
    for (const signal of signals.filter((s) => SIGNALS[s].every((field) => result[field] === undefined))) {
        warnOnce(signal);
    }
    if (companies.length > 0 && !result.company) {
        warnOnce('companies');
    }
    if (result.bot?.verified) {
        return [];
    }

    const matched: string[] = signalsOf(result).filter((signal) => signals.includes(signal));
    const { country } = result.location;
    const inList = (codes: string[]) => codes.some((code) => code.toUpperCase() === country);
    if (country && (allowCountries.length > 0 ? !inList(allowCountries) : inList(blockCountries))) {
        matched.push('country');
    }
    if (networks.includes(result.asn.asn)) {
        matched.push('network');
    }
    const listed = companies.map((company) => company.toLowerCase());
    if ([result.company?.domain, result.company?.name].some((name) => name && listed.includes(name.toLowerCase()))) {
        matched.push('company');
    }
    return matched;
}

const said = new Set<string>();

function warnOnce(rule: string) {
    if (!said.has(rule)) {
        said.add(rule);
        console.warn(`The rule for ${rule} matches nobody, since your InternetData key's answers leave it out.`
            + ' The plans that answer it: https://internetdata.io/pricing');
    }
}
