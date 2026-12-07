import {
  generateApolloServer,
  generateModelTypes,
} from '@teamstarter/graphql-sequelize-generator'
import eventType from '../graphql/eventType'
import header from '../graphql/header'
import webhook from '../graphql/webhook'
import getModels from '../models'
import { Hooks, warnAboutHooks } from './hooks'
import createScope, { GetMetadataFromContext } from './scope'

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
 */
export default async function getApolloServer({
  dbConfig,
  sequelizeInstance,
  gsgParams,
  customMutations,
  getMetadataFromContext,
  apolloServerOptions,
  hooks,
}: {
  dbConfig?: any
  sequelizeInstance?: any
  gsgParams?: any
  customMutations?: any
  getMetadataFromContext: GetMetadataFromContext
  apolloServerOptions?: any
  hooks?: Hooks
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

  const graphqlSchemaDeclaration = {
    webhook: webhook(types, models, scope, hooks),
    header: header(types, models, scope, hooks),
    eventType: eventType(types, models, scope, hooks),
  }

  return generateApolloServer({
    graphqlSchemaDeclaration,
    types,
    models,
    globalPreCallback: () => {},
    apolloServerOptions: {
      playground: true,
      //context: addDataloaderContext,
      //   extensions: [
      //     () => new WebTransactionExtension(),
      //     () => new ErrorTrackingExtension()
      //   ],
      // Be sure to enable tracing
      tracing: false,
      ...apolloServerOptions,
    },
    customMutations,
    ...gsgParams,
  })
}
