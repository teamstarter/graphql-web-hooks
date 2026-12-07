import type {
  InAndOutTypes,
  ModelDeclarationType,
  SequelizeModels,
} from '@teamstarter/graphql-sequelize-generator/src/types/types'
import { Op } from 'sequelize'
import { UrlOptions, validateWebhookUrl } from '../url'
import { refuseHiddenFields, withoutSystemFields } from './guards'
import { getModelHooks, runAfter, runBefore } from './hooks'
import { Scope } from './scope'

export type WebhookDeclarationOptions = {
  urlOptions?: UrlOptions
  maskHeaderValues?: boolean
  additionalMutations?: Record<string, any>
}

const isEmptyWhere = (where: any) =>
  !where ||
  (Object.keys(where).length === 0 &&
    Object.getOwnPropertySymbols(where).length === 0)

export default function WebhookConfiguration(
  graphqlTypes: InAndOutTypes,
  models: SequelizeModels,
  scope: Scope,
  hooks: unknown,
  {
    urlOptions = {},
    maskHeaderValues = false,
    additionalMutations,
  }: WebhookDeclarationOptions = {}
): ModelDeclarationType<any> {
  const hook = getModelHooks(hooks, 'webhook')
  // Fields that cannot be read, so cannot be used to filter or sort either.
  const hiddenPaths = [
    'secret',
    'previousSecret',
    ...(maskHeaderValues ? ['headers.value'] : []),
  ]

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
    // The signing secrets are only returned by webhookSave and webhookSecretRotate.
    excludeFields: ['secret', 'previousSecret'],
    ...(additionalMutations ? { additionalMutations } : {}),
    list: {
      beforeList: async ({ findOptions, args, context, info }) => {
        refuseHiddenFields('webhook', args, hiddenPaths)
        const options = await runBefore(
          hook.list.before,
          { findOptions, args, context, info },
          findOptions
        )
        const scopeWhere = await scope.where(context)
        options.where = isEmptyWhere(options.where)
          ? scopeWhere
          : { [Op.and]: [options.where, scopeWhere] }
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
        // The scope and the state of a webhook never come from its input.
        args.webhook = {
          ...withoutSystemFields(attributes),
          securityMetadata: await scope.metadata(context),
        }
        await validateWebhookUrl(args.webhook.url, urlOptions)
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
        // The scope and the state of a webhook never change through its input.
        const data = withoutSystemFields(attributes)
        args.webhook = data
        await scope.getWebhook(context, data.id)
        if (data.url !== undefined && data.url !== null) {
          await validateWebhookUrl(data.url, urlOptions)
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
      subscriptionFilter: subscriptionFilter('webhookUpdated'),
    },
    delete: {
      beforeDeleteFetch: async ({ where, source, args, context, info }) => {
        const hookWhere = await runBefore(
          hook.delete.before,
          { where, source, args, context, info },
          where
        )
        return { [Op.and]: [hookWhere, await scope.where(context)] } as any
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
