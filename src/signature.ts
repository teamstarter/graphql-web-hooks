import crypto from 'crypto'

/** HMAC SHA-256, in hex, of `<timestamp>.<body>` with the secret. */
export function computeSignature(
  secret: string,
  timestamp: string | number,
  body: string
) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${body}`)
    .digest('hex')
}

/**
 * Value of the `<prefix>-Signature` header: `sha256=<hex>` for each secret,
 * separated by commas (the new secret first, then the previous one while it
 * is still valid).
 */
export function signatureHeaderValue(
  secrets: string[],
  timestamp: string | number,
  body: string
) {
  return secrets
    .map((secret) => `sha256=${computeSignature(secret, timestamp, body)}`)
    .join(',')
}
