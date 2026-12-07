import { WebhookService } from '../webhookService';
import { Hooks } from './hooks';
import { GetMetadataFromContext } from './scope';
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
export default function getApolloServer({ dbConfig, sequelizeInstance, gsgParams, customMutations, getMetadataFromContext, apolloServerOptions, hooks, requireHttps, blockPrivateAddresses, maskHeaderValues, webhookService, pubSubInstance, wsServer, useServerOptions, }: {
    dbConfig?: any;
    sequelizeInstance?: any;
    gsgParams?: any;
    customMutations?: any;
    getMetadataFromContext: GetMetadataFromContext;
    apolloServerOptions?: any;
    hooks?: Hooks;
    requireHttps?: boolean;
    blockPrivateAddresses?: boolean;
    maskHeaderValues?: boolean;
    webhookService?: WebhookService;
    pubSubInstance?: any;
    wsServer?: any;
    useServerOptions?: any;
    [option: string]: any;
}): Promise<import("@apollo/server").ApolloServer<import("@apollo/server").BaseContext>>;
