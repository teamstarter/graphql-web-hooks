"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const models_1 = __importDefault(require("./models"));
const tools_1 = require("./tools");
/**
 * Sends an event to the webhooks of the scope of the context.
 * Prefer createWebhookService().deliver, which signs, records and retries
 * each delivery.
 */
function getCallWebhook(getMetadataFromContext) {
    return async function callWebhook({ eventType, context, data }) {
        const models = (0, models_1.default)({ dbConfig: {} });
        const metadata = await getMetadataFromContext(context);
        const webhooks = await models.webhook.findAll({
            where: {
                // No metadata reaches no webhook.
                securityMetadata: metadata === undefined ? null : metadata,
            },
            include: [
                { model: models.header, as: 'headers' },
                {
                    model: models.eventType,
                    as: 'eventTypes',
                    required: true,
                    where: { type: [eventType, 'all'] },
                },
            ],
        });
        // A webhook in error does not stop the next ones: the first error is
        // thrown once every webhook was called.
        let firstError = null;
        for (const webhook of webhooks) {
            const headers = webhook.headers || [];
            const url = webhook.url;
            try {
                await (0, tools_1.postRequest)({
                    url,
                    data,
                    headers: headers.reduce((acc, header) => {
                        acc[header.key] = header.value;
                        return acc;
                    }, {}),
                });
            }
            catch (e) {
                if (!firstError) {
                    firstError = new Error('Error during the request: ' + e);
                }
            }
        }
        if (firstError) {
            throw firstError;
        }
    };
}
exports.default = getCallWebhook;
