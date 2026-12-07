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
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
exports.__esModule = true;
var sequelize_1 = require("sequelize");
var url_1 = require("../url");
var guards_1 = require("./guards");
var hooks_1 = require("./hooks");
var isEmptyWhere = function (where) {
    return !where ||
        (Object.keys(where).length === 0 &&
            Object.getOwnPropertySymbols(where).length === 0);
};
function WebhookConfiguration(graphqlTypes, models, scope, hooks, _a) {
    var _this = this;
    var _b = _a === void 0 ? {} : _a, _c = _b.urlOptions, urlOptions = _c === void 0 ? {} : _c, _d = _b.maskHeaderValues, maskHeaderValues = _d === void 0 ? false : _d, additionalMutations = _b.additionalMutations;
    var hook = (0, hooks_1.getModelHooks)(hooks, 'webhook');
    // Fields that cannot be read, so cannot be used to filter or sort either.
    var hiddenPaths = __spreadArray([
        'secret',
        'previousSecret'
    ], (maskHeaderValues ? ['headers.value'] : []), true);
    // Subscribers only receive the events of the webhooks of their scope.
    var subscriptionFilter = function (eventName) { return function (payload, args, context) { return __awaiter(_this, void 0, void 0, function () {
        var webhook;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    webhook = payload && payload[eventName];
                    if (!webhook) {
                        return [2 /*return*/, false];
                    }
                    return [4 /*yield*/, scope.findWebhook(context, webhook.id, {
                            paranoid: false
                        })];
                case 1: return [2 /*return*/, !!(_a.sent())];
            }
        });
    }); }; };
    return __assign(__assign({ model: models.webhook, actions: ['list', 'update', 'create', 'delete', 'count'], subscriptions: ['create', 'update', 'delete'], 
        // The signing secrets are only returned by webhookSave and webhookSecretRotate.
        excludeFields: ['secret', 'previousSecret'] }, (additionalMutations ? { additionalMutations: additionalMutations } : {})), { list: {
            beforeList: function (_a) {
                var findOptions = _a.findOptions, args = _a.args, context = _a.context, info = _a.info;
                return __awaiter(_this, void 0, void 0, function () {
                    var options;
                    var _b;
                    return __generator(this, function (_c) {
                        switch (_c.label) {
                            case 0:
                                (0, guards_1.refuseHiddenFields)('webhook', args, hiddenPaths);
                                return [4 /*yield*/, (0, hooks_1.runBefore)(hook.list.before, { findOptions: findOptions, args: args, context: context, info: info }, findOptions)];
                            case 1:
                                options = _c.sent();
                                options.where = isEmptyWhere(options.where)
                                    ? scope.where(context)
                                    : (_b = {}, _b[sequelize_1.Op.and] = [options.where, scope.where(context)], _b);
                                return [2 /*return*/, options];
                        }
                    });
                });
            },
            afterList: function (_a) {
                var result = _a.result, args = _a.args, context = _a.context, info = _a.info;
                return __awaiter(_this, void 0, void 0, function () {
                    return __generator(this, function (_b) {
                        switch (_b.label) {
                            case 0: return [4 /*yield*/, (0, hooks_1.runAfter)(hook.list.after, { result: result, args: args, context: context, info: info })];
                            case 1:
                                _b.sent();
                                return [2 /*return*/, result];
                        }
                    });
                });
            }
        }, create: {
            beforeCreate: function (_a) {
                var source = _a.source, args = _a.args, context = _a.context, info = _a.info;
                return __awaiter(_this, void 0, void 0, function () {
                    var attributes;
                    return __generator(this, function (_b) {
                        switch (_b.label) {
                            case 0: return [4 /*yield*/, (0, hooks_1.runBefore)(hook.create.before, { source: source, args: args, context: context, info: info }, args.webhook)
                                // The scope and the state of a webhook never come from its input.
                            ];
                            case 1:
                                attributes = _b.sent();
                                // The scope and the state of a webhook never come from its input.
                                args.webhook = __assign(__assign({}, (0, guards_1.withoutSystemFields)(attributes)), { securityMetadata: scope.metadata(context) });
                                return [4 /*yield*/, (0, url_1.validateWebhookUrl)(args.webhook.url, urlOptions)];
                            case 2:
                                _b.sent();
                                return [2 /*return*/, args.webhook];
                        }
                    });
                });
            },
            afterCreate: function (_a) {
                var createdEntity = _a.createdEntity, source = _a.source, args = _a.args, context = _a.context, info = _a.info;
                return __awaiter(_this, void 0, void 0, function () {
                    return __generator(this, function (_b) {
                        switch (_b.label) {
                            case 0: return [4 /*yield*/, (0, hooks_1.runAfter)(hook.create.after, {
                                    createdEntity: createdEntity,
                                    source: source,
                                    args: args,
                                    context: context,
                                    info: info
                                })];
                            case 1:
                                _b.sent();
                                return [2 /*return*/, createdEntity];
                        }
                    });
                });
            },
            subscriptionFilter: subscriptionFilter('webhookCreated')
        }, update: {
            beforeUpdateFetch: function (_a) {
                var source = _a.source, args = _a.args, context = _a.context, info = _a.info;
                return __awaiter(_this, void 0, void 0, function () {
                    var attributes, data;
                    return __generator(this, function (_b) {
                        switch (_b.label) {
                            case 0: return [4 /*yield*/, (0, hooks_1.runBefore)(hook.update.before, { source: source, args: args, context: context, info: info }, args.webhook)
                                // The scope and the state of a webhook never change through its input.
                            ];
                            case 1:
                                attributes = _b.sent();
                                data = (0, guards_1.withoutSystemFields)(attributes);
                                args.webhook = data;
                                return [4 /*yield*/, scope.getWebhook(context, data.id)];
                            case 2:
                                _b.sent();
                                if (!(data.url !== undefined && data.url !== null)) return [3 /*break*/, 4];
                                return [4 /*yield*/, (0, url_1.validateWebhookUrl)(data.url, urlOptions)];
                            case 3:
                                _b.sent();
                                _b.label = 4;
                            case 4: return [2 /*return*/, data];
                        }
                    });
                });
            },
            afterUpdate: function (_a) {
                var updatedEntity = _a.updatedEntity, previousPropertiesSnapshot = _a.previousPropertiesSnapshot, source = _a.source, args = _a.args, context = _a.context, info = _a.info;
                return __awaiter(_this, void 0, void 0, function () {
                    return __generator(this, function (_b) {
                        switch (_b.label) {
                            case 0: return [4 /*yield*/, (0, hooks_1.runAfter)(hook.update.after, {
                                    updatedEntity: updatedEntity,
                                    previousPropertiesSnapshot: previousPropertiesSnapshot,
                                    source: source,
                                    args: args,
                                    context: context,
                                    info: info
                                })];
                            case 1:
                                _b.sent();
                                return [2 /*return*/, updatedEntity];
                        }
                    });
                });
            },
            subscriptionFilter: subscriptionFilter('webhookUpdated')
        }, "delete": {
            beforeDeleteFetch: function (_a) {
                var where = _a.where, source = _a.source, args = _a.args, context = _a.context, info = _a.info;
                return __awaiter(_this, void 0, void 0, function () {
                    var hookWhere;
                    var _b;
                    return __generator(this, function (_c) {
                        switch (_c.label) {
                            case 0: return [4 /*yield*/, (0, hooks_1.runBefore)(hook["delete"].before, { where: where, source: source, args: args, context: context, info: info }, where)];
                            case 1:
                                hookWhere = _c.sent();
                                return [2 /*return*/, (_b = {}, _b[sequelize_1.Op.and] = [hookWhere, scope.where(context)], _b)];
                        }
                    });
                });
            },
            afterDelete: function (_a) {
                var deletedEntity = _a.deletedEntity, source = _a.source, args = _a.args, context = _a.context, info = _a.info;
                return __awaiter(_this, void 0, void 0, function () {
                    return __generator(this, function (_b) {
                        switch (_b.label) {
                            case 0: return [4 /*yield*/, (0, hooks_1.runAfter)(hook["delete"].after, {
                                    deletedEntity: deletedEntity,
                                    source: source,
                                    args: args,
                                    context: context,
                                    info: info
                                })];
                            case 1:
                                _b.sent();
                                return [4 /*yield*/, models.header.destroy({
                                        where: { webhookId: deletedEntity.id }
                                    })];
                            case 2:
                                _b.sent();
                                return [4 /*yield*/, models.eventType.destroy({
                                        where: { webhookId: deletedEntity.id }
                                    })];
                            case 3:
                                _b.sent();
                                return [2 /*return*/, deletedEntity];
                        }
                    });
                });
            },
            subscriptionFilter: subscriptionFilter('webhookDeleted')
        } });
}
exports["default"] = WebhookConfiguration;
