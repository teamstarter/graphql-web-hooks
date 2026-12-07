"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * The deliveries are read only: list and count, filtered by the scope of the
 * request like the webhooks. Filter them with `where` (webhookId, status,
 * eventType, isTest, createdAt...) and sort them with `order`.
 */
function WebhookDeliveryConfiguration(graphqlTypes, models, scope, additionalMutations) {
    return {
        model: models.webhookDelivery,
        actions: ['list', 'count'],
        ...(additionalMutations ? { additionalMutations } : {}),
        list: {
            // Also used by the count and by the webhook.deliveries association.
            beforeList: async ({ findOptions, context }) => {
                findOptions.where = await scope.restrictToScope(findOptions.where, context);
                return findOptions;
            },
        },
    };
}
exports.default = WebhookDeliveryConfiguration;
