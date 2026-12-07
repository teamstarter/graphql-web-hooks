"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
exports.__esModule = true;
exports.sendRequest = exports.RESPONSE_BODY_LIMIT = void 0;
var http_1 = __importDefault(require("http"));
var https_1 = __importDefault(require("https"));
var net_1 = __importDefault(require("net"));
var url_1 = require("./url");
/** The response body is kept up to this size (2 KB). */
exports.RESPONSE_BODY_LIMIT = 2048;
/**
 * POSTs a body to a URL, with a deadline that covers the whole exchange.
 * Redirects are not followed: a 3xx response is a failure.
 * Never throws: every problem is reported in the result.
 */
function sendRequest(_a) {
    var url = _a.url, body = _a.body, headers = _a.headers, timeoutMs = _a.timeoutMs, _b = _a.blockPrivateAddresses, blockPrivateAddresses = _b === void 0 ? false : _b;
    var startedAt = Date.now();
    var done = function (result) { return (__assign(__assign({}, result), { durationMs: Date.now() - startedAt, succeeded: result.status !== null && result.status >= 200 && result.status < 300 })); };
    return new Promise(function (resolve) {
        var parsed;
        try {
            parsed = new URL(url);
        }
        catch (e) {
            resolve(done({ status: null, body: null, error: 'Invalid URL.' }));
            return;
        }
        if (!['http:', 'https:'].includes(parsed.protocol)) {
            resolve(done({
                status: null,
                body: null,
                error: 'The URL must start with https:// or http://.'
            }));
            return;
        }
        var hostname = (0, url_1.hostnameOf)(parsed);
        if (blockPrivateAddresses &&
            net_1["default"].isIP(hostname) &&
            (0, url_1.isBlockedAddress)(hostname)) {
            resolve(done({
                status: null,
                body: null,
                error: "The URL of the webhook points to a private address (".concat(hostname, ").")
            }));
            return;
        }
        var settled = false;
        var finish = function (result) {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                resolve(done(result));
            }
        };
        var request;
        var timer = setTimeout(function () {
            finish({
                status: null,
                body: null,
                error: "No response within ".concat(timeoutMs, " ms.")
            });
            request === null || request === void 0 ? void 0 : request.destroy();
        }, timeoutMs);
        try {
            var transport = parsed.protocol === 'https:' ? https_1["default"] : http_1["default"];
            request = transport.request(parsed, {
                method: 'POST',
                headers: __assign(__assign({}, headers), { 'Content-Length': String(Buffer.byteLength(body)) }),
                // A new connection each time: sockets are never shared between checks.
                agent: false,
                lookup: blockPrivateAddresses ? url_1.safeLookup : undefined
            });
        }
        catch (error) {
            // Invalid header name or value, for example.
            finish({ status: null, body: null, error: error.message });
            return;
        }
        request.on('response', function (response) {
            var chunks = [];
            var size = 0;
            var end = function () {
                return finish({
                    status: response.statusCode || null,
                    body: Buffer.concat(chunks).toString('utf8'),
                    error: null
                });
            };
            response.on('data', function (chunk) {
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
        request.on('error', function (error) {
            finish({
                status: null,
                body: null,
                error: error instanceof url_1.WebhookUrlError
                    ? error.message
                    : "".concat(error.code ? error.code + ': ' : '').concat(error.message)
            });
        });
        request.end(body);
    });
}
exports.sendRequest = sendRequest;
