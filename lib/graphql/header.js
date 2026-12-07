"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const webhookChild_1 = __importDefault(require("./webhookChild"));
function HeaderConfiguration(graphqlTypes, models, scope, hooks, { maskHeaderValues = false } = {}) {
    return (0, webhookChild_1.default)({
        modelName: 'header',
        models,
        scope,
        hooks,
        actions: ['create', 'update', 'delete', 'count'],
        subscriptions: ['update', 'delete'],
        // A masked value cannot be read, so cannot be used to filter or sort.
        hiddenFields: maskHeaderValues ? ['value'] : [],
    });
}
exports.default = HeaderConfiguration;
