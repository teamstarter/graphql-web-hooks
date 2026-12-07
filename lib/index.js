"use strict";
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
exports.__esModule = true;
exports.WebhookUrlError = exports.isBlockedAddress = exports.validateWebhookUrl = exports.signatureHeaderValue = exports.computeSignature = exports.retryDueDeliveries = exports.createWebhookService = exports.hasWebhookForEventType = exports.hasWebhookForEvenType = exports.getStandAloneServer = exports.getNewClient = exports.getCallWebhook = exports.getModels = exports.getApolloServer = void 0;
var getApolloServer_1 = __importDefault(require("./graphql/getApolloServer"));
exports.getApolloServer = getApolloServer_1["default"];
var models_1 = __importDefault(require("./models"));
exports.getModels = models_1["default"];
var callWebhook_1 = __importDefault(require("./callWebhook"));
exports.getCallWebhook = callWebhook_1["default"];
var getNewClient_1 = __importDefault(require("./getNewClient"));
exports.getNewClient = getNewClient_1["default"];
var getStandAloneServer_1 = __importDefault(require("./getStandAloneServer"));
exports.getStandAloneServer = getStandAloneServer_1["default"];
var hasWebhookForEvenType_1 = __importDefault(require("./hasWebhookForEvenType"));
exports.hasWebhookForEvenType = hasWebhookForEvenType_1["default"];
var hasWebhookForEventType_1 = __importDefault(require("./hasWebhookForEventType"));
exports.hasWebhookForEventType = hasWebhookForEventType_1["default"];
var webhookService_1 = __importDefault(require("./webhookService"));
exports.createWebhookService = webhookService_1["default"];
var signature_1 = require("./signature");
exports.computeSignature = signature_1.computeSignature;
exports.signatureHeaderValue = signature_1.signatureHeaderValue;
var url_1 = require("./url");
exports.isBlockedAddress = url_1.isBlockedAddress;
exports.validateWebhookUrl = url_1.validateWebhookUrl;
exports.WebhookUrlError = url_1.WebhookUrlError;
/**
 * Sends the deliveries whose retry is due, with the options of a webhook
 * service. Same as createWebhookService(options).retryDueDeliveries.
 */
function retryDueDeliveries(_a) {
    var now = _a.now, limit = _a.limit, options = __rest(_a, ["now", "limit"]);
    return (0, webhookService_1["default"])(options).retryDueDeliveries({ now: now, limit: limit });
}
exports.retryDueDeliveries = retryDueDeliveries;
