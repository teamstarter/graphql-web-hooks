"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendRequest = exports.RESPONSE_BODY_LIMIT = void 0;
const http_1 = __importDefault(require("http"));
const https_1 = __importDefault(require("https"));
const net_1 = __importDefault(require("net"));
const url_1 = require("./url");
/** The response body is kept up to this size (2 KB). */
exports.RESPONSE_BODY_LIMIT = 2048;
/**
 * A text the database can store: PostgreSQL refuses the NUL character in a
 * text column, and a receiver may answer with one.
 */
function storable(text) {
    return text === null ? null : text.split('\u0000').join('\ufffd');
}
/**
 * POSTs a body to a URL, with a deadline that covers the whole exchange.
 * Redirects are not followed: a 3xx response is a failure.
 * Never throws: every problem is reported in the result.
 */
function sendRequest({ url, body, headers, timeoutMs, blockPrivateAddresses = false, }) {
    const startedAt = Date.now();
    const done = (result) => ({
        ...result,
        body: storable(result.body),
        error: storable(result.error),
        durationMs: Date.now() - startedAt,
        succeeded: result.status !== null && result.status >= 200 && result.status < 300,
    });
    return new Promise((resolve) => {
        let parsed;
        try {
            parsed = new URL(url);
        }
        catch {
            resolve(done({ status: null, body: null, error: 'Invalid URL.' }));
            return;
        }
        if (!['http:', 'https:'].includes(parsed.protocol)) {
            resolve(done({
                status: null,
                body: null,
                error: 'The URL must start with https:// or http://.',
            }));
            return;
        }
        const hostname = (0, url_1.hostnameOf)(parsed);
        if (blockPrivateAddresses &&
            net_1.default.isIP(hostname) &&
            (0, url_1.isBlockedAddress)(hostname)) {
            resolve(done({
                status: null,
                body: null,
                error: `The URL of the webhook points to a private address (${hostname}).`,
            }));
            return;
        }
        let settled = false;
        const finish = (result) => {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                resolve(done(result));
            }
        };
        let request;
        const timer = setTimeout(() => {
            finish({
                status: null,
                body: null,
                error: `No response within ${timeoutMs} ms.`,
            });
            request === null || request === void 0 ? void 0 : request.destroy();
        }, timeoutMs);
        try {
            const transport = parsed.protocol === 'https:' ? https_1.default : http_1.default;
            request = transport.request(parsed, {
                method: 'POST',
                headers: {
                    ...headers,
                    'Content-Length': String(Buffer.byteLength(body)),
                },
                // A new connection each time: sockets are never shared between checks.
                agent: false,
                lookup: blockPrivateAddresses ? url_1.safeLookup : undefined,
            });
        }
        catch (error) {
            // Invalid header name or value, for example.
            finish({ status: null, body: null, error: error.message });
            return;
        }
        request.on('response', (response) => {
            const chunks = [];
            let size = 0;
            const end = () => finish({
                status: response.statusCode || null,
                body: Buffer.concat(chunks).toString('utf8'),
                error: null,
            });
            response.on('data', (chunk) => {
                if (size < exports.RESPONSE_BODY_LIMIT) {
                    chunks.push(chunk.subarray(0, exports.RESPONSE_BODY_LIMIT - size));
                }
                size += chunk.length;
                if (size >= exports.RESPONSE_BODY_LIMIT) {
                    // Enough of the body: stop reading the rest.
                    end();
                    response.destroy();
                }
            });
            response.on('end', end);
            response.on('error', end);
        });
        request.on('error', (error) => {
            finish({
                status: null,
                body: null,
                error: error instanceof url_1.WebhookUrlError
                    ? error.message
                    : `${error.code ? error.code + ': ' : ''}${error.message}`,
            });
        });
        request.end(body);
    });
}
exports.sendRequest = sendRequest;
