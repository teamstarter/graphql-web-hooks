"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const sequelize_1 = require("sequelize");
const url_1 = require("../url");
const guards_1 = require("./guards");
const hooks_1 = require("./hooks");
const isEmptyWhere = (where) => !where ||
    (Object.keys(where).length === 0 &&
        Object.getOwnPropertySymbols(where).length === 0);
function WebhookConfiguration(graphqlTypes, models, scope, hooks, { urlOptions = {}, maskHeaderValues = false, additionalMutations, } = {}) {
    const hook = (0, hooks_1.getModelHooks)(hooks, 'webhook');
    // Fields that cannot be read, so cannot be used to filter or sort either.
    const hiddenPaths = [
        'secret',
        'previousSecret',
        ...(maskHeaderValues ? ['headers.value'] : []),
    ];
    // Subscribers only receive the events of the webhooks of their scope.
    const subscriptionFilter = (eventName) => async (payload, args, context) => {
        const webhook = payload && payload[eventName];
        if (!webhook) {
            return false;
        }
        return !!(await scope.findWebhook(context, webhook.id, {
            paranoid: false,
        }));
    };
    return {
        model: models.webhook,
        actions: ['list', 'update', 'create', 'delete', 'count'],
        subscriptions: ['create', 'update', 'delete'],
        // The signing secrets are only returned by webhookSave and webhookSecretRotate.
        excludeFields: ['secret', 'previousSecret'],
        ...(additionalMutations ? { additionalMutations } : {}),
        list: {
            beforeList: async ({ findOptions, args, context, info }) => {
                (0, guards_1.refuseHiddenFields)('webhook', args, hiddenPaths);
                const options = await (0, hooks_1.runBefore)(hook.list.before, { findOptions, args, context, info }, findOptions);
                const scopeWhere = await scope.where(context);
                options.where = isEmptyWhere(options.where)
                    ? scopeWhere
                    : { [sequelize_1.Op.and]: [options.where, scopeWhere] };
                return options;
            },
            afterList: async ({ result, args, context, info }) => {
                await (0, hooks_1.runAfter)(hook.list.after, { result, args, context, info });
                return result;
            },
        },
        create: {
            beforeCreate: async ({ source, args, context, info }) => {
                const attributes = await (0, hooks_1.runBefore)(hook.create.before, { source, args, context, info }, args.webhook);
                // The scope and the state of a webhook never come from its input.
                args.webhook = {
                    ...(0, guards_1.withoutSystemFields)(attributes),
                    securityMetadata: await scope.metadata(context),
                };
                await (0, url_1.validateWebhookUrl)(args.webhook.url, urlOptions);
                return args.webhook;
            },
            afterCreate: async ({ createdEntity, source, args, context, info }) => {
                await (0, hooks_1.runAfter)(hook.create.after, {
                    createdEntity,
                    source,
                    args,
                    context,
                    info,
                });
                return createdEntity;
            },
            subscriptionFilter: subscriptionFilter('webhookCreated'),
        },
        update: {
            beforeUpdateFetch: async ({ source, args, context, info }) => {
                const attributes = await (0, hooks_1.runBefore)(hook.update.before, { source, args, context, info }, args.webhook);
                // The scope and the state of a webhook never change through its input.
                const data = (0, guards_1.withoutSystemFields)(attributes);
                args.webhook = data;
                await scope.getWebhook(context, data.id);
                if (data.url !== undefined && data.url !== null) {
                    await (0, url_1.validateWebhookUrl)(data.url, urlOptions);
                }
                return data;
            },
            afterUpdate: async ({ updatedEntity, previousPropertiesSnapshot, source, args, context, info, }) => {
                await (0, hooks_1.runAfter)(hook.update.after, {
                    updatedEntity,
                    previousPropertiesSnapshot,
                    source,
                    args,
                    context,
                    info,
                });
                return updatedEntity;
            },
            subscriptionFilter: subscriptionFilter('webhookUpdated'),
        },
        delete: {
            beforeDeleteFetch: async ({ where, source, args, context, info }) => {
                const hookWhere = await (0, hooks_1.runBefore)(hook.delete.before, { where, source, args, context, info }, where);
                return { [sequelize_1.Op.and]: [hookWhere, await scope.where(context)] };
            },
            afterDelete: async ({ deletedEntity, source, args, context, info }) => {
                await (0, hooks_1.runAfter)(hook.delete.after, {
                    deletedEntity,
                    source,
                    args,
                    context,
                    info,
                });
                await models.header.destroy({
                    where: { webhookId: deletedEntity.id },
                });
                await models.eventType.destroy({
                    where: { webhookId: deletedEntity.id },
                });
                return deletedEntity;
            },
            subscriptionFilter: subscriptionFilter('webhookDeleted'),
        },
    };
}
exports.default = WebhookConfiguration;
