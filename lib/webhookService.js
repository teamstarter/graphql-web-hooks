"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_RETRY_DELAYS_MS = void 0;
const sequelize_1 = require("sequelize");
const models_1 = __importDefault(require("./models"));
const send_1 = require("./send");
const signature_1 = require("./signature");
const url_1 = require("./url");
exports.DEFAULT_RETRY_DELAYS_MS = [
    60 * 1000,
    10 * 60 * 1000,
    60 * 60 * 1000,
];
/**
 * Sends the events of the host to its webhooks: one delivery row per webhook,
 * signed, with retries and a pause after repeated failures.
 */
function createWebhookService(options) {
    var _a, _b, _c, _d, _e, _f;
    if (!options || typeof options.getScopeFromContext !== 'function') {
        throw new Error('createWebhookService: getScopeFromContext must be a function that returns the securityMetadata of the webhooks to reach.');
    }
    const config = {
        ...options,
        // An option given as undefined keeps its default.
        headerPrefix: (_a = options.headerPrefix) !== null && _a !== void 0 ? _a : 'X-Webhook',
        timeoutMs: (_b = options.timeoutMs) !== null && _b !== void 0 ? _b : 10000,
        retryDelaysMs: (_c = options.retryDelaysMs) !== null && _c !== void 0 ? _c : exports.DEFAULT_RETRY_DELAYS_MS,
        pauseAfterFailures: (_d = options.pauseAfterFailures) !== null && _d !== void 0 ? _d : 10,
        requireHttps: (_e = options.requireHttps) !== null && _e !== void 0 ? _e : false,
        blockPrivateAddresses: (_f = options.blockPrivateAddresses) !== null && _f !== void 0 ? _f : false,
    };
    const models = () => (0, models_1.default)({
        dbConfig: config.dbConfig || {},
        sequelizeInstance: config.sequelizeInstance,
    });
    // Lease of a delivery being sent: if the process stops in the middle, the
    // delivery is due again once the lease is over.
    const leaseUntil = (now) => new Date(now.getTime() + config.timeoutMs + 60 * 1000);
    async function targetsWhere(context) {
        const scope = await config.getScopeFromContext(context);
        const list = scope === null || scope === undefined ? [] : [].concat(scope);
        if (list.length === 0) {
            return null;
        }
        return {
            [sequelize_1.Op.or]: list.map((metadata) => ({
                securityMetadata: metadata === undefined ? null : metadata,
            })),
        };
    }
    /** The webhooks that receive this event in this context (paused ones excluded). */
    async function findTargets({ eventType, context, }) {
        const where = await targetsWhere(context);
        if (!where) {
            return [];
        }
        return models().webhook.findAll({
            where: { [sequelize_1.Op.and]: [where, { state: { [sequelize_1.Op.ne]: 'paused' } }] },
            include: [
                {
                    model: models().eventType,
                    as: 'eventTypes',
                    required: true,
                    attributes: [],
                    where: { type: [eventType, 'all'] },
                },
            ],
            order: [['id', 'ASC']],
        });
    }
    async function hasWebhookForEventType({ eventType, context, }) {
        return (await findTargets({ eventType, context })).length > 0;
    }
    function signingSecrets(webhook, now) {
        const secrets = [];
        const secret = webhook.getDataValue('secret');
        if (secret) {
            secrets.push(secret);
        }
        const previous = webhook.getDataValue('previousSecret');
        const expiresAt = webhook.getDataValue('previousSecretExpiresAt');
        if (previous &&
            expiresAt &&
            new Date(expiresAt).getTime() > now.getTime()) {
            secrets.push(previous);
        }
        return secrets;
    }
    async function send(webhook, delivery) {
        const now = new Date();
        try {
            await (0, url_1.validateWebhookUrl)(webhook.url, config);
        }
        catch (error) {
            return {
                status: null,
                body: null,
                durationMs: 0,
                error: error.message,
                succeeded: false,
            };
        }
        const customHeaders = await models().header.findAll({
            where: { webhookId: webhook.id },
            order: [['id', 'ASC']],
        });
        const body = JSON.stringify(delivery.payload === undefined ? null : delivery.payload);
        const timestamp = String(Math.floor(now.getTime() / 1000));
        const prefix = config.headerPrefix;
        const headers = {};
        for (const header of customHeaders) {
            headers[header.getDataValue('key')] = header.getDataValue('value');
        }
        // The headers of the library come last: a custom header cannot replace them.
        for (const name of Object.keys(headers)) {
            if (name.toLowerCase() === 'content-type' ||
                name.toLowerCase().startsWith(`${prefix.toLowerCase()}-`)) {
                delete headers[name];
            }
        }
        headers['Content-Type'] = 'application/json';
        headers[`${prefix}-Event`] = delivery.eventType;
        headers[`${prefix}-Delivery`] = String(delivery.id);
        headers[`${prefix}-Timestamp`] = timestamp;
        const secrets = signingSecrets(webhook, now);
        if (secrets.length) {
            headers[`${prefix}-Signature`] = (0, signature_1.signatureHeaderValue)(secrets, timestamp, body);
        }
        return (0, send_1.sendRequest)({
            url: webhook.url,
            body,
            headers,
            timeoutMs: config.timeoutMs,
            blockPrivateAddresses: config.blockPrivateAddresses,
        });
    }
    function toResult(delivery) {
        return {
            webhookId: delivery.webhookId,
            deliveryId: delivery.id,
            status: delivery.status,
            succeeded: delivery.status === 'succeeded',
            responseStatus: delivery.responseStatus,
            durationMs: delivery.durationMs,
            error: delivery.error,
            attempt: delivery.attempt,
            nextAttemptAt: delivery.nextAttemptAt,
            attempts: delivery.attempts,
        };
    }
    /** A delivery ended without a 2xx response, after its last retry. */
    async function recordFinalFailure(webhook, delivery, now) {
        const Webhook = models().webhook;
        await Webhook.increment('consecutiveFailures', {
            where: { id: webhook.id },
        });
        // Read again: the webhook may have been paused, or deleted, meanwhile.
        const current = await Webhook.findByPk(webhook.id);
        if (!current || current.state === 'paused') {
            return;
        }
        if (current.consecutiveFailures >= config.pauseAfterFailures) {
            const [paused] = await Webhook.update({ state: 'paused', pausedAt: now }, { where: { id: webhook.id, state: { [sequelize_1.Op.ne]: 'paused' } } });
            if (paused && config.onWebhookPaused) {
                const pausedWebhook = (await Webhook.findByPk(webhook.id)) || current;
                try {
                    await config.onWebhookPaused({
                        webhook: pausedWebhook,
                        lastDelivery: delivery,
                    });
                }
                catch (error) {
                    console.error('[graphql-web-hook] onWebhookPaused failed', error);
                }
            }
            return;
        }
        await Webhook.update({ state: 'failing' }, { where: { id: webhook.id, state: 'active' } });
    }
    /**
     * Makes one attempt of a delivery and records its result, in one write:
     * the last result on the row, and the attempt appended to `attempts`.
     * `retry`: when the attempt fails, schedule the next one if any is left.
     */
    async function attempt(webhook, delivery, { retry, now = new Date() }) {
        const result = await send(webhook, delivery);
        const attemptNumber = delivery.attempt + 1;
        const entry = {
            attempt: attemptNumber,
            at: now.toISOString(),
            responseStatus: result.status,
            durationMs: result.durationMs,
            error: result.error,
        };
        const response = {
            attempt: attemptNumber,
            responseStatus: result.status,
            responseBody: result.body,
            error: result.error,
            durationMs: result.durationMs,
            // A new array, so that Sequelize sees the change.
            attempts: [...delivery.attempts, entry],
        };
        if (result.succeeded) {
            await delivery.update({
                ...response,
                status: 'succeeded',
                nextAttemptAt: null,
            });
            if (!delivery.isTest) {
                await models().webhook.update({ consecutiveFailures: 0, state: 'active' }, { where: { id: webhook.id, state: { [sequelize_1.Op.ne]: 'paused' } } });
            }
            return toResult(delivery);
        }
        const delay = config.retryDelaysMs[attemptNumber - 1];
        if (retry && !delivery.isTest && delay !== undefined) {
            await delivery.update({
                ...response,
                status: 'pending',
                nextAttemptAt: new Date(now.getTime() + delay),
            });
            return toResult(delivery);
        }
        await delivery.update({
            ...response,
            status: 'failed',
            nextAttemptAt: null,
        });
        if (!delivery.isTest) {
            await recordFinalFailure(webhook, delivery, now);
        }
        return toResult(delivery);
    }
    async function createDelivery(webhook, { eventType, payload, isTest = false, now = new Date(), }) {
        return models().webhookDelivery.create({
            webhookId: webhook.id,
            eventType,
            payload: payload === undefined ? null : payload,
            status: 'pending',
            attempt: 0,
            isTest,
            nextAttemptAt: isTest ? null : leaseUntil(now),
        });
    }
    /**
     * Sends an event to every webhook of the scope of the context that is
     * subscribed to it (or to `all`). Each webhook gets its own delivery and
     * result; a failing webhook does not stop the others. Never throws because
     * of a receiver.
     */
    async function deliver({ eventType, context, data, }) {
        const webhooks = await findTargets({ eventType, context });
        return Promise.all(webhooks.map(async (webhook) => {
            const delivery = await createDelivery(webhook, {
                eventType,
                payload: data,
            });
            return attempt(webhook, delivery, { retry: true });
        }));
    }
    /**
     * Sends the deliveries whose retry is due. The library has no scheduler:
     * the host calls this from its jobs (every minute, for example).
     * A delivery is claimed before it is sent, so two workers never send it twice.
     */
    async function retryDueDeliveries({ now = new Date(), limit = 100, } = {}) {
        const { webhook: Webhook, webhookDelivery: Delivery } = models();
        const due = await Delivery.findAll({
            where: {
                status: 'pending',
                isTest: false,
                nextAttemptAt: { [sequelize_1.Op.lte]: now },
            },
            order: [
                ['nextAttemptAt', 'ASC'],
                ['id', 'ASC'],
            ],
            limit,
        });
        const results = await Promise.all(due.map((delivery) => retryOne(delivery).catch((error) => {
            // One delivery that cannot be recorded does not stop the others: it
            // is due again once its lease is over.
            console.error(`[graphql-web-hook] the retry of delivery ${delivery.id} failed`, error);
            return null;
        })));
        return results.filter((result) => !!result);
        async function retryOne(delivery) {
            const [claimed] = await Delivery.update({ nextAttemptAt: leaseUntil(now) }, {
                where: {
                    id: delivery.id,
                    status: 'pending',
                    nextAttemptAt: delivery.nextAttemptAt,
                },
            });
            if (!claimed) {
                return null;
            }
            await delivery.reload();
            const webhook = await Webhook.findByPk(delivery.webhookId);
            if (!webhook || webhook.state === 'paused') {
                await delivery.update({
                    status: 'failed',
                    nextAttemptAt: null,
                    error: webhook
                        ? 'The webhook is paused.'
                        : 'The webhook was deleted.',
                });
                return toResult(delivery);
            }
            return attempt(webhook, delivery, { retry: true, now });
        }
    }
    /**
     * Sends a test event to one webhook, right now and without retry. The
     * delivery is marked `isTest` and does not change the state of the webhook.
     */
    async function sendTest(webhook, { eventType, data }) {
        const delivery = await createDelivery(webhook, {
            eventType,
            payload: data,
            isTest: true,
        });
        await attempt(webhook, delivery, { retry: false });
        return delivery;
    }
    /**
     * Sends the same body again, as a new delivery of the same webhook. Refused
     * while the webhook is paused.
     */
    async function resendDelivery(delivery) {
        const webhook = await models().webhook.findByPk(delivery.webhookId);
        if (!webhook) {
            throw new Error('webhook not found.');
        }
        if (webhook.state === 'paused') {
            throw new Error('The webhook is paused: resume it to send again.');
        }
        const copy = await createDelivery(webhook, {
            eventType: delivery.eventType,
            payload: delivery.payload,
            isTest: delivery.isTest,
        });
        await attempt(webhook, copy, { retry: !delivery.isTest });
        return copy;
    }
    return {
        options: config,
        hasWebhookForEventType,
        deliver,
        retryDueDeliveries,
        sendTest,
        resendDelivery,
    };
}
exports.default = createWebhookService;
