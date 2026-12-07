import {
  generateApolloServer,
  generateModelTypes,
} from '@teamstarter/graphql-sequelize-generator'
import eventType from '../graphql/eventType'
import header from '../graphql/header'
import webhook from '../graphql/webhook'
import getModels from '../models'
import createWebhookService, { WebhookService } from '../webhookService'
import { maskValue } from './guards'
import { Hooks, warnAboutHooks } from './hooks'
import createScope, { GetMetadataFromContext } from './scope'
import webhookDelivery from './webhookDelivery'
import { deliveryMutations, webhookMutations } from './webhookMutations'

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
export default async function getApolloServer({
  dbConfig,
  sequelizeInstance,
  gsgParams,
  customMutations,
  getMetadataFromContext,
  apolloServerOptions,
  hooks,
  requireHttps,
  blockPrivateAddresses,
  maskHeaderValues = false,
  webhookService,
  pubSubInstance,
  wsServer,
  useServerOptions,
}: {
  dbConfig?: any
  sequelizeInstance?: any
  gsgParams?: any
  customMutations?: any
  getMetadataFromContext: GetMetadataFromContext
  apolloServerOptions?: any
  hooks?: Hooks
  requireHttps?: boolean
  blockPrivateAddresses?: boolean
  maskHeaderValues?: boolean
  webhookService?: WebhookService
  pubSubInstance?: any
  wsServer?: any
  useServerOptions?: any
  [option: string]: any
}) {
  warnAboutHooks(hooks)
  if (typeof getMetadataFromContext !== 'function') {
    console.warn(
      '[graphql-web-hook] getMetadataFromContext is missing: every request will fail until it is given.'
    )
  }

  const models = getModels({ dbConfig, sequelizeInstance })

  const types = generateModelTypes(models)

  const scope = createScope(models, getMetadataFromContext)

  const urlOptions = {
    requireHttps: requireHttps ?? webhookService?.options.requireHttps ?? false,
    blockPrivateAddresses:
      blockPrivateAddresses ??
      webhookService?.options.blockPrivateAddresses ??
      false,
  }
  const service =
    webhookService ||
    createWebhookService({
      getScopeFromContext: getMetadataFromContext,
      ...urlOptions,
    })
  const mutationParams = { types, models, scope, hooks, service, urlOptions }

  const graphqlSchemaDeclaration = {
    webhook: webhook(types, models, scope, hooks, {
      urlOptions,
      maskHeaderValues,
      additionalMutations: webhookMutations(mutationParams),
    }),
    header: header(types, models, scope, hooks, { maskHeaderValues }),
    eventType: eventType(types, models, scope, hooks),
    webhookDelivery: webhookDelivery(
      types,
      models,
      scope,
      deliveryMutations(mutationParams)
    ),
  }

  const gsgApolloServerOptions = gsgParams && gsgParams.apolloServerOptions
  const plugins = [
    ...((apolloServerOptions && apolloServerOptions.plugins) || []),
    ...((gsgApolloServerOptions && gsgApolloServerOptions.plugins) || []),
  ]
  const server = generateApolloServer({
    graphqlSchemaDeclaration,
    types,
    models,
    globalPreCallback: () => {},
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
  })

  if (maskHeaderValues) {
    // Wraps the field of the final schema: every read of a header value
    // (list, association, mutation result, subscription) is masked.
    const valueField: any = types.outputTypes.header.getFields().value
    const resolve = valueField.resolve
    valueField.resolve = async (
      source: any,
      args: any,
      context: any,
      info: any
    ) =>
      maskValue(
        resolve ? await resolve(source, args, context, info) : source.value
      )
  }

  return server
}
