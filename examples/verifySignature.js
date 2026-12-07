const crypto = require('crypto')

/**
 * Checks the signature of a webhook delivery, on the receiver side.
 *
 * @param {string} secret The signing secret of the webhook (whsec_...).
 * @param {object} headers The request headers, with lower-case names.
 * @param {string} rawBody The request body, exactly as received.
 * @param {object} [options]
 * @param {string} [options.prefix] The header prefix, in lower case.
 * @param {number} [options.toleranceSeconds] Maximum age of a delivery.
 * @returns {boolean} true when one of the signatures matches.
 */
function verifyWebhookSignature(
  secret,
  headers,
  rawBody,
  { prefix = 'x-webhook', toleranceSeconds = 300 } = {}
) {
  const timestamp = headers[`${prefix}-timestamp`]
  const signatures = headers[`${prefix}-signature`]
  if (!timestamp || !signatures) {
    return false
  }
  // Refuses old deliveries, so that a captured request cannot be replayed.
  const age = Math.abs(Date.now() / 1000 - Number(timestamp))
  if (!Number.isFinite(age) || age > toleranceSeconds) {
    return false
  }
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex')
  // During a rotation, the header holds one signature per valid secret.
  return signatures.split(',').some((signature) => {
    const [scheme, value] = signature.trim().split('=')
    return (
      scheme === 'sha256' &&
      typeof value === 'string' &&
      value.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(value), Buffer.from(expected))
    )
  })
}

module.exports = verifyWebhookSignature
