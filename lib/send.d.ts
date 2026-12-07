/** The response body is kept up to this size (2 KB). */
export declare const RESPONSE_BODY_LIMIT = 2048;
export type SendResult = {
    /** HTTP status, when the receiver answered. */
    status: number | null;
    /** The first 2 KB of the response body. */
    body: string | null;
    durationMs: number;
    /** Why there is no response (timeout, refused address, network error). */
    error: string | null;
    /** A 2xx response. */
    succeeded: boolean;
};
/**
 * POSTs a body to a URL, with a deadline that covers the whole exchange.
 * Redirects are not followed: a 3xx response is a failure.
 * Never throws: every problem is reported in the result.
 */
export declare function sendRequest({ url, body, headers, timeoutMs, blockPrivateAddresses, }: {
    url: string;
    body: string;
    headers: Record<string, string>;
    timeoutMs: number;
    blockPrivateAddresses?: boolean;
}): Promise<SendResult>;
