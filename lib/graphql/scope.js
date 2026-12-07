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
    const metadata = async (context) => {
        if (typeof getMetadataFromContext !== 'function') {
            throw new Error('graphql-web-hook: getMetadataFromContext must be a function that returns the securityMetadata of the request.');
        }
        const value = await getMetadataFromContext(context);
        // Sequelize refuses `undefined` in a where: no metadata means no webhook.
        return value === undefined ? null : value;
    };
    const where = async (context) => ({
        securityMetadata: await metadata(context),
    });
    const findWebhook = async (context, id, options = {}) => {
        if (!isValidId(id)) {
            return null;
        }
        return models.webhook.findOne({
            where: { [sequelize_1.Op.and]: [{ id }, await where(context)] },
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
    /**
     * `webhookId IN (SELECT id FROM webhook WHERE <scope>)`: the database
     * filters the rows, without a list of ids that grows with the scope.
     */
    const webhookIdsSubquery = async (context) => {
        const Webhook = models.webhook;
        const scopeWhere = await where(context);
        const sql = models.sequelize
            .getQueryInterface()
            .queryGenerator.selectQuery(Webhook.getTableName(), {
            attributes: ['id'],
            where: Webhook.options.paranoid
                ? { [sequelize_1.Op.and]: [scopeWhere, { deletedAt: null }] }
                : scopeWhere,
        }, Webhook);
        return models.sequelize.literal(`(${sql.replace(/;\s*$/, '')})`);
    };
    const restrictToScope = async (currentWhere, context) => {
        const scoped = {
            webhookId: { [sequelize_1.Op.in]: await webhookIdsSubquery(context) },
        };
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
        restrictToScope,
    };
}
exports.default = createScope;
