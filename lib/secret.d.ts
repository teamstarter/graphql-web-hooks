/** How long the previous secret still signs the deliveries after a rotation. */
export declare const PREVIOUS_SECRET_VALIDITY_MS: number;
/** A new signing secret: `whsec_` followed by 32 random bytes in hex. */
export declare function generateSecret(): string;
/**
 * Gives the webhook a new secret. The previous one keeps signing the
 * deliveries, next to the new one, for 24 hours.
 * Returns the new secret: it is only readable here and at creation.
 */
export declare function rotateSecret(webhook: any, { now, transaction }?: {
    now?: Date;
    transaction?: any;
}): Promise<string>;
