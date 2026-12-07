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
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g;
    return g = { next: verb(0), "throw": verb(1), "return": verb(2) }, typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
exports.__esModule = true;
exports.DEFAULT_RETRY_DELAYS_MS = void 0;
var sequelize_1 = require("sequelize");
var models_1 = __importDefault(require("./models"));
var send_1 = require("./send");
var signature_1 = require("./signature");
var url_1 = require("./url");
exports.DEFAULT_RETRY_DELAYS_MS = [
    60 * 1000,
    10 * 60 * 1000,
    60 * 60 * 1000,
];
/**
 * Sends the events of the host to its webhooks: one delivery row per webhook,
 * signed, with retries and a pause after repeated failures.
 */
function createWebhookService(options) {
    var _a, _b, _c, _d, _e, _f;
    if (!options || typeof options.getScopeFromContext !== 'function') {
        throw new Error('createWebhookService: getScopeFromContext must be a function that returns the securityMetadata of the webhooks to reach.');
    }
    var config = __assign(__assign({}, options), { 
        // An option given as undefined keeps its default.
        headerPrefix: (_a = options.headerPrefix) !== null && _a !== void 0 ? _a : 'X-Webhook', timeoutMs: (_b = options.timeoutMs) !== null && _b !== void 0 ? _b : 10000, retryDelaysMs: (_c = options.retryDelaysMs) !== null && _c !== void 0 ? _c : exports.DEFAULT_RETRY_DELAYS_MS, pauseAfterFailures: (_d = options.pauseAfterFailures) !== null && _d !== void 0 ? _d : 10, requireHttps: (_e = options.requireHttps) !== null && _e !== void 0 ? _e : false, blockPrivateAddresses: (_f = options.blockPrivateAddresses) !== null && _f !== void 0 ? _f : false });
    var models = function () {
        return (0, models_1["default"])({
            dbConfig: config.dbConfig || {},
            sequelizeInstance: config.sequelizeInstance
        });
    };
    // Lease of a delivery being sent: if the process stops in the middle, the
    // delivery is due again once the lease is over.
    var leaseUntil = function (now) {
        return new Date(now.getTime() + config.timeoutMs + 60 * 1000);
    };
    function targetsWhere(context) {
        return __awaiter(this, void 0, void 0, function () {
            var scope, list;
            var _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0: return [4 /*yield*/, config.getScopeFromContext(context)];
                    case 1:
                        scope = _b.sent();
                        list = scope === null || scope === undefined ? [] : [].concat(scope);
                        if (list.length === 0) {
                            return [2 /*return*/, null];
                        }
                        return [2 /*return*/, (_a = {},
                                _a[sequelize_1.Op.or] = list.map(function (metadata) { return ({
                                    securityMetadata: metadata === undefined ? null : metadata
                                }); }),
                                _a)];
                }
            });
        });
    }
    /** The webhooks that receive this event in this context (paused ones excluded). */
    function findTargets(_a) {
        var eventType = _a.eventType, context = _a.context;
        return __awaiter(this, void 0, void 0, function () {
            var where;
            var _b, _c;
            return __generator(this, function (_d) {
                switch (_d.label) {
                    case 0: return [4 /*yield*/, targetsWhere(context)];
                    case 1:
                        where = _d.sent();
                        if (!where) {
                            return [2 /*return*/, []];
                        }
                        return [2 /*return*/, models().webhook.findAll({
                                where: (_b = {}, _b[sequelize_1.Op.and] = [where, { state: (_c = {}, _c[sequelize_1.Op.ne] = 'paused', _c) }], _b),
                                include: [
                                    {
                                        model: models().eventType,
                                        as: 'eventTypes',
                                        required: true,
                                        attributes: [],
                                        where: { type: [eventType, 'all'] }
                                    },
                                ],
                                order: [['id', 'ASC']]
                            })];
                }
            });
        });
    }
    function hasWebhookForEventType(_a) {
        var eventType = _a.eventType, context = _a.context;
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0: return [4 /*yield*/, findTargets({ eventType: eventType, context: context })];
                    case 1: return [2 /*return*/, (_b.sent()).length > 0];
                }
            });
        });
    }
    function signingSecrets(webhook, now) {
        var secrets = [];
        var secret = webhook.getDataValue('secret');
        if (secret) {
            secrets.push(secret);
        }
        var previous = webhook.getDataValue('previousSecret');
        var expiresAt = webhook.getDataValue('previousSecretExpiresAt');
        if (previous &&
            expiresAt &&
            new Date(expiresAt).getTime() > now.getTime()) {
            secrets.push(previous);
        }
        return secrets;
    }
    function send(webhook, delivery) {
        return __awaiter(this, void 0, void 0, function () {
            var now, error_1, customHeaders, body, timestamp, prefix, headers, _i, customHeaders_1, header, _a, _b, name_1, secrets;
            return __generator(this, function (_c) {
                switch (_c.label) {
                    case 0:
                        now = new Date();
                        _c.label = 1;
                    case 1:
                        _c.trys.push([1, 3, , 4]);
                        return [4 /*yield*/, (0, url_1.validateWebhookUrl)(webhook.url, config)];
                    case 2:
                        _c.sent();
                        return [3 /*break*/, 4];
                    case 3:
                        error_1 = _c.sent();
                        return [2 /*return*/, {
                                status: null,
                                body: null,
                                durationMs: 0,
                                error: error_1.message,
                                succeeded: false
                            }];
                    case 4: return [4 /*yield*/, models().header.findAll({
                            where: { webhookId: webhook.id },
                            order: [['id', 'ASC']]
                        })];
                    case 5:
                        customHeaders = _c.sent();
                        body = JSON.stringify(delivery.payload === undefined ? null : delivery.payload);
                        timestamp = String(Math.floor(now.getTime() / 1000));
                        prefix = config.headerPrefix;
                        headers = {};
                        for (_i = 0, customHeaders_1 = customHeaders; _i < customHeaders_1.length; _i++) {
                            header = customHeaders_1[_i];
                            headers[header.getDataValue('key')] = header.getDataValue('value');
                        }
                        // The headers of the library come last: a custom header cannot replace them.
                        for (_a = 0, _b = Object.keys(headers); _a < _b.length; _a++) {
                            name_1 = _b[_a];
                            if (name_1.toLowerCase() === 'content-type' ||
                                name_1.toLowerCase().startsWith("".concat(prefix.toLowerCase(), "-"))) {
                                delete headers[name_1];
                            }
                        }
                        headers['Content-Type'] = 'application/json';
                        headers["".concat(prefix, "-Event")] = delivery.eventType;
                        headers["".concat(prefix, "-Delivery")] = String(delivery.id);
                        headers["".concat(prefix, "-Timestamp")] = timestamp;
                        secrets = signingSecrets(webhook, now);
                        if (secrets.length) {
                            headers["".concat(prefix, "-Signature")] = (0, signature_1.signatureHeaderValue)(secrets, timestamp, body);
                        }
                        return [2 /*return*/, (0, send_1.sendRequest)({
                                url: webhook.url,
                                body: body,
                                headers: headers,
                                timeoutMs: config.timeoutMs,
                                blockPrivateAddresses: config.blockPrivateAddresses
                            })];
                }
            });
        });
    }
    function toResult(delivery) {
        return {
            webhookId: delivery.webhookId,
            deliveryId: delivery.id,
            status: delivery.status,
            succeeded: delivery.status === 'succeeded',
            responseStatus: delivery.responseStatus,
            durationMs: delivery.durationMs,
            error: delivery.error,
            attempt: delivery.attempt,
            nextAttemptAt: delivery.nextAttemptAt
        };
    }
    /** A delivery ended without a 2xx response, after its last retry. */
    function recordFinalFailure(webhook, delivery, now) {
        return __awaiter(this, void 0, void 0, function () {
            var Webhook, paused, error_2;
            var _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        Webhook = models().webhook;
                        return [4 /*yield*/, Webhook.increment('consecutiveFailures', {
                                where: { id: webhook.id }
                            })];
                    case 1:
                        _b.sent();
                        return [4 /*yield*/, webhook.reload()];
                    case 2:
                        _b.sent();
                        if (webhook.state === 'paused') {
                            return [2 /*return*/];
                        }
                        if (!(webhook.consecutiveFailures >= config.pauseAfterFailures)) return [3 /*break*/, 9];
                        return [4 /*yield*/, Webhook.update({ state: 'paused', pausedAt: now }, { where: { id: webhook.id, state: (_a = {}, _a[sequelize_1.Op.ne] = 'paused', _a) } })];
                    case 3:
                        paused = (_b.sent())[0];
                        if (!(paused && config.onWebhookPaused)) return [3 /*break*/, 8];
                        return [4 /*yield*/, webhook.reload()];
                    case 4:
                        _b.sent();
                        _b.label = 5;
                    case 5:
                        _b.trys.push([5, 7, , 8]);
                        return [4 /*yield*/, config.onWebhookPaused({ webhook: webhook, lastDelivery: delivery })];
                    case 6:
                        _b.sent();
                        return [3 /*break*/, 8];
                    case 7:
                        error_2 = _b.sent();
                        console.error('[graphql-web-hook] onWebhookPaused failed', error_2);
                        return [3 /*break*/, 8];
                    case 8: return [2 /*return*/];
                    case 9: return [4 /*yield*/, Webhook.update({ state: 'failing' }, { where: { id: webhook.id, state: 'active' } })];
                    case 10:
                        _b.sent();
                        return [2 /*return*/];
                }
            });
        });
    }
    /**
     * Makes one attempt of a delivery and records its result.
     * `retry`: when the attempt fails, schedule the next one if any is left.
     */
    function attempt(webhook, delivery, _a) {
        var retry = _a.retry, _b = _a.now, now = _b === void 0 ? new Date() : _b;
        return __awaiter(this, void 0, void 0, function () {
            var result, attemptNumber, response, delay;
            var _c;
            return __generator(this, function (_d) {
                switch (_d.label) {
                    case 0: return [4 /*yield*/, send(webhook, delivery)];
                    case 1:
                        result = _d.sent();
                        attemptNumber = delivery.attempt + 1;
                        response = {
                            attempt: attemptNumber,
                            responseStatus: result.status,
                            responseBody: result.body,
                            error: result.error,
                            durationMs: result.durationMs
                        };
                        if (!result.succeeded) return [3 /*break*/, 5];
                        return [4 /*yield*/, delivery.update(__assign(__assign({}, response), { status: 'succeeded', nextAttemptAt: null }))];
                    case 2:
                        _d.sent();
                        if (!!delivery.isTest) return [3 /*break*/, 4];
                        return [4 /*yield*/, models().webhook.update({ consecutiveFailures: 0, state: 'active' }, { where: { id: webhook.id, state: (_c = {}, _c[sequelize_1.Op.ne] = 'paused', _c) } })];
                    case 3:
                        _d.sent();
                        _d.label = 4;
                    case 4: return [2 /*return*/, toResult(delivery)];
                    case 5:
                        delay = config.retryDelaysMs[attemptNumber - 1];
                        if (!(retry && !delivery.isTest && delay !== undefined)) return [3 /*break*/, 7];
                        return [4 /*yield*/, delivery.update(__assign(__assign({}, response), { status: 'pending', nextAttemptAt: new Date(now.getTime() + delay) }))];
                    case 6:
                        _d.sent();
                        return [2 /*return*/, toResult(delivery)];
                    case 7: return [4 /*yield*/, delivery.update(__assign(__assign({}, response), { status: 'failed', nextAttemptAt: null }))];
                    case 8:
                        _d.sent();
                        if (!!delivery.isTest) return [3 /*break*/, 10];
                        return [4 /*yield*/, recordFinalFailure(webhook, delivery, now)];
                    case 9:
                        _d.sent();
                        _d.label = 10;
                    case 10: return [2 /*return*/, toResult(delivery)];
                }
            });
        });
    }
    function createDelivery(webhook, _a) {
        var eventType = _a.eventType, payload = _a.payload, _b = _a.isTest, isTest = _b === void 0 ? false : _b, _c = _a.now, now = _c === void 0 ? new Date() : _c;
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_d) {
                return [2 /*return*/, models().webhookDelivery.create({
                        webhookId: webhook.id,
                        eventType: eventType,
                        payload: payload === undefined ? null : payload,
                        status: 'pending',
                        attempt: 0,
                        isTest: isTest,
                        nextAttemptAt: isTest ? null : leaseUntil(now)
                    })];
            });
        });
    }
    /**
     * Sends an event to every webhook of the scope of the context that is
     * subscribed to it (or to `all`). Each webhook gets its own delivery and
     * result; a failing webhook does not stop the others. Never throws because
     * of a receiver.
     */
    function deliver(_a) {
        var eventType = _a.eventType, context = _a.context, data = _a.data;
        return __awaiter(this, void 0, void 0, function () {
            var webhooks;
            var _this = this;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0: return [4 /*yield*/, findTargets({ eventType: eventType, context: context })];
                    case 1:
                        webhooks = _b.sent();
                        return [2 /*return*/, Promise.all(webhooks.map(function (webhook) { return __awaiter(_this, void 0, void 0, function () {
                                var delivery;
                                return __generator(this, function (_a) {
                                    switch (_a.label) {
                                        case 0: return [4 /*yield*/, createDelivery(webhook, {
                                                eventType: eventType,
                                                payload: data
                                            })];
                                        case 1:
                                            delivery = _a.sent();
                                            return [2 /*return*/, attempt(webhook, delivery, { retry: true })];
                                    }
                                });
                            }); }))];
                }
            });
        });
    }
    /**
     * Sends the deliveries whose retry is due. The library has no scheduler:
     * the host calls this from its jobs (every minute, for example).
     * A delivery is claimed before it is sent, so two workers never send it twice.
     */
    function retryDueDeliveries(_a) {
        var _b = _a === void 0 ? {} : _a, _c = _b.now, now = _c === void 0 ? new Date() : _c, _d = _b.limit, limit = _d === void 0 ? 100 : _d;
        return __awaiter(this, void 0, void 0, function () {
            var _e, Webhook, Delivery, due, results;
            var _f;
            var _this = this;
            return __generator(this, function (_g) {
                switch (_g.label) {
                    case 0:
                        _e = models(), Webhook = _e.webhook, Delivery = _e.webhookDelivery;
                        return [4 /*yield*/, Delivery.findAll({
                                where: {
                                    status: 'pending',
                                    isTest: false,
                                    nextAttemptAt: (_f = {}, _f[sequelize_1.Op.lte] = now, _f)
                                },
                                order: [
                                    ['nextAttemptAt', 'ASC'],
                                    ['id', 'ASC'],
                                ],
                                limit: limit
                            })];
                    case 1:
                        due = _g.sent();
                        return [4 /*yield*/, Promise.all(due.map(function (delivery) { return __awaiter(_this, void 0, void 0, function () {
                                var claimed, webhook;
                                return __generator(this, function (_a) {
                                    switch (_a.label) {
                                        case 0: return [4 /*yield*/, Delivery.update({ nextAttemptAt: leaseUntil(now) }, {
                                                where: {
                                                    id: delivery.id,
                                                    status: 'pending',
                                                    nextAttemptAt: delivery.nextAttemptAt
                                                }
                                            })];
                                        case 1:
                                            claimed = (_a.sent())[0];
                                            if (!claimed) {
                                                return [2 /*return*/, null];
                                            }
                                            return [4 /*yield*/, delivery.reload()];
                                        case 2:
                                            _a.sent();
                                            return [4 /*yield*/, Webhook.findByPk(delivery.webhookId)];
                                        case 3:
                                            webhook = _a.sent();
                                            if (!(!webhook || webhook.state === 'paused')) return [3 /*break*/, 5];
                                            return [4 /*yield*/, delivery.update({
                                                    status: 'failed',
                                                    nextAttemptAt: null,
                                                    error: webhook
                                                        ? 'The webhook is paused.'
                                                        : 'The webhook was deleted.'
                                                })];
                                        case 4:
                                            _a.sent();
                                            return [2 /*return*/, toResult(delivery)];
                                        case 5: return [2 /*return*/, attempt(webhook, delivery, { retry: true, now: now })];
                                    }
                                });
                            }); }))];
                    case 2:
                        results = _g.sent();
                        return [2 /*return*/, results.filter(function (result) { return !!result; })];
                }
            });
        });
    }
    /**
     * Sends a test event to one webhook, right now and without retry. The
     * delivery is marked `isTest` and does not change the state of the webhook.
     */
    function sendTest(webhook, _a) {
        var eventType = _a.eventType, data = _a.data;
        return __awaiter(this, void 0, void 0, function () {
            var delivery;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0: return [4 /*yield*/, createDelivery(webhook, {
                            eventType: eventType,
                            payload: data,
                            isTest: true
                        })];
                    case 1:
                        delivery = _b.sent();
                        return [4 /*yield*/, attempt(webhook, delivery, { retry: false })];
                    case 2:
                        _b.sent();
                        return [2 /*return*/, delivery];
                }
            });
        });
    }
    /**
     * Sends the same body again, as a new delivery of the same webhook. Refused
     * while the webhook is paused.
     */
    function resendDelivery(delivery) {
        return __awaiter(this, void 0, void 0, function () {
            var webhook, copy;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, models().webhook.findByPk(delivery.webhookId)];
                    case 1:
                        webhook = _a.sent();
                        if (!webhook) {
                            throw new Error('webhook not found.');
                        }
                        if (webhook.state === 'paused') {
                            throw new Error('The webhook is paused: resume it to send again.');
                        }
                        return [4 /*yield*/, createDelivery(webhook, {
                                eventType: delivery.eventType,
                                payload: delivery.payload,
                                isTest: delivery.isTest
                            })];
                    case 2:
                        copy = _a.sent();
                        return [4 /*yield*/, attempt(webhook, copy, { retry: !delivery.isTest })];
                    case 3:
                        _a.sent();
                        return [2 /*return*/, copy];
                }
            });
        });
    }
    return {
        options: config,
        hasWebhookForEventType: hasWebhookForEventType,
        deliver: deliver,
        retryDueDeliveries: retryDueDeliveries,
        sendTest: sendTest,
        resendDelivery: resendDelivery
    };
}
exports["default"] = createWebhookService;
