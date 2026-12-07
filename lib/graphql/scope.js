"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notFound = void 0;
const sequelize_1 = require("sequelize");
/** The error GraphQL returns for an unknown id, as graphql-sequelize-generator does. */
function notFound(modelName) {
    return new Error(`${modelName} not found.`);
}
exports.notFound = notFound;
function isValidId(id) {
    return ((typeof id === 'number' && Number.isInteger(id)) ||
        (typeof id === 'string' && /^\d+$/.test(id)));
}
function createScope(models, getMetadataFromContext) {
    const metadata = (context) => {
        if (typeof getMetadataFromContext !== 'function') {
            throw new Error('graphql-web-hook: getMetadataFromContext must be a function that returns the securityMetadata of the request.');
        }
        const value = getMetadataFromContext(context);
        // Sequelize refuses `undefined` in a where: no metadata means no webhook.
        return value === undefined ? null : value;
    };
    const where = (context) => ({
        securityMetadata: metadata(context),
    });
    const findWebhook = async (context, id, options = {}) => {
        if (!isValidId(id)) {
            return null;
        }
        return models.webhook.findOne({
            where: { [sequelize_1.Op.and]: [{ id }, where(context)] },
            ...options,
        });
    };
    const getWebhook = async (context, id, options) => {
        const webhook = await findWebhook(context, id, options);
        if (!webhook) {
            throw notFound('webhook');
        }
        return webhook;
    };
    const webhookIds = async (context, options = {}) => {
        const webhooks = await models.webhook.findAll({
            where: where(context),
            attributes: ['id'],
            ...options,
        });
        return webhooks.map((webhook) => webhook.id);
    };
    const restrictToScope = async (currentWhere, context) => {
        const scoped = { webhookId: { [sequelize_1.Op.in]: await webhookIds(context) } };
        if (!currentWhere) {
            return scoped;
        }
        return { [sequelize_1.Op.and]: [currentWhere, scoped] };
    };
    return {
        metadata,
        where,
        findWebhook,
        getWebhook,
        webhookIds,
        restrictToScope,
    };
}
exports.default = createScope;
