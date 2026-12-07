import type {
  ModelDeclarationType,
  SequelizeModels,
} from '@teamstarter/graphql-sequelize-generator/src/types/types'
import { refuseHiddenFields } from './guards'
import { getModelHooks, runAfter, runBefore } from './hooks'
import { notFound, Scope } from './scope'

/**
 * Declaration of a model that belongs to a webhook through `webhookId`
 * (header, eventType). Every action only reaches the rows whose webhook is in
 * the scope of the request; a row out of the scope gives the error of an
 * unknown id.
 */
export default function webhookChildConfiguration({
  modelName,
  models,
  scope,
  hooks,
  actions,
  subscriptions = [],
  hiddenFields = [],
}: {
  modelName: 'header' | 'eventType'
  models: SequelizeModels
  scope: Scope
  hooks: unknown
  actions: ModelDeclarationType<any>['actions']
  subscriptions?: ModelDeclarationType<any>['subscriptions']
  /** Fields that cannot be read, so cannot be used to filter or sort. */
  hiddenFields?: string[]
}): ModelDeclarationType<any> {
  const model = models[modelName]
  const hook = getModelHooks(hooks, modelName)

  // Subscribers only receive the events of the webhooks of their scope.
  const subscriptionFilter =
    (eventName: string) => async (payload: any, args: any, context: any) => {
      const row = payload && payload[eventName]
      if (!row) {
        return false
      }
      return !!(await scope.findWebhook(context, row.webhookId, {
        paranoid: false,
      }))
    }

  return {
    model,
    actions,
    subscriptions,
    list: {
      // Also used by the count, and by the webhook.headers and
      // webhook.eventTypes associations.
      beforeList: async ({ findOptions, args, context, info }) => {
        refuseHiddenFields(modelName, args, hiddenFields)
        const options = await runBefore(
          hook.list.before,
          { findOptions, args, context, info },
          findOptions
        )
        options.where = await scope.restrictToScope(options.where, context)
        return options
      },
      afterList: async ({ result, args, context, info }) => {
        await runAfter(hook.list.after, { result, args, context, info })
        return result
      },
    },
    create: {
      beforeCreate: async ({ source, args, context, info }) => {
        const attributes = await runBefore(
          hook.create.before,
          { source, args, context, info },
          args[modelName]
        )
        args[modelName] = attributes
        await scope.getWebhook(context, attributes.webhookId)
        return attributes
      },
      afterCreate: async ({ createdEntity, source, args, context, info }) => {
        await runAfter(hook.create.after, {
          createdEntity,
          source,
          args,
          context,
          info,
        })
        return createdEntity
      },
      subscriptionFilter: subscriptionFilter(`${modelName}Created`),
    },
    update: {
      beforeUpdateFetch: async ({ source, args, context, info }) => {
        const data = await runBefore(
          hook.update.before,
          { source, args, context, info },
          args[modelName]
        )
        args[modelName] = data

        const current = await model.findOne({ where: { id: data.id } })
        if (
          !current ||
          !(await scope.findWebhook(context, current.webhookId))
        ) {
          throw notFound(modelName)
        }
        // Moving the row to another webhook: that webhook must be in the scope too.
        if (
          data.webhookId !== undefined &&
          data.webhookId !== null &&
          String(data.webhookId) !== String(current.webhookId)
        ) {
          await scope.getWebhook(context, data.webhookId)
        }
        return data
      },
      afterUpdate: async ({
        updatedEntity,
        previousPropertiesSnapshot,
        source,
        args,
        context,
        info,
      }) => {
        await runAfter(hook.update.after, {
          updatedEntity,
          previousPropertiesSnapshot,
          source,
          args,
          context,
          info,
        })
        return updatedEntity
      },
      subscriptionFilter: subscriptionFilter(`${modelName}Updated`),
    },
    delete: {
      beforeDeleteFetch: async ({ where, source, args, context, info }) => {
        const hookWhere = await runBefore(
          hook.delete.before,
          { where, source, args, context, info },
          where
        )
        return scope.restrictToScope(hookWhere, context)
      },
      afterDelete: async ({ deletedEntity, source, args, context, info }) => {
        await runAfter(hook.delete.after, {
          deletedEntity,
          source,
          args,
          context,
          info,
        })
        return deletedEntity
      },
      subscriptionFilter: subscriptionFilter(`${modelName}Deleted`),
    },
  }
}
