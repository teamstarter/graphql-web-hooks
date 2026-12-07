export type UrlOptions = {
    /** Only accept `https://` URLs. */
    requireHttps?: boolean;
    /**
     * Refuse the private, loopback, link-local and metadata addresses, checked
     * when the webhook is saved and on every send, after DNS resolution.
     */
    blockPrivateAddresses?: boolean;
};
/** An error the host can show as is: the URL of the webhook is refused. */
export declare class WebhookUrlError extends Error {
    code: string;
    constructor(message: string, code: string);
}
/**
 * Whether a webhook may not reach this IP address. Anything that is not an IP
 * address is refused.
 */
export declare function isBlockedAddress(address: string): boolean;
/** The host name of a URL, without the brackets of an IPv6 address. */
export declare function hostnameOf(url: URL): string;
/**
 * A `lookup` for http.request that refuses private addresses at connection
 * time: the address checked is the one the socket connects to, so a DNS
 * answer cannot change between the check and the connection.
 */
export declare function safeLookup(hostname: string, options: any, callback: (...args: any[]) => void): void;
/**
 * Parses and checks a webhook URL against the options. Without options, the
 * URL is only parsed when it is sent (the behaviour of the versions before 4.2).
 * Resolves the host name when `blockPrivateAddresses` is on.
 */
export declare function validateWebhookUrl(url: string, { requireHttps, blockPrivateAddresses }?: UrlOptions): Promise<URL | null>;
