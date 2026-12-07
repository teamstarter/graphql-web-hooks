import type {
  InAndOutTypes,
  SequelizeModels,
} from '@teamstarter/graphql-sequelize-generator/src/types/types'
import {
  GraphQLInputObjectType,
  GraphQLInt,
  GraphQLList,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLString,
} from 'graphql'
import { argsToFindOptions, JSONType } from 'graphql-sequelize'
import { rotateSecret } from '../secret'
import { UrlOptions, validateWebhookUrl } from '../url'
import { WebhookService } from '../webhookService'
import { withoutSystemFields } from './guards'
import { getModelHooks, runAfter, runBefore } from './hooks'
import { notFound, Scope } from './scope'

// The JSON scalar of graphql-sequelize (SequelizeJSON), already in the schema:
// a second JSON scalar could clash with one of the host's custom mutations.
const JSONScalar: any = (JSONType as any).default || JSONType

/** At most this many deliveries are sent again by one webhookDeliveriesResend. */
export const MAX_BULK_RESEND = 100

type MutationParams = {
  types: InAndOutTypes
  models: SequelizeModels
  scope: Scope
  hooks: unknown
  service: WebhookService
  urlOptions: UrlOptions
}

const defined = (attributes: any, keys: string[]) =>
  keys.reduce((acc: any, key) => {
    if (attributes[key] !== undefined) {
      acc[key] = attributes[key]
    }
    return acc
  }, {})

/** Mutations of the webhook model, for the settings page of the host. */
export function webhookMutations({
  types,
  models,
  scope,
  hooks,
  service,
  urlOptions,
}: MutationParams) {
  const webhookType = types.outputTypes.webhook
  const deliveryType = types.outputTypes.webhookDelivery
  const hook = getModelHooks(hooks, 'webhook')

  const headerInput = new GraphQLInputObjectType({
    name: 'webhookSaveHeaderInput',
    fields: {
      id: {
        type: GraphQLInt,
        description:
          'Id of an existing header. Without it, a header is created.',
      },
      key: { type: new GraphQLNonNull(GraphQLString) },
      value: {
        type: GraphQLString,
        description:
          'Required for a new header. For an existing one, leave it empty to keep the current value.',
      },
    },
  })

  const saveInput = new GraphQLInputObjectType({
    name: 'webhookSaveInput',
    fields: {
      id: {
        type: GraphQLInt,
        description:
          'Id of the webhook to change. Without it, a webhook is created.',
      },
      name: { type: GraphQLString },
      url: {
        type: GraphQLString,
        description: 'Required for a new webhook.',
      },
      headers: {
        type: new GraphQLList(new GraphQLNonNull(headerInput)),
        description:
          'Every header of the webhook: the others are deleted. Leave it empty to keep the headers as they are.',
      },
      eventTypes: {
        type: new GraphQLList(new GraphQLNonNull(GraphQLString)),
        description:
          'Every event type the webhook receives: the others are removed. Leave it empty to keep them as they are.',
      },
    },
  })

  const saveResult = new GraphQLObjectType({
    name: 'webhookSaveResult',
    fields: {
      webhook: { type: new GraphQLNonNull(webhookType) },
      secret: {
        type: GraphQLString,
        description:
          'The signing secret, only when the webhook was just created. It cannot be read again: rotate it to get a new one.',
      },
    },
  })

  const secretResult = new GraphQLObjectType({
    name: 'webhookSecret',
    fields: {
      webhook: { type: new GraphQLNonNull(webhookType) },
      secret: {
        type: new GraphQLNonNull(GraphQLString),
        description:
          'The new signing secret. The previous one still signs the deliveries until webhook.previousSecretExpiresAt.',
      },
    },
  })

  async function saveHeaders(webhook: any, headers: any[], transaction: any) {
    const Header = models.header
    const existing = await Header.findAll({
      where: { webhookId: webhook.id },
      transaction,
    })
    const byId = new Map(existing.map((header: any) => [header.id, header]))
    const kept = new Set<number>()
    for (const header of headers) {
      if (header.id !== undefined && header.id !== null) {
        const current: any = byId.get(header.id)
        if (!current) {
          throw notFound('header')
        }
        kept.add(current.id)
        await current.update(
          {
            key: header.key,
            ...(header.value !== undefined && header.value !== null
              ? { value: header.value }
              : {}),
          },
          { transaction }
        )
      } else {
        if (header.value === undefined || header.value === null) {
          throw new Error(`The new header ${header.key} needs a value.`)
        }
        await Header.create(
          { key: header.key, value: header.value, webhookId: webhook.id },
          { transaction }
        )
      }
    }
    for (const header of existing) {
      if (!kept.has(header.id)) {
        await header.destroy({ transaction })
      }
    }
  }

  async function saveEventTypes(
    webhook: any,
    eventTypes: string[],
    transaction: any
  ) {
    const EventType = models.eventType
    const wanted = Array.from(new Set(eventTypes))
    const existing = await EventType.findAll({
      where: { webhookId: webhook.id },
      transaction,
    })
    for (const eventType of existing) {
      if (!wanted.includes(eventType.type)) {
        await eventType.destroy({ transaction })
      }
    }
    const present = existing.map((eventType: any) => eventType.type)
    for (const type of wanted) {
      if (!present.includes(type)) {
        await EventType.create({ type, webhookId: webhook.id }, { transaction })
      }
    }
  }

  return {
    webhookSave: {
      type: saveResult,
      description:
        'Creates or changes a webhook with its headers and event types, in one transaction.',
      args: { webhook: { type: new GraphQLNonNull(saveInput) } },
      resolve: async (source: any, args: any, context: any, info: any) => {
        const input = args.webhook
        const isCreation = input.id === undefined || input.id === null
        let attributes: any = defined(input, ['id', 'name', 'url'])
        attributes = await runBefore(
          isCreation ? hook.create.before : hook.update.before,
          { source, args: { ...args, webhook: attributes }, context, info },
          attributes
        )
        attributes = withoutSystemFields(attributes)
        if (isCreation && !attributes.url) {
          throw new Error('The URL of the webhook is required.')
        }
        if (attributes.url !== undefined && attributes.url !== null) {
          await validateWebhookUrl(attributes.url, urlOptions)
        }

        let secret: string | null = null
        let previousPropertiesSnapshot: any = null
        const webhook = await models.sequelize.transaction(
          async (transaction: any) => {
            let saved: any
            if (isCreation) {
              saved = await models.webhook.create(
                {
                  ...defined(attributes, ['name', 'url']),
                  securityMetadata: scope.metadata(context),
                },
                { transaction }
              )
              secret = saved.getDataValue('secret')
            } else {
              saved = await scope.getWebhook(context, input.id, { transaction })
              previousPropertiesSnapshot = { ...saved.get({ plain: true }) }
              await saved.update(defined(attributes, ['name', 'url']), {
                transaction,
              })
            }
            if (input.headers) {
              await saveHeaders(saved, input.headers, transaction)
            }
            if (input.eventTypes) {
              await saveEventTypes(saved, input.eventTypes, transaction)
            }
            return saved
          }
        )

        if (isCreation) {
          await runAfter(hook.create.after, {
            createdEntity: webhook,
            source,
            args,
            context,
            info,
          })
        } else {
          await runAfter(hook.update.after, {
            updatedEntity: webhook,
            previousPropertiesSnapshot,
            source,
            args,
            context,
            info,
          })
        }
        return { webhook, secret }
      },
    },

    webhookSendTest: {
      type: deliveryType,
      description:
        'Sends an event to this webhook only, right now and without retry. The delivery is marked isTest and does not change the state of the webhook.',
      args: {
        webhookId: { type: new GraphQLNonNull(GraphQLInt) },
        eventType: { type: new GraphQLNonNull(GraphQLString) },
        data: { type: JSONScalar },
      },
      resolve: async (source: any, args: any, context: any) => {
        const webhook = await scope.getWebhook(context, args.webhookId)
        return service.sendTest(webhook, {
          eventType: args.eventType,
          data: args.data === undefined ? null : args.data,
        })
      },
    },

    webhookSecretRotate: {
      type: secretResult,
      description:
        'Gives the webhook a new signing secret. The previous one keeps signing the deliveries for 24 hours.',
      args: { id: { type: new GraphQLNonNull(GraphQLInt) } },
      resolve: async (source: any, args: any, context: any) => {
        const webhook = await scope.getWebhook(context, args.id)
        const secret = await rotateSecret(webhook)
        return { webhook, secret }
      },
    },

    webhookPause: {
      type: webhookType,
      description:
        'Pauses the webhook: it receives nothing until it is resumed.',
      args: { id: { type: new GraphQLNonNull(GraphQLInt) } },
      resolve: async (source: any, args: any, context: any) => {
        const webhook = await scope.getWebhook(context, args.id)
        if (webhook.state !== 'paused') {
          await webhook.update({ state: 'paused', pausedAt: new Date() })
        }
        return webhook
      },
    },

    webhookResume: {
      type: webhookType,
      description:
        'Resumes a paused webhook: it is active again, with its failure count back to 0.',
      args: { id: { type: new GraphQLNonNull(GraphQLInt) } },
      resolve: async (source: any, args: any, context: any) => {
        const webhook = await scope.getWebhook(context, args.id)
        await webhook.update({
          state: 'active',
          pausedAt: null,
          consecutiveFailures: 0,
        })
        return webhook
      },
    },
  }
}

/** Mutations of the webhookDelivery model. */
export function deliveryMutations({
  types,
  models,
  scope,
  service,
}: MutationParams) {
  const deliveryType = types.outputTypes.webhookDelivery
  const Delivery = models.webhookDelivery

  return {
    webhookDeliveryResend: {
      type: deliveryType,
      description:
        'Sends the same body again to the same webhook, as a new delivery. Refused while the webhook is paused.',
      args: { id: { type: new GraphQLNonNull(GraphQLInt) } },
      resolve: async (source: any, args: any, context: any) => {
        const delivery = await Delivery.findOne({
          where: await scope.restrictToScope({ id: args.id }, context),
        })
        if (!delivery) {
          throw notFound('webhookDelivery')
        }
        return service.resendDelivery(delivery)
      },
    },

    webhookDeliveriesResend: {
      type: new GraphQLList(deliveryType),
      description: `Sends again the deliveries that match the where (at most ${MAX_BULK_RESEND}, oldest first), each as a new delivery. The deliveries of paused webhooks are skipped.`,
      args: {
        where: { type: new GraphQLNonNull(JSONScalar) },
        limit: { type: GraphQLInt },
      },
      resolve: async (source: any, args: any, context: any) => {
        const { where } = (argsToFindOptions as any).default(
          { where: args.where },
          Object.keys(Delivery.getAttributes())
        )
        const limit = Math.min(
          args.limit && args.limit > 0 ? args.limit : MAX_BULK_RESEND,
          MAX_BULK_RESEND
        )
        const deliveries = await Delivery.findAll({
          where: await scope.restrictToScope(where, context),
          order: [
            ['createdAt', 'ASC'],
            ['id', 'ASC'],
          ],
          limit,
        })
        const pausedIds = new Set(
          (
            await models.webhook.findAll({
              where: {
                id: deliveries.map((delivery: any) => delivery.webhookId),
                state: 'paused',
              },
              attributes: ['id'],
            })
          ).map((webhook: any) => webhook.id)
        )
        return Promise.all(
          deliveries
            .filter((delivery: any) => !pausedIds.has(delivery.webhookId))
            .map((delivery: any) => service.resendDelivery(delivery))
        )
      },
    },
  }
}
