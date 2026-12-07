"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
exports.__esModule = true;
var webhookChild_1 = __importDefault(require("./webhookChild"));
function HeaderConfiguration(graphqlTypes, models, scope, hooks, _a) {
    var _b = _a === void 0 ? {} : _a, _c = _b.maskHeaderValues, maskHeaderValues = _c === void 0 ? false : _c;
    return (0, webhookChild_1["default"])({
        modelName: 'header',
        models: models,
        scope: scope,
        hooks: hooks,
        actions: ['create', 'update', 'delete', 'count'],
        subscriptions: ['update', 'delete'],
        // A masked value cannot be read, so cannot be used to filter or sort.
        hiddenFields: maskHeaderValues ? ['value'] : []
    });
}
exports["default"] = HeaderConfiguration;
