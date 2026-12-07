import type {
  InAndOutTypes,
  ModelDeclarationType,
  SequelizeModels,
} from '@teamstarter/graphql-sequelize-generator/src/types/types'
import { Scope } from './scope'
import webhookChildConfiguration from './webhookChild'

export default function HeaderConfiguration(
  graphqlTypes: InAndOutTypes,
  models: SequelizeModels,
  scope: Scope,
  hooks: unknown,
  { maskHeaderValues = false }: { maskHeaderValues?: boolean } = {}
): ModelDeclarationType<any> {
  return webhookChildConfiguration({
    modelName: 'header',
    models,
    scope,
    hooks,
    actions: ['create', 'update', 'delete', 'count'],
    subscriptions: ['update', 'delete'],
    // A masked value cannot be read, so cannot be used to filter or sort.
    hiddenFields: maskHeaderValues ? ['value'] : [],
  })
}
