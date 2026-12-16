import getApolloServer from './graphql/getApolloServer'
import getModels from './models'
import getCallWebhook from './callWebhook'
import getNewClient from './getNewClient'
import getStandAloneServer from './getStandAloneServer'
import hasWebhookForEvenType from './hasWebhookForEvenType'
import hasWebhookForEventType from './hasWebhookForEventType'
import createWebhookService, { WebhookServiceOptions } from './webhookService'
import { computeSignature, signatureHeaderValue } from './signature'
import { isBlockedAddress, validateWebhookUrl, WebhookUrlError } from './url'

/**
 * Sends the deliveries whose retry is due, with the options of a webhook
 * service. Same as createWebhookService(options).retryDueDeliveries.
 */
function retryDueDeliveries({
  now,
  limit,
  ...options
}: WebhookServiceOptions & { now?: Date; limit?: number }) {
  return createWebhookService(options).retryDueDeliveries({ now, limit })
}

export {
  getApolloServer,
  getModels,
  getCallWebhook,
  getNewClient,
  getStandAloneServer,
  hasWebhookForEvenType,
  hasWebhookForEventType,
  createWebhookService,
  retryDueDeliveries,
  computeSignature,
  signatureHeaderValue,
  validateWebhookUrl,
  isBlockedAddress,
  WebhookUrlError,
}

export type {
  WebhookService,
  WebhookServiceOptions,
  DeliveryAttempt,
  DeliveryResult,
} from './webhookService'
export type {
  Hooks,
  ModelHooks,
  ActionHooks,
  HookFunction,
} from './graphql/hooks'
export type { GetMetadataFromContext } from './graphql/scope'
export type { UrlOptions } from './url'
