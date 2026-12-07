import type {
  InAndOutTypes,
  ModelDeclarationType,
  SequelizeModels,
} from '@teamstarter/graphql-sequelize-generator/src/types/types'
import { Op } from 'sequelize'
import { getModelHooks, runAfter, runBefore } from './hooks'
import { Scope } from './scope'

const isEmptyWhere = (where: any) =>
  !where ||
  (Object.keys(where).length === 0 &&
    Object.getOwnPropertySymbols(where).length === 0)

export default function WebhookConfiguration(
  graphqlTypes: InAndOutTypes,
  models: SequelizeModels,
  scope: Scope,
  hooks: unknown
): ModelDeclarationType<any> {
  const hook = getModelHooks(hooks, 'webhook')

  // Subscribers only receive the events of the webhooks of their scope.
  const subscriptionFilter =
    (eventName: string) => async (payload: any, args: any, context: any) => {
      const webhook = payload && payload[eventName]
      if (!webhook) {
        return false
      }
      return !!(await scope.findWebhook(context, webhook.id, {
        paranoid: false,
      }))
    }

  return {
    model: models.webhook,
    actions: ['list', 'update', 'create', 'delete', 'count'],
    subscriptions: ['create', 'update', 'delete'],
    list: {
      beforeList: async ({ findOptions, args, context, info }) => {
        const options = await runBefore(
          hook.list.before,
          { findOptions, args, context, info },
          findOptions
        )
        options.where = isEmptyWhere(options.where)
          ? scope.where(context)
          : { [Op.and]: [options.where, scope.where(context)] }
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
          args.webhook
        )
        // The scope of a webhook always comes from the request, never from its input.
        args.webhook = {
          ...attributes,
          securityMetadata: scope.metadata(context),
        }
        return args.webhook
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
      subscriptionFilter: subscriptionFilter('webhookCreated'),
    },
    update: {
      beforeUpdateFetch: async ({ source, args, context, info }) => {
        const attributes = await runBefore(
          hook.update.before,
          { source, args, context, info },
          args.webhook
        )
        // The scope of a webhook never changes through its input.
        const { securityMetadata, ...data } = attributes
        args.webhook = data
        await scope.getWebhook(context, data.id)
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
      subscriptionFilter: subscriptionFilter('webhookUpdated'),
    },
    delete: {
      beforeDeleteFetch: async ({ where, source, args, context, info }) => {
        const hookWhere = await runBefore(
          hook.delete.before,
          { where, source, args, context, info },
          where
        )
        return { [Op.and]: [hookWhere, scope.where(context)] } as any
      },
      afterDelete: async ({ deletedEntity, source, args, context, info }) => {
        await runAfter(hook.delete.after, {
          deletedEntity,
          source,
          args,
          context,
          info,
        })

        await models.header.destroy({
          where: { webhookId: deletedEntity.id },
        })

        await models.eventType.destroy({
          where: { webhookId: deletedEntity.id },
        })

        return deletedEntity
      },
      subscriptionFilter: subscriptionFilter('webhookDeleted'),
    },
  }
}
