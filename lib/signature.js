"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.signatureHeaderValue = exports.computeSignature = void 0;
const crypto_1 = __importDefault(require("crypto"));
/** HMAC SHA-256, in hex, of `<timestamp>.<body>` with the secret. */
function computeSignature(secret, timestamp, body) {
    return crypto_1.default
        .createHmac('sha256', secret)
        .update(`${timestamp}.${body}`)
        .digest('hex');
}
exports.computeSignature = computeSignature;
/**
 * Value of the `<prefix>-Signature` header: `sha256=<hex>` for each secret,
 * separated by commas (the new secret first, then the previous one while it
 * is still valid).
 */
function signatureHeaderValue(secrets, timestamp, body) {
    return secrets
        .map((secret) => `sha256=${computeSignature(secret, timestamp, body)}`)
        .join(',');
}
exports.signatureHeaderValue = signatureHeaderValue;
