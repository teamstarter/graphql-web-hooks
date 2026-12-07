"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
exports.__esModule = true;
var webhookChild_1 = __importDefault(require("./webhookChild"));
function HeaderConfiguration(graphqlTypes, models, scope, hooks) {
    return (0, webhookChild_1["default"])({
        modelName: 'header',
        models: models,
        scope: scope,
        hooks: hooks,
        actions: ['create', 'update', 'delete', 'count'],
        subscriptions: ['update', 'delete']
    });
}
exports["default"] = HeaderConfiguration;
