"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WebhookUrlError = exports.isBlockedAddress = exports.validateWebhookUrl = exports.signatureHeaderValue = exports.computeSignature = exports.retryDueDeliveries = exports.createWebhookService = exports.hasWebhookForEventType = exports.hasWebhookForEvenType = exports.getStandAloneServer = exports.getNewClient = exports.getCallWebhook = exports.getModels = exports.getApolloServer = void 0;
const getApolloServer_1 = __importDefault(require("./graphql/getApolloServer"));
exports.getApolloServer = getApolloServer_1.default;
const models_1 = __importDefault(require("./models"));
exports.getModels = models_1.default;
const callWebhook_1 = __importDefault(require("./callWebhook"));
exports.getCallWebhook = callWebhook_1.default;
const getNewClient_1 = __importDefault(require("./getNewClient"));
exports.getNewClient = getNewClient_1.default;
const getStandAloneServer_1 = __importDefault(require("./getStandAloneServer"));
exports.getStandAloneServer = getStandAloneServer_1.default;
const hasWebhookForEvenType_1 = __importDefault(require("./hasWebhookForEvenType"));
exports.hasWebhookForEvenType = hasWebhookForEvenType_1.default;
const hasWebhookForEventType_1 = __importDefault(require("./hasWebhookForEventType"));
exports.hasWebhookForEventType = hasWebhookForEventType_1.default;
const webhookService_1 = __importDefault(require("./webhookService"));
exports.createWebhookService = webhookService_1.default;
const signature_1 = require("./signature");
Object.defineProperty(exports, "computeSignature", { enumerable: true, get: function () { return signature_1.computeSignature; } });
Object.defineProperty(exports, "signatureHeaderValue", { enumerable: true, get: function () { return signature_1.signatureHeaderValue; } });
const url_1 = require("./url");
Object.defineProperty(exports, "isBlockedAddress", { enumerable: true, get: function () { return url_1.isBlockedAddress; } });
Object.defineProperty(exports, "validateWebhookUrl", { enumerable: true, get: function () { return url_1.validateWebhookUrl; } });
Object.defineProperty(exports, "WebhookUrlError", { enumerable: true, get: function () { return url_1.WebhookUrlError; } });
/**
 * Sends the deliveries whose retry is due, with the options of a webhook
 * service. Same as createWebhookService(options).retryDueDeliveries.
 */
function retryDueDeliveries({ now, limit, ...options }) {
    return (0, webhookService_1.default)(options).retryDueDeliveries({ now, limit });
}
exports.retryDueDeliveries = retryDueDeliveries;
