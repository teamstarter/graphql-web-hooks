"use strict";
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
var guards_1 = require("./guards");
var hooks_1 = require("./hooks");
var scope_1 = require("./scope");
/**
 * Declaration of a model that belongs to a webhook through `webhookId`
 * (header, eventType). Every action only reaches the rows whose webhook is in
 * the scope of the request; a row out of the scope gives the error of an
 * unknown id.
 */
function webhookChildConfiguration(_a) {
    var _this = this;
    var modelName = _a.modelName, models = _a.models, scope = _a.scope, hooks = _a.hooks, actions = _a.actions, _b = _a.subscriptions, subscriptions = _b === void 0 ? [] : _b, _c = _a.hiddenFields, hiddenFields = _c === void 0 ? [] : _c;
    var model = models[modelName];
    var hook = (0, hooks_1.getModelHooks)(hooks, modelName);
    // Subscribers only receive the events of the webhooks of their scope.
    var subscriptionFilter = function (eventName) { return function (payload, args, context) { return __awaiter(_this, void 0, void 0, function () {
        var row;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    row = payload && payload[eventName];
                    if (!row) {
                        return [2 /*return*/, false];
                    }
                    return [4 /*yield*/, scope.findWebhook(context, row.webhookId, {
                            paranoid: false
                        })];
                case 1: return [2 /*return*/, !!(_a.sent())];
            }
        });
    }); }; };
    return {
        model: model,
        actions: actions,
        subscriptions: subscriptions,
        list: {
            // Also used by the count, and by the webhook.headers and
            // webhook.eventTypes associations.
            beforeList: function (_a) {
                var findOptions = _a.findOptions, args = _a.args, context = _a.context, info = _a.info;
                return __awaiter(_this, void 0, void 0, function () {
                    var options, _b;
                    return __generator(this, function (_c) {
                        switch (_c.label) {
                            case 0:
                                (0, guards_1.refuseHiddenFields)(modelName, args, hiddenFields);
                                return [4 /*yield*/, (0, hooks_1.runBefore)(hook.list.before, { findOptions: findOptions, args: args, context: context, info: info }, findOptions)];
                            case 1:
                                options = _c.sent();
                                _b = options;
                                return [4 /*yield*/, scope.restrictToScope(options.where, context)];
                            case 2:
                                _b.where = _c.sent();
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
        },
        create: {
            beforeCreate: function (_a) {
                var source = _a.source, args = _a.args, context = _a.context, info = _a.info;
                return __awaiter(_this, void 0, void 0, function () {
                    var attributes;
                    return __generator(this, function (_b) {
                        switch (_b.label) {
                            case 0: return [4 /*yield*/, (0, hooks_1.runBefore)(hook.create.before, { source: source, args: args, context: context, info: info }, args[modelName])];
                            case 1:
                                attributes = _b.sent();
                                args[modelName] = attributes;
                                return [4 /*yield*/, scope.getWebhook(context, attributes.webhookId)];
                            case 2:
                                _b.sent();
                                return [2 /*return*/, attributes];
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
            subscriptionFilter: subscriptionFilter("".concat(modelName, "Created"))
        },
        update: {
            beforeUpdateFetch: function (_a) {
                var source = _a.source, args = _a.args, context = _a.context, info = _a.info;
                return __awaiter(_this, void 0, void 0, function () {
                    var data, current, _b;
                    return __generator(this, function (_c) {
                        switch (_c.label) {
                            case 0: return [4 /*yield*/, (0, hooks_1.runBefore)(hook.update.before, { source: source, args: args, context: context, info: info }, args[modelName])];
                            case 1:
                                data = _c.sent();
                                args[modelName] = data;
                                return [4 /*yield*/, model.findOne({ where: { id: data.id } })];
                            case 2:
                                current = _c.sent();
                                _b = !current;
                                if (_b) return [3 /*break*/, 4];
                                return [4 /*yield*/, scope.findWebhook(context, current.webhookId)];
                            case 3:
                                _b = !(_c.sent());
                                _c.label = 4;
                            case 4:
                                if (_b) {
                                    throw (0, scope_1.notFound)(modelName);
                                }
                                if (!(data.webhookId !== undefined &&
                                    data.webhookId !== null &&
                                    String(data.webhookId) !== String(current.webhookId))) return [3 /*break*/, 6];
                                return [4 /*yield*/, scope.getWebhook(context, data.webhookId)];
                            case 5:
                                _c.sent();
                                _c.label = 6;
                            case 6: return [2 /*return*/, data];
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
            subscriptionFilter: subscriptionFilter("".concat(modelName, "Updated"))
        },
        "delete": {
            beforeDeleteFetch: function (_a) {
                var where = _a.where, source = _a.source, args = _a.args, context = _a.context, info = _a.info;
                return __awaiter(_this, void 0, void 0, function () {
                    var hookWhere;
                    return __generator(this, function (_b) {
                        switch (_b.label) {
                            case 0: return [4 /*yield*/, (0, hooks_1.runBefore)(hook["delete"].before, { where: where, source: source, args: args, context: context, info: info }, where)];
                            case 1:
                                hookWhere = _b.sent();
                                return [2 /*return*/, scope.restrictToScope(hookWhere, context)];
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
                                return [2 /*return*/, deletedEntity];
                        }
                    });
                });
            },
            subscriptionFilter: subscriptionFilter("".concat(modelName, "Deleted"))
        }
    };
}
exports["default"] = webhookChildConfiguration;
