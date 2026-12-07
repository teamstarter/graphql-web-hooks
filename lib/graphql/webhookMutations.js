"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deliveryMutations = exports.webhookMutations = exports.MAX_BULK_RESEND = void 0;
const graphql_1 = require("graphql");
const graphql_sequelize_1 = require("graphql-sequelize");
const sequelize_1 = require("sequelize");
const secret_1 = require("../secret");
const url_1 = require("../url");
const guards_1 = require("./guards");
const hooks_1 = require("./hooks");
const scope_1 = require("./scope");
// The JSON scalar of graphql-sequelize (SequelizeJSON), already in the schema:
// a second JSON scalar could clash with one of the host's custom mutations.
const JSONScalar = graphql_sequelize_1.JSONType.default || graphql_sequelize_1.JSONType;
/** At most this many deliveries are sent again by one webhookDeliveriesResend. */
exports.MAX_BULK_RESEND = 100;
const defined = (attributes, keys) => keys.reduce((acc, key) => {
    if (attributes[key] !== undefined) {
        acc[key] = attributes[key];
    }
    return acc;
}, {});
/** Mutations of the webhook model, for the settings page of the host. */
function webhookMutations({ types, models, scope, hooks, service, urlOptions, }) {
    const webhookType = types.outputTypes.webhook;
    const deliveryType = types.outputTypes.webhookDelivery;
    const hook = (0, hooks_1.getModelHooks)(hooks, 'webhook');
    const headerInput = new graphql_1.GraphQLInputObjectType({
        name: 'webhookSaveHeaderInput',
        fields: {
            id: {
                type: graphql_1.GraphQLInt,
                description: 'Id of an existing header. Without it, a header is created.',
            },
            key: { type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLString) },
            value: {
                type: graphql_1.GraphQLString,
                description: 'Required for a new header. For an existing one, leave it empty to keep the current value.',
            },
        },
    });
    const saveInput = new graphql_1.GraphQLInputObjectType({
        name: 'webhookSaveInput',
        fields: {
            id: {
                type: graphql_1.GraphQLInt,
                description: 'Id of the webhook to change. Without it, a webhook is created.',
            },
            name: { type: graphql_1.GraphQLString },
            url: {
                type: graphql_1.GraphQLString,
                description: 'Required for a new webhook.',
            },
            headers: {
                type: new graphql_1.GraphQLList(new graphql_1.GraphQLNonNull(headerInput)),
                description: 'Every header of the webhook: the others are deleted. Leave it empty to keep the headers as they are.',
            },
            eventTypes: {
                type: new graphql_1.GraphQLList(new graphql_1.GraphQLNonNull(graphql_1.GraphQLString)),
                description: 'Every event type the webhook receives: the others are removed. Leave it empty to keep them as they are.',
            },
        },
    });
    const saveResult = new graphql_1.GraphQLObjectType({
        name: 'webhookSaveResult',
        fields: {
            webhook: { type: new graphql_1.GraphQLNonNull(webhookType) },
            secret: {
                type: graphql_1.GraphQLString,
                description: 'The signing secret, only when the webhook was just created. It cannot be read again: rotate it to get a new one.',
            },
        },
    });
    const secretResult = new graphql_1.GraphQLObjectType({
        name: 'webhookSecret',
        fields: {
            webhook: { type: new graphql_1.GraphQLNonNull(webhookType) },
            secret: {
                type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLString),
                description: 'The new signing secret. The previous one still signs the deliveries until webhook.previousSecretExpiresAt.',
            },
        },
    });
    async function saveHeaders(webhook, headers, transaction, call) {
        const Header = models.header;
        const headerHook = (0, hooks_1.getModelHooks)(hooks, 'header');
        const { source, context, info } = call;
        const existing = await Header.findAll({
            where: { webhookId: webhook.id },
            transaction,
        });
        const byId = new Map(existing.map((header) => [header.id, header]));
        const kept = new Set();
        for (const header of headers) {
            if (header.id !== undefined && header.id !== null) {
                const current = byId.get(header.id);
                if (!current) {
                    throw (0, scope_1.notFound)('header');
                }
                kept.add(current.id);
                let data = {
                    id: current.id,
                    key: header.key,
                    ...(header.value !== undefined && header.value !== null
                        ? { value: header.value }
                        : {}),
                };
                data = await (0, hooks_1.runBefore)(headerHook.update.before, { source, args: { header: data }, context, info }, data);
                const previousPropertiesSnapshot = current.get({ plain: true });
                await current.update(defined(data, ['key', 'value']), { transaction });
                call.afterCommit.push(() => (0, hooks_1.runAfter)(headerHook.update.after, {
                    updatedEntity: current,
                    previousPropertiesSnapshot,
                    source,
                    args: { header: data },
                    context,
                    info,
                }));
            }
            else {
                if (header.value === undefined || header.value === null) {
                    throw new Error(`The new header ${header.key} needs a value.`);
                }
                let data = {
                    key: header.key,
                    value: header.value,
                    webhookId: webhook.id,
                };
                data = await (0, hooks_1.runBefore)(headerHook.create.before, { source, args: { header: data }, context, info }, data);
                const created = await Header.create({ ...defined(data, ['key', 'value']), webhookId: webhook.id }, { transaction });
                call.afterCommit.push(() => (0, hooks_1.runAfter)(headerHook.create.after, {
                    createdEntity: created,
                    source,
                    args: { header: data },
                    context,
                    info,
                }));
            }
        }
        for (const header of existing) {
            if (!kept.has(header.id)) {
                await destroyChild(Header, headerHook, webhook, header, transaction, call);
            }
        }
    }
    /** Deletes a header or an event type of the webhook, with its delete hooks. */
    async function destroyChild(model, childHook, webhook, row, transaction, call) {
        const { source, context, info } = call;
        const where = await (0, hooks_1.runBefore)(childHook.delete.before, { where: { id: row.id }, source, args: { id: row.id }, context, info }, { id: row.id });
        const rows = await model.findAll({
            where: { [sequelize_1.Op.and]: [where, { webhookId: webhook.id }] },
            transaction,
        });
        for (const deletedEntity of rows) {
            await deletedEntity.destroy({ transaction });
            call.afterCommit.push(() => (0, hooks_1.runAfter)(childHook.delete.after, {
                deletedEntity,
                source,
                args: { id: row.id },
                context,
                info,
            }));
        }
    }
    async function saveEventTypes(webhook, eventTypes, transaction, call) {
        const EventType = models.eventType;
        const eventTypeHook = (0, hooks_1.getModelHooks)(hooks, 'eventType');
        const { source, context, info } = call;
        const wanted = Array.from(new Set(eventTypes));
        const existing = await EventType.findAll({
            where: { webhookId: webhook.id },
            transaction,
        });
        for (const eventType of existing) {
            if (!wanted.includes(eventType.type)) {
                await destroyChild(EventType, eventTypeHook, webhook, eventType, transaction, call);
            }
        }
        const present = existing.map((eventType) => eventType.type);
        for (const type of wanted) {
            if (!present.includes(type)) {
                let data = { type, webhookId: webhook.id };
                data = await (0, hooks_1.runBefore)(eventTypeHook.create.before, { source, args: { eventType: data }, context, info }, data);
                const created = await EventType.create({ ...defined(data, ['type']), webhookId: webhook.id }, { transaction });
                call.afterCommit.push(() => (0, hooks_1.runAfter)(eventTypeHook.create.after, {
                    createdEntity: created,
                    source,
                    args: { eventType: data },
                    context,
                    info,
                }));
            }
        }
    }
    return {
        webhookSave: {
            type: saveResult,
            description: 'Creates or changes a webhook with its headers and event types, in one transaction.',
            args: { webhook: { type: new graphql_1.GraphQLNonNull(saveInput) } },
            resolve: async (source, args, context, info) => {
                const input = args.webhook;
                const isCreation = input.id === undefined || input.id === null;
                let attributes = defined(input, ['id', 'name', 'url']);
                attributes = await (0, hooks_1.runBefore)(isCreation ? hook.create.before : hook.update.before, { source, args: { ...args, webhook: attributes }, context, info }, attributes);
                attributes = (0, guards_1.withoutSystemFields)(attributes);
                if (isCreation && !attributes.url) {
                    throw new Error('The URL of the webhook is required.');
                }
                if (attributes.url !== undefined && attributes.url !== null) {
                    await (0, url_1.validateWebhookUrl)(attributes.url, urlOptions);
                }
                let secret = null;
                let previousPropertiesSnapshot = null;
                const call = { source, context, info, afterCommit: [] };
                const webhook = await models.sequelize.transaction(async (transaction) => {
                    let saved;
                    if (isCreation) {
                        saved = await models.webhook.create({
                            ...defined(attributes, ['name', 'url']),
                            securityMetadata: await scope.metadata(context),
                        }, { transaction });
                        secret = saved.getDataValue('secret');
                    }
                    else {
                        // The id the update hook returned, if it changed it.
                        const id = attributes.id !== undefined && attributes.id !== null
                            ? attributes.id
                            : input.id;
                        saved = await scope.getWebhook(context, id, { transaction });
                        previousPropertiesSnapshot = { ...saved.get({ plain: true }) };
                        await saved.update(defined(attributes, ['name', 'url']), {
                            transaction,
                        });
                    }
                    if (input.headers) {
                        await saveHeaders(saved, input.headers, transaction, call);
                    }
                    if (input.eventTypes) {
                        await saveEventTypes(saved, input.eventTypes, transaction, call);
                    }
                    return saved;
                });
                for (const after of call.afterCommit) {
                    await after();
                }
                if (isCreation) {
                    await (0, hooks_1.runAfter)(hook.create.after, {
                        createdEntity: webhook,
                        source,
                        args,
                        context,
                        info,
                    });
                }
                else {
                    await (0, hooks_1.runAfter)(hook.update.after, {
                        updatedEntity: webhook,
                        previousPropertiesSnapshot,
                        source,
                        args,
                        context,
                        info,
                    });
                }
                return { webhook, secret };
            },
        },
        webhookSendTest: {
            type: deliveryType,
            description: 'Sends an event to this webhook only, right now and without retry. The delivery is marked isTest and does not change the state of the webhook.',
            args: {
                webhookId: { type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLInt) },
                eventType: { type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLString) },
                data: { type: JSONScalar },
            },
            resolve: async (source, args, context) => {
                const webhook = await scope.getWebhook(context, args.webhookId);
                return service.sendTest(webhook, {
                    eventType: args.eventType,
                    data: args.data === undefined ? null : args.data,
                });
            },
        },
        webhookSecretRotate: {
            type: secretResult,
            description: 'Gives the webhook a new signing secret. The previous one keeps signing the deliveries for 24 hours.',
            args: { id: { type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLInt) } },
            resolve: async (source, args, context) => {
                const webhook = await scope.getWebhook(context, args.id);
                const secret = await (0, secret_1.rotateSecret)(webhook);
                return { webhook, secret };
            },
        },
        webhookPause: {
            type: webhookType,
            description: 'Pauses the webhook: it receives nothing until it is resumed.',
            args: { id: { type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLInt) } },
            resolve: async (source, args, context) => {
                const webhook = await scope.getWebhook(context, args.id);
                if (webhook.state !== 'paused') {
                    await webhook.update({ state: 'paused', pausedAt: new Date() });
                }
                return webhook;
            },
        },
        webhookResume: {
            type: webhookType,
            description: 'Resumes a paused webhook: it is active again, with its failure count back to 0.',
            args: { id: { type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLInt) } },
            resolve: async (source, args, context) => {
                const webhook = await scope.getWebhook(context, args.id);
                await webhook.update({
                    state: 'active',
                    pausedAt: null,
                    consecutiveFailures: 0,
                });
                return webhook;
            },
        },
    };
}
exports.webhookMutations = webhookMutations;
/** Mutations of the webhookDelivery model. */
function deliveryMutations({ types, models, scope, service, }) {
    const deliveryType = types.outputTypes.webhookDelivery;
    const Delivery = models.webhookDelivery;
    return {
        webhookDeliveryResend: {
            type: deliveryType,
            description: 'Sends the same body again to the same webhook, as a new delivery. Refused while the webhook is paused.',
            args: { id: { type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLInt) } },
            resolve: async (source, args, context) => {
                const delivery = await Delivery.findOne({
                    where: await scope.restrictToScope({ id: args.id }, context),
                });
                if (!delivery) {
                    throw (0, scope_1.notFound)('webhookDelivery');
                }
                return service.resendDelivery(delivery);
            },
        },
        webhookDeliveriesResend: {
            type: new graphql_1.GraphQLList(deliveryType),
            description: `Sends again the deliveries that match the where (at most ${exports.MAX_BULK_RESEND}, oldest first), each as a new delivery. The deliveries of paused webhooks are skipped.`,
            args: {
                where: { type: new graphql_1.GraphQLNonNull(JSONScalar) },
                limit: { type: graphql_1.GraphQLInt },
            },
            resolve: async (source, args, context) => {
                const { where } = graphql_sequelize_1.argsToFindOptions.default({ where: args.where }, Object.keys(Delivery.getAttributes()));
                const limit = Math.min(args.limit && args.limit > 0 ? args.limit : exports.MAX_BULK_RESEND, exports.MAX_BULK_RESEND);
                const deliveries = await Delivery.findAll({
                    where: await scope.restrictToScope(where, context),
                    order: [
                        ['createdAt', 'ASC'],
                        ['id', 'ASC'],
                    ],
                    limit,
                });
                const pausedIds = new Set((await models.webhook.findAll({
                    where: {
                        id: deliveries.map((delivery) => delivery.webhookId),
                        state: 'paused',
                    },
                    attributes: ['id'],
                })).map((webhook) => webhook.id));
                return Promise.all(deliveries
                    .filter((delivery) => !pausedIds.has(delivery.webhookId))
                    .map((delivery) => service.resendDelivery(delivery)));
            },
        },
    };
}
exports.deliveryMutations = deliveryMutations;
