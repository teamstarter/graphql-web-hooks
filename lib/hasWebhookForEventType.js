"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const models_1 = __importDefault(require("./models"));
/**
 * Whether the scope of the context has a webhook subscribed to the event (or
 * to `all`). Prefer createWebhookService().hasWebhookForEventType, which uses
 * the same rule as deliver.
 */
function getHasWebhookForEventType(getMetadataFromContext) {
    return async function hasWebhookForEventType({ eventType, context }) {
        const models = (0, models_1.default)({ dbConfig: {} });
        const metadata = await getMetadataFromContext(context);
        const webhooks = await models.webhook.findAll({
            where: {
                // No metadata reaches no webhook.
                securityMetadata: metadata === undefined ? null : metadata,
            },
            include: [
                {
                    model: models.eventType,
                    as: 'eventTypes',
                    required: true,
                    where: { type: [eventType, 'all'] },
                },
            ],
        });
        return webhooks.length > 0;
    };
}
exports.default = getHasWebhookForEventType;
