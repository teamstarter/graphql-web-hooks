"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const graphql_sequelize_generator_1 = require("@teamstarter/graphql-sequelize-generator");
const eventType_1 = __importDefault(require("../graphql/eventType"));
const header_1 = __importDefault(require("../graphql/header"));
const webhook_1 = __importDefault(require("../graphql/webhook"));
const models_1 = __importDefault(require("../models"));
const webhookService_1 = __importDefault(require("../webhookService"));
const guards_1 = require("./guards");
const hooks_1 = require("./hooks");
const scope_1 = __importDefault(require("./scope"));
const webhookDelivery_1 = __importDefault(require("./webhookDelivery"));
const webhookMutations_1 = require("./webhookMutations");
/**
 * Builds the Apollo server that manages the webhooks of a scope.
 *
 * @param dbConfig Sequelize database configuration object.
 * @param sequelizeInstance A Sequelize instance to use instead of dbConfig.
 * @param getMetadataFromContext Computes the securityMetadata of a request
 *   from its context. Only the webhooks whose securityMetadata matches it are
 *   reachable.
 * @param hooks Functions called before and after each action, see hooks.ts.
 * @param gsgParams Params from graphql-sequelize-generator that overwrite the
 *   default ones, passed as they are to generateApolloServer. A host protects
 *   the server with its own Apollo plugin through
 *   `gsgParams.apolloServerOptions.plugins`.
 * @param apolloServerOptions Options of the ApolloServer. When
 *   gsgParams.apolloServerOptions is given too, both are used: its keys win,
 *   and the plugins of both are kept.
 * @param pubSubInstance, wsServer, useServerOptions The subscriptions of GSG,
 *   also accepted in gsgParams.
 * @param requireHttps Only accept `https://` webhook URLs. Default false.
 * @param blockPrivateAddresses Refuse webhook URLs that resolve to a private,
 *   loopback, link-local or metadata address. Default false.
 * @param maskHeaderValues Header values cannot be read anymore: they read as
 *   `••••` and their last 4 characters, and are only written. Default false.
 * @param webhookService The service of createWebhookService, used by
 *   webhookSendTest and the resend mutations, so that they send like the
 *   host does. Without it, a service with the default options is used.
 */
async function getApolloServer({ dbConfig, sequelizeInstance, gsgParams, customMutations, getMetadataFromContext, apolloServerOptions, hooks, requireHttps, blockPrivateAddresses, maskHeaderValues = false, webhookService, pubSubInstance, wsServer, useServerOptions, }) {
    var _a, _b;
    (0, hooks_1.warnAboutHooks)(hooks);
    if (typeof getMetadataFromContext !== 'function') {
        console.warn('[graphql-web-hook] getMetadataFromContext is missing: every request will fail until it is given.');
    }
    const models = (0, models_1.default)({ dbConfig, sequelizeInstance });
    const types = (0, graphql_sequelize_generator_1.generateModelTypes)(models);
    const scope = (0, scope_1.default)(models, getMetadataFromContext);
    const urlOptions = {
        requireHttps: (_a = requireHttps !== null && requireHttps !== void 0 ? requireHttps : webhookService === null || webhookService === void 0 ? void 0 : webhookService.options.requireHttps) !== null && _a !== void 0 ? _a : false,
        blockPrivateAddresses: (_b = blockPrivateAddresses !== null && blockPrivateAddresses !== void 0 ? blockPrivateAddresses : webhookService === null || webhookService === void 0 ? void 0 : webhookService.options.blockPrivateAddresses) !== null && _b !== void 0 ? _b : false,
    };
    const service = webhookService ||
        (0, webhookService_1.default)({
            getScopeFromContext: getMetadataFromContext,
            ...urlOptions,
        });
    const mutationParams = { types, models, scope, hooks, service, urlOptions };
    const graphqlSchemaDeclaration = {
        webhook: (0, webhook_1.default)(types, models, scope, hooks, {
            urlOptions,
            maskHeaderValues,
            additionalMutations: (0, webhookMutations_1.webhookMutations)(mutationParams),
        }),
        header: (0, header_1.default)(types, models, scope, hooks, { maskHeaderValues }),
        eventType: (0, eventType_1.default)(types, models, scope, hooks),
        webhookDelivery: (0, webhookDelivery_1.default)(types, models, scope, (0, webhookMutations_1.deliveryMutations)(mutationParams)),
    };
    const gsgApolloServerOptions = gsgParams && gsgParams.apolloServerOptions;
    const plugins = [
        ...((apolloServerOptions && apolloServerOptions.plugins) || []),
        ...((gsgApolloServerOptions && gsgApolloServerOptions.plugins) || []),
    ];
    const server = (0, graphql_sequelize_generator_1.generateApolloServer)({
        graphqlSchemaDeclaration,
        types,
        models,
        globalPreCallback: () => { },
        customMutations,
        ...(pubSubInstance ? { pubSubInstance } : {}),
        ...(wsServer ? { wsServer } : {}),
        ...(useServerOptions ? { useServerOptions } : {}),
        // gsgParams last, as it is, but the top-level Apollo options are kept.
        ...gsgParams,
        apolloServerOptions: {
            ...apolloServerOptions,
            ...gsgApolloServerOptions,
            ...(plugins.length ? { plugins } : {}),
        },
    });
    if (maskHeaderValues) {
        // Wraps the field of the final schema: every read of a header value
        // (list, association, mutation result, subscription) is masked.
        const valueField = types.outputTypes.header.getFields().value;
        const resolve = valueField.resolve;
        valueField.resolve = async (source, args, context, info) => (0, guards_1.maskValue)(resolve ? await resolve(source, args, context, info) : source.value);
    }
    return server;
}
exports.default = getApolloServer;
