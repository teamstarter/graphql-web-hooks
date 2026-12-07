"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.rotateSecret = exports.generateSecret = exports.PREVIOUS_SECRET_VALIDITY_MS = void 0;
const crypto_1 = __importDefault(require("crypto"));
/** How long the previous secret still signs the deliveries after a rotation. */
exports.PREVIOUS_SECRET_VALIDITY_MS = 24 * 60 * 60 * 1000;
/** A new signing secret: `whsec_` followed by 32 random bytes in hex. */
function generateSecret() {
    return `whsec_${crypto_1.default.randomBytes(32).toString('hex')}`;
}
exports.generateSecret = generateSecret;
/**
 * Gives the webhook a new secret. The previous one keeps signing the
 * deliveries, next to the new one, for 24 hours.
 * Returns the new secret: it is only readable here and at creation.
 */
async function rotateSecret(webhook, { now = new Date(), transaction } = {}) {
    const secret = generateSecret();
    await webhook.update({
        secret,
        previousSecret: webhook.getDataValue('secret'),
        previousSecretExpiresAt: new Date(now.getTime() + exports.PREVIOUS_SECRET_VALIDITY_MS),
    }, { transaction });
    return secret;
}
exports.rotateSecret = rotateSecret;
