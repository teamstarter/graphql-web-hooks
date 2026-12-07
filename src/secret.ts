import crypto from 'crypto'

/** How long the previous secret still signs the deliveries after a rotation. */
export const PREVIOUS_SECRET_VALIDITY_MS = 24 * 60 * 60 * 1000

/** A new signing secret: `whsec_` followed by 32 random bytes in hex. */
export function generateSecret() {
  return `whsec_${crypto.randomBytes(32).toString('hex')}`
}

/**
 * Gives the webhook a new secret. The previous one keeps signing the
 * deliveries, next to the new one, for 24 hours.
 * Returns the new secret: it is only readable here and at creation.
 */
export async function rotateSecret(
  webhook: any,
  { now = new Date(), transaction }: { now?: Date; transaction?: any } = {}
) {
  const secret = generateSecret()
  await webhook.update(
    {
      secret,
      previousSecret: webhook.getDataValue('secret'),
      previousSecretExpiresAt: new Date(
        now.getTime() + PREVIOUS_SECRET_VALIDITY_MS
      ),
    },
    { transaction }
  )
  return secret
}
