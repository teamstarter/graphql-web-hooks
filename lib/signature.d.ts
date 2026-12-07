/** HMAC SHA-256, in hex, of `<timestamp>.<body>` with the secret. */
export declare function computeSignature(secret: string, timestamp: string | number, body: string): string;
/**
 * Value of the `<prefix>-Signature` header: `sha256=<hex>` for each secret,
 * separated by commas (the new secret first, then the previous one while it
 * is still valid).
 */
export declare function signatureHeaderValue(secrets: string[], timestamp: string | number, body: string): string;
