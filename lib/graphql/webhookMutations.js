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
exports.__esModule = true;
exports.deliveryMutations = exports.webhookMutations = exports.MAX_BULK_RESEND = void 0;
var graphql_1 = require("graphql");
var graphql_sequelize_1 = require("graphql-sequelize");
var secret_1 = require("../secret");
var url_1 = require("../url");
var guards_1 = require("./guards");
var hooks_1 = require("./hooks");
var scope_1 = require("./scope");
// The JSON scalar of graphql-sequelize (SequelizeJSON), already in the schema:
// a second JSON scalar could clash with one of the host's custom mutations.
var JSONScalar = graphql_sequelize_1.JSONType["default"] || graphql_sequelize_1.JSONType;
/** At most this many deliveries are sent again by one webhookDeliveriesResend. */
exports.MAX_BULK_RESEND = 100;
var defined = function (attributes, keys) {
    return keys.reduce(function (acc, key) {
        if (attributes[key] !== undefined) {
            acc[key] = attributes[key];
        }
        return acc;
    }, {});
};
/** Mutations of the webhook model, for the settings page of the host. */
function webhookMutations(_a) {
    var _this = this;
    var types = _a.types, models = _a.models, scope = _a.scope, hooks = _a.hooks, service = _a.service, urlOptions = _a.urlOptions;
    var webhookType = types.outputTypes.webhook;
    var deliveryType = types.outputTypes.webhookDelivery;
    var hook = (0, hooks_1.getModelHooks)(hooks, 'webhook');
    var headerInput = new graphql_1.GraphQLInputObjectType({
        name: 'webhookSaveHeaderInput',
        fields: {
            id: {
                type: graphql_1.GraphQLInt,
                description: 'Id of an existing header. Without it, a header is created.'
            },
            key: { type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLString) },
            value: {
                type: graphql_1.GraphQLString,
                description: 'Required for a new header. For an existing one, leave it empty to keep the current value.'
            }
        }
    });
    var saveInput = new graphql_1.GraphQLInputObjectType({
        name: 'webhookSaveInput',
        fields: {
            id: {
                type: graphql_1.GraphQLInt,
                description: 'Id of the webhook to change. Without it, a webhook is created.'
            },
            name: { type: graphql_1.GraphQLString },
            url: {
                type: graphql_1.GraphQLString,
                description: 'Required for a new webhook.'
            },
            headers: {
                type: new graphql_1.GraphQLList(new graphql_1.GraphQLNonNull(headerInput)),
                description: 'Every header of the webhook: the others are deleted. Leave it empty to keep the headers as they are.'
            },
            eventTypes: {
                type: new graphql_1.GraphQLList(new graphql_1.GraphQLNonNull(graphql_1.GraphQLString)),
                description: 'Every event type the webhook receives: the others are removed. Leave it empty to keep them as they are.'
            }
        }
    });
    var saveResult = new graphql_1.GraphQLObjectType({
        name: 'webhookSaveResult',
        fields: {
            webhook: { type: new graphql_1.GraphQLNonNull(webhookType) },
            secret: {
                type: graphql_1.GraphQLString,
                description: 'The signing secret, only when the webhook was just created. It cannot be read again: rotate it to get a new one.'
            }
        }
    });
    var secretResult = new graphql_1.GraphQLObjectType({
        name: 'webhookSecret',
        fields: {
            webhook: { type: new graphql_1.GraphQLNonNull(webhookType) },
            secret: {
                type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLString),
                description: 'The new signing secret. The previous one still signs the deliveries until webhook.previousSecretExpiresAt.'
            }
        }
    });
    function saveHeaders(webhook, headers, transaction) {
        return __awaiter(this, void 0, void 0, function () {
            var Header, existing, byId, kept, _i, headers_1, header, current, _a, existing_1, header;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        Header = models.header;
                        return [4 /*yield*/, Header.findAll({
                                where: { webhookId: webhook.id },
                                transaction: transaction
                            })];
                    case 1:
                        existing = _b.sent();
                        byId = new Map(existing.map(function (header) { return [header.id, header]; }));
                        kept = new Set();
                        _i = 0, headers_1 = headers;
                        _b.label = 2;
                    case 2:
                        if (!(_i < headers_1.length)) return [3 /*break*/, 7];
                        header = headers_1[_i];
                        if (!(header.id !== undefined && header.id !== null)) return [3 /*break*/, 4];
                        current = byId.get(header.id);
                        if (!current) {
                            throw (0, scope_1.notFound)('header');
                        }
                        kept.add(current.id);
                        return [4 /*yield*/, current.update(__assign({ key: header.key }, (header.value !== undefined && header.value !== null
                                ? { value: header.value }
                                : {})), { transaction: transaction })];
                    case 3:
                        _b.sent();
                        return [3 /*break*/, 6];
                    case 4:
                        if (header.value === undefined || header.value === null) {
                            throw new Error("The new header ".concat(header.key, " needs a value."));
                        }
                        return [4 /*yield*/, Header.create({ key: header.key, value: header.value, webhookId: webhook.id }, { transaction: transaction })];
                    case 5:
                        _b.sent();
                        _b.label = 6;
                    case 6:
                        _i++;
                        return [3 /*break*/, 2];
                    case 7:
                        _a = 0, existing_1 = existing;
                        _b.label = 8;
                    case 8:
                        if (!(_a < existing_1.length)) return [3 /*break*/, 11];
                        header = existing_1[_a];
                        if (!!kept.has(header.id)) return [3 /*break*/, 10];
                        return [4 /*yield*/, header.destroy({ transaction: transaction })];
                    case 9:
                        _b.sent();
                        _b.label = 10;
                    case 10:
                        _a++;
                        return [3 /*break*/, 8];
                    case 11: return [2 /*return*/];
                }
            });
        });
    }
    function saveEventTypes(webhook, eventTypes, transaction) {
        return __awaiter(this, void 0, void 0, function () {
            var EventType, wanted, existing, _i, existing_2, eventType, present, _a, wanted_1, type;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        EventType = models.eventType;
                        wanted = Array.from(new Set(eventTypes));
                        return [4 /*yield*/, EventType.findAll({
                                where: { webhookId: webhook.id },
                                transaction: transaction
                            })];
                    case 1:
                        existing = _b.sent();
                        _i = 0, existing_2 = existing;
                        _b.label = 2;
                    case 2:
                        if (!(_i < existing_2.length)) return [3 /*break*/, 5];
                        eventType = existing_2[_i];
                        if (!!wanted.includes(eventType.type)) return [3 /*break*/, 4];
                        return [4 /*yield*/, eventType.destroy({ transaction: transaction })];
                    case 3:
                        _b.sent();
                        _b.label = 4;
                    case 4:
                        _i++;
                        return [3 /*break*/, 2];
                    case 5:
                        present = existing.map(function (eventType) { return eventType.type; });
                        _a = 0, wanted_1 = wanted;
                        _b.label = 6;
                    case 6:
                        if (!(_a < wanted_1.length)) return [3 /*break*/, 9];
                        type = wanted_1[_a];
                        if (!!present.includes(type)) return [3 /*break*/, 8];
                        return [4 /*yield*/, EventType.create({ type: type, webhookId: webhook.id }, { transaction: transaction })];
                    case 7:
                        _b.sent();
                        _b.label = 8;
                    case 8:
                        _a++;
                        return [3 /*break*/, 6];
                    case 9: return [2 /*return*/];
                }
            });
        });
    }
    return {
        webhookSave: {
            type: saveResult,
            description: 'Creates or changes a webhook with its headers and event types, in one transaction.',
            args: { webhook: { type: new graphql_1.GraphQLNonNull(saveInput) } },
            resolve: function (source, args, context, info) { return __awaiter(_this, void 0, void 0, function () {
                var input, isCreation, attributes, secret, previousPropertiesSnapshot, webhook;
                var _this = this;
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0:
                            input = args.webhook;
                            isCreation = input.id === undefined || input.id === null;
                            attributes = defined(input, ['id', 'name', 'url']);
                            return [4 /*yield*/, (0, hooks_1.runBefore)(isCreation ? hook.create.before : hook.update.before, { source: source, args: __assign(__assign({}, args), { webhook: attributes }), context: context, info: info }, attributes)];
                        case 1:
                            attributes = _a.sent();
                            attributes = (0, guards_1.withoutSystemFields)(attributes);
                            if (isCreation && !attributes.url) {
                                throw new Error('The URL of the webhook is required.');
                            }
                            if (!(attributes.url !== undefined && attributes.url !== null)) return [3 /*break*/, 3];
                            return [4 /*yield*/, (0, url_1.validateWebhookUrl)(attributes.url, urlOptions)];
                        case 2:
                            _a.sent();
                            _a.label = 3;
                        case 3:
                            secret = null;
                            previousPropertiesSnapshot = null;
                            return [4 /*yield*/, models.sequelize.transaction(function (transaction) { return __awaiter(_this, void 0, void 0, function () {
                                    var saved;
                                    return __generator(this, function (_a) {
                                        switch (_a.label) {
                                            case 0:
                                                if (!isCreation) return [3 /*break*/, 2];
                                                return [4 /*yield*/, models.webhook.create(__assign(__assign({}, defined(attributes, ['name', 'url'])), { securityMetadata: scope.metadata(context) }), { transaction: transaction })];
                                            case 1:
                                                saved = _a.sent();
                                                secret = saved.getDataValue('secret');
                                                return [3 /*break*/, 5];
                                            case 2: return [4 /*yield*/, scope.getWebhook(context, input.id, { transaction: transaction })];
                                            case 3:
                                                saved = _a.sent();
                                                previousPropertiesSnapshot = __assign({}, saved.get({ plain: true }));
                                                return [4 /*yield*/, saved.update(defined(attributes, ['name', 'url']), {
                                                        transaction: transaction
                                                    })];
                                            case 4:
                                                _a.sent();
                                                _a.label = 5;
                                            case 5:
                                                if (!input.headers) return [3 /*break*/, 7];
                                                return [4 /*yield*/, saveHeaders(saved, input.headers, transaction)];
                                            case 6:
                                                _a.sent();
                                                _a.label = 7;
                                            case 7:
                                                if (!input.eventTypes) return [3 /*break*/, 9];
                                                return [4 /*yield*/, saveEventTypes(saved, input.eventTypes, transaction)];
                                            case 8:
                                                _a.sent();
                                                _a.label = 9;
                                            case 9: return [2 /*return*/, saved];
                                        }
                                    });
                                }); })];
                        case 4:
                            webhook = _a.sent();
                            if (!isCreation) return [3 /*break*/, 6];
                            return [4 /*yield*/, (0, hooks_1.runAfter)(hook.create.after, {
                                    createdEntity: webhook,
                                    source: source,
                                    args: args,
                                    context: context,
                                    info: info
                                })];
                        case 5:
                            _a.sent();
                            return [3 /*break*/, 8];
                        case 6: return [4 /*yield*/, (0, hooks_1.runAfter)(hook.update.after, {
                                updatedEntity: webhook,
                                previousPropertiesSnapshot: previousPropertiesSnapshot,
                                source: source,
                                args: args,
                                context: context,
                                info: info
                            })];
                        case 7:
                            _a.sent();
                            _a.label = 8;
                        case 8: return [2 /*return*/, { webhook: webhook, secret: secret }];
                    }
                });
            }); }
        },
        webhookSendTest: {
            type: deliveryType,
            description: 'Sends an event to this webhook only, right now and without retry. The delivery is marked isTest and does not change the state of the webhook.',
            args: {
                webhookId: { type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLInt) },
                eventType: { type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLString) },
                data: { type: JSONScalar }
            },
            resolve: function (source, args, context) { return __awaiter(_this, void 0, void 0, function () {
                var webhook;
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0: return [4 /*yield*/, scope.getWebhook(context, args.webhookId)];
                        case 1:
                            webhook = _a.sent();
                            return [2 /*return*/, service.sendTest(webhook, {
                                    eventType: args.eventType,
                                    data: args.data === undefined ? null : args.data
                                })];
                    }
                });
            }); }
        },
        webhookSecretRotate: {
            type: secretResult,
            description: 'Gives the webhook a new signing secret. The previous one keeps signing the deliveries for 24 hours.',
            args: { id: { type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLInt) } },
            resolve: function (source, args, context) { return __awaiter(_this, void 0, void 0, function () {
                var webhook, secret;
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0: return [4 /*yield*/, scope.getWebhook(context, args.id)];
                        case 1:
                            webhook = _a.sent();
                            return [4 /*yield*/, (0, secret_1.rotateSecret)(webhook)];
                        case 2:
                            secret = _a.sent();
                            return [2 /*return*/, { webhook: webhook, secret: secret }];
                    }
                });
            }); }
        },
        webhookPause: {
            type: webhookType,
            description: 'Pauses the webhook: it receives nothing until it is resumed.',
            args: { id: { type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLInt) } },
            resolve: function (source, args, context) { return __awaiter(_this, void 0, void 0, function () {
                var webhook;
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0: return [4 /*yield*/, scope.getWebhook(context, args.id)];
                        case 1:
                            webhook = _a.sent();
                            if (!(webhook.state !== 'paused')) return [3 /*break*/, 3];
                            return [4 /*yield*/, webhook.update({ state: 'paused', pausedAt: new Date() })];
                        case 2:
                            _a.sent();
                            _a.label = 3;
                        case 3: return [2 /*return*/, webhook];
                    }
                });
            }); }
        },
        webhookResume: {
            type: webhookType,
            description: 'Resumes a paused webhook: it is active again, with its failure count back to 0.',
            args: { id: { type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLInt) } },
            resolve: function (source, args, context) { return __awaiter(_this, void 0, void 0, function () {
                var webhook;
                return __generator(this, function (_a) {
                    switch (_a.label) {
                        case 0: return [4 /*yield*/, scope.getWebhook(context, args.id)];
                        case 1:
                            webhook = _a.sent();
                            return [4 /*yield*/, webhook.update({
                                    state: 'active',
                                    pausedAt: null,
                                    consecutiveFailures: 0
                                })];
                        case 2:
                            _a.sent();
                            return [2 /*return*/, webhook];
                    }
                });
            }); }
        }
    };
}
exports.webhookMutations = webhookMutations;
/** Mutations of the webhookDelivery model. */
function deliveryMutations(_a) {
    var _this = this;
    var types = _a.types, models = _a.models, scope = _a.scope, service = _a.service;
    var deliveryType = types.outputTypes.webhookDelivery;
    var Delivery = models.webhookDelivery;
    return {
        webhookDeliveryResend: {
            type: deliveryType,
            description: 'Sends the same body again to the same webhook, as a new delivery. Refused while the webhook is paused.',
            args: { id: { type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLInt) } },
            resolve: function (source, args, context) { return __awaiter(_this, void 0, void 0, function () {
                var delivery, _a, _b;
                var _c;
                return __generator(this, function (_d) {
                    switch (_d.label) {
                        case 0:
                            _b = (_a = Delivery).findOne;
                            _c = {};
                            return [4 /*yield*/, scope.restrictToScope({ id: args.id }, context)];
                        case 1: return [4 /*yield*/, _b.apply(_a, [(_c.where = _d.sent(),
                                    _c)])];
                        case 2:
                            delivery = _d.sent();
                            if (!delivery) {
                                throw (0, scope_1.notFound)('webhookDelivery');
                            }
                            return [2 /*return*/, service.resendDelivery(delivery)];
                    }
                });
            }); }
        },
        webhookDeliveriesResend: {
            type: new graphql_1.GraphQLList(deliveryType),
            description: "Sends again the deliveries that match the where (at most ".concat(exports.MAX_BULK_RESEND, ", oldest first), each as a new delivery. The deliveries of paused webhooks are skipped."),
            args: {
                where: { type: new graphql_1.GraphQLNonNull(JSONScalar) },
                limit: { type: graphql_1.GraphQLInt }
            },
            resolve: function (source, args, context) { return __awaiter(_this, void 0, void 0, function () {
                var where, limit, deliveries, _a, _b, pausedIds, _c;
                var _d;
                return __generator(this, function (_e) {
                    switch (_e.label) {
                        case 0:
                            where = graphql_sequelize_1.argsToFindOptions["default"]({ where: args.where }, Object.keys(Delivery.getAttributes())).where;
                            limit = Math.min(args.limit && args.limit > 0 ? args.limit : exports.MAX_BULK_RESEND, exports.MAX_BULK_RESEND);
                            _b = (_a = Delivery).findAll;
                            _d = {};
                            return [4 /*yield*/, scope.restrictToScope(where, context)];
                        case 1: return [4 /*yield*/, _b.apply(_a, [(_d.where = _e.sent(),
                                    _d.order = [
                                        ['createdAt', 'ASC'],
                                        ['id', 'ASC'],
                                    ],
                                    _d.limit = limit,
                                    _d)])];
                        case 2:
                            deliveries = _e.sent();
                            _c = Set.bind;
                            return [4 /*yield*/, models.webhook.findAll({
                                    where: {
                                        id: deliveries.map(function (delivery) { return delivery.webhookId; }),
                                        state: 'paused'
                                    },
                                    attributes: ['id']
                                })];
                        case 3:
                            pausedIds = new (_c.apply(Set, [void 0, (_e.sent()).map(function (webhook) { return webhook.id; })]))();
                            return [2 /*return*/, Promise.all(deliveries
                                    .filter(function (delivery) { return !pausedIds.has(delivery.webhookId); })
                                    .map(function (delivery) { return service.resendDelivery(delivery); }))];
                    }
                });
            }); }
        }
    };
}
exports.deliveryMutations = deliveryMutations;
