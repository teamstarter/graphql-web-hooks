import type {
  InAndOutTypes,
  ModelDeclarationType,
  SequelizeModels,
} from '@teamstarter/graphql-sequelize-generator/src/types/types'
import { Scope } from './scope'
import webhookChildConfiguration from './webhookChild'

export default function EventTypeConfiguration(
  graphqlTypes: InAndOutTypes,
  models: SequelizeModels,
  scope: Scope,
  hooks: unknown
): ModelDeclarationType<any> {
  return webhookChildConfiguration({
    modelName: 'eventType',
    models,
    scope,
    hooks,
    actions: ['list', 'update', 'create', 'delete'],
  })
}
