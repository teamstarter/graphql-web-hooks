"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
exports.__esModule = true;
exports.signatureHeaderValue = exports.computeSignature = void 0;
var crypto_1 = __importDefault(require("crypto"));
/** HMAC SHA-256, in hex, of `<timestamp>.<body>` with the secret. */
function computeSignature(secret, timestamp, body) {
    return crypto_1["default"]
        .createHmac('sha256', secret)
        .update("".concat(timestamp, ".").concat(body))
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
        .map(function (secret) { return "sha256=".concat(computeSignature(secret, timestamp, body)); })
        .join(',');
}
exports.signatureHeaderValue = signatureHeaderValue;
