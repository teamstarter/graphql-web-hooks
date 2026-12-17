import { Op } from 'sequelize'
import getModels from './models'
import { sendRequest } from './send'
import { signatureHeaderValue } from './signature'
import { UrlOptions, validateWebhookUrl } from './url'

export type WebhookServiceOptions = UrlOptions & {
  /**
   * Which webhooks receive the events of a context: the securityMetadata of
   * the webhooks to reach, or a list of them. For example
   * `[{ organizationId }, { organizationId: null }]` reaches the webhooks of
   * the organization and the global ones. `null` or `[]` reaches nothing.
   * The same rule is used by hasWebhookForEventType and deliver.
   */
  getScopeFromContext: (context: any) => any
  /** Prefix of the headers the library adds. Default `X-Webhook`. */
  headerPrefix?: string
  /** Deadline of one send, in ms. Default 10 000. */
  timeoutMs?: number
  /** Delays before each retry, in ms. Default 1 min, 10 min, 1 h. */
  retryDelaysMs?: number[]
  /** A webhook is paused after this many deliveries failed in a row. Default 10. */
  pauseAfterFailures?: number
  /** Called once when a webhook is paused after its failures. */
  onWebhookPaused?: (params: {
    webhook: any
    lastDelivery: any
  }) => Promise<void> | void
  /** Optional: the database, when the models are not loaded yet. */
  dbConfig?: any
  sequelizeInstance?: any
}

/** One attempt of a delivery, as kept in its `attempts` column. */
export type DeliveryAttempt = {
  /** 1 for the first send, 2 for the first retry... */
  attempt: number
  /** When the attempt started, as an ISO 8601 string. */
  at: string
  responseStatus: number | null
  durationMs: number | null
  error: string | null
}

export type DeliveryResult = {
  webhookId: number
  deliveryId: number
  status: 'pending' | 'succeeded' | 'failed'
  succeeded: boolean
  responseStatus: number | null
  durationMs: number | null
  error: string | null
  attempt: number
  nextAttemptAt: Date | null
  /** Every attempt of the delivery so far, oldest first. */
  attempts: DeliveryAttempt[]
}

export const DEFAULT_RETRY_DELAYS_MS = [
  60 * 1000,
  10 * 60 * 1000,
  60 * 60 * 1000,
]

/**
 * Sends the events of the host to its webhooks: one delivery row per webhook,
 * signed, with retries and a pause after repeated failures.
 */
export default function createWebhookService(options: WebhookServiceOptions) {
  if (!options || typeof options.getScopeFromContext !== 'function') {
    throw new Error(
      'createWebhookService: getScopeFromContext must be a function that returns the securityMetadata of the webhooks to reach.'
    )
  }
  const config = {
    ...options,
    // An option given as undefined keeps its default.
    headerPrefix: options.headerPrefix ?? 'X-Webhook',
    timeoutMs: options.timeoutMs ?? 10000,
    retryDelaysMs: options.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS,
    pauseAfterFailures: options.pauseAfterFailures ?? 10,
    requireHttps: options.requireHttps ?? false,
    blockPrivateAddresses: options.blockPrivateAddresses ?? false,
  }
  const models = () =>
    getModels({
      dbConfig: config.dbConfig || {},
      sequelizeInstance: config.sequelizeInstance,
    })
  // Lease of a delivery being sent: if the process stops in the middle, the
  // delivery is due again once the lease is over.
  const leaseUntil = (now: Date) =>
    new Date(now.getTime() + config.timeoutMs + 60 * 1000)

  async function targetsWhere(context: any) {
    const scope = await config.getScopeFromContext(context)
    const list = scope === null || scope === undefined ? [] : [].concat(scope)
    if (list.length === 0) {
      return null
    }
    return {
      [Op.or]: list.map((metadata: any) => ({
        securityMetadata: metadata === undefined ? null : metadata,
      })),
    }
  }

  /** The webhooks that receive this event in this context (paused ones excluded). */
  async function findTargets({
    eventType,
    context,
  }: {
    eventType: string
    context: any
  }) {
    const where = await targetsWhere(context)
    if (!where) {
      return []
    }
    return models().webhook.findAll({
      where: { [Op.and]: [where, { state: { [Op.ne]: 'paused' } }] },
      include: [
        {
          model: models().eventType,
          as: 'eventTypes',
          required: true,
          attributes: [],
          where: { type: [eventType, 'all'] },
        },
      ],
      order: [['id', 'ASC']],
    })
  }

  async function hasWebhookForEventType({
    eventType,
    context,
  }: {
    eventType: string
    context: any
  }) {
    return (await findTargets({ eventType, context })).length > 0
  }

  function signingSecrets(webhook: any, now: Date) {
    const secrets: string[] = []
    const secret = webhook.getDataValue('secret')
    if (secret) {
      secrets.push(secret)
    }
    const previous = webhook.getDataValue('previousSecret')
    const expiresAt = webhook.getDataValue('previousSecretExpiresAt')
    if (
      previous &&
      expiresAt &&
      new Date(expiresAt).getTime() > now.getTime()
    ) {
      secrets.push(previous)
    }
    return secrets
  }

  async function send(webhook: any, delivery: any) {
    const now = new Date()
    try {
      await validateWebhookUrl(webhook.url, config)
    } catch (error: any) {
      return {
        status: null,
        body: null,
        durationMs: 0,
        error: error.message,
        succeeded: false,
      }
    }

    const customHeaders = await models().header.findAll({
      where: { webhookId: webhook.id },
      order: [['id', 'ASC']],
    })
    const body = JSON.stringify(
      delivery.payload === undefined ? null : delivery.payload
    )
    const timestamp = String(Math.floor(now.getTime() / 1000))
    const prefix = config.headerPrefix
    const headers: Record<string, string> = {}
    for (const header of customHeaders) {
      headers[header.getDataValue('key')] = header.getDataValue('value')
    }
    // The headers of the library come last: a custom header cannot replace them.
    for (const name of Object.keys(headers)) {
      if (
        name.toLowerCase() === 'content-type' ||
        name.toLowerCase().startsWith(`${prefix.toLowerCase()}-`)
      ) {
        delete headers[name]
      }
    }
    headers['Content-Type'] = 'application/json'
    headers[`${prefix}-Event`] = delivery.eventType
    headers[`${prefix}-Delivery`] = String(delivery.id)
    headers[`${prefix}-Timestamp`] = timestamp
    const secrets = signingSecrets(webhook, now)
    if (secrets.length) {
      headers[`${prefix}-Signature`] = signatureHeaderValue(
        secrets,
        timestamp,
        body
      )
    }

    return sendRequest({
      url: webhook.url,
      body,
      headers,
      timeoutMs: config.timeoutMs,
      blockPrivateAddresses: config.blockPrivateAddresses,
    })
  }

  function toResult(delivery: any): DeliveryResult {
    return {
      webhookId: delivery.webhookId,
      deliveryId: delivery.id,
      status: delivery.status,
      succeeded: delivery.status === 'succeeded',
      responseStatus: delivery.responseStatus,
      durationMs: delivery.durationMs,
      error: delivery.error,
      attempt: delivery.attempt,
      nextAttemptAt: delivery.nextAttemptAt,
      attempts: delivery.attempts,
    }
  }

  /** A delivery ended without a 2xx response, after its last retry. */
  async function recordFinalFailure(webhook: any, delivery: any, now: Date) {
    const Webhook = models().webhook
    await Webhook.increment('consecutiveFailures', {
      where: { id: webhook.id },
    })
    // Read again: the webhook may have been paused, or deleted, meanwhile.
    const current = await Webhook.findByPk(webhook.id)
    if (!current || current.state === 'paused') {
      return
    }
    if (current.consecutiveFailures >= config.pauseAfterFailures) {
      const [paused] = await Webhook.update(
        { state: 'paused', pausedAt: now },
        { where: { id: webhook.id, state: { [Op.ne]: 'paused' } } }
      )
      if (paused && config.onWebhookPaused) {
        const pausedWebhook = (await Webhook.findByPk(webhook.id)) || current
        try {
          await config.onWebhookPaused({
            webhook: pausedWebhook,
            lastDelivery: delivery,
          })
        } catch (error) {
          console.error('[graphql-web-hook] onWebhookPaused failed', error)
        }
      }
      return
    }
    await Webhook.update(
      { state: 'failing' },
      { where: { id: webhook.id, state: 'active' } }
    )
  }

  /**
   * Makes one attempt of a delivery and records its result, in one write:
   * the last result on the row, and the attempt appended to `attempts`.
   * `retry`: when the attempt fails, schedule the next one if any is left.
   */
  async function attempt(
    webhook: any,
    delivery: any,
    { retry, now = new Date() }: { retry: boolean; now?: Date }
  ) {
    const result = await send(webhook, delivery)
    const attemptNumber = delivery.attempt + 1
    const entry: DeliveryAttempt = {
      attempt: attemptNumber,
      at: now.toISOString(),
      responseStatus: result.status,
      durationMs: result.durationMs,
      error: result.error,
    }
    const response = {
      attempt: attemptNumber,
      responseStatus: result.status,
      responseBody: result.body,
      error: result.error,
      durationMs: result.durationMs,
      // A new array, so that Sequelize sees the change.
      attempts: [...delivery.attempts, entry],
    }

    if (result.succeeded) {
      await delivery.update({
        ...response,
        status: 'succeeded',
        nextAttemptAt: null,
      })
      if (!delivery.isTest) {
        await models().webhook.update(
          { consecutiveFailures: 0, state: 'active' },
          { where: { id: webhook.id, state: { [Op.ne]: 'paused' } } }
        )
      }
      return toResult(delivery)
    }

    const delay = config.retryDelaysMs[attemptNumber - 1]
    if (retry && !delivery.isTest && delay !== undefined) {
      await delivery.update({
        ...response,
        status: 'pending',
        nextAttemptAt: new Date(now.getTime() + delay),
      })
      return toResult(delivery)
    }

    await delivery.update({
      ...response,
      status: 'failed',
      nextAttemptAt: null,
    })
    if (!delivery.isTest) {
      await recordFinalFailure(webhook, delivery, now)
    }
    return toResult(delivery)
  }

  async function createDelivery(
    webhook: any,
    {
      eventType,
      payload,
      isTest = false,
      now = new Date(),
    }: { eventType: string; payload: any; isTest?: boolean; now?: Date }
  ) {
    return models().webhookDelivery.create({
      webhookId: webhook.id,
      eventType,
      payload: payload === undefined ? null : payload,
      status: 'pending',
      attempt: 0,
      isTest,
      nextAttemptAt: isTest ? null : leaseUntil(now),
    })
  }

  /**
   * Sends an event to every webhook of the scope of the context that is
   * subscribed to it (or to `all`). Each webhook gets its own delivery and
   * result; a failing webhook does not stop the others. Never throws because
   * of a receiver.
   */
  async function deliver({
    eventType,
    context,
    data,
  }: {
    eventType: string
    context: any
    data: any
  }): Promise<DeliveryResult[]> {
    const webhooks = await findTargets({ eventType, context })
    return Promise.all(
      webhooks.map(async (webhook: any) => {
        const delivery = await createDelivery(webhook, {
          eventType,
          payload: data,
        })
        return attempt(webhook, delivery, { retry: true })
      })
    )
  }

  /**
   * Sends the deliveries whose retry is due. The library has no scheduler:
   * the host calls this from its jobs (every minute, for example).
   * A delivery is claimed before it is sent, so two workers never send it twice.
   */
  async function retryDueDeliveries({
    now = new Date(),
    limit = 100,
  }: { now?: Date; limit?: number } = {}): Promise<DeliveryResult[]> {
    const { webhook: Webhook, webhookDelivery: Delivery } = models()
    const due = await Delivery.findAll({
      where: {
        status: 'pending',
        isTest: false,
        nextAttemptAt: { [Op.lte]: now },
      },
      order: [
        ['nextAttemptAt', 'ASC'],
        ['id', 'ASC'],
      ],
      limit,
    })

    const results = await Promise.all(
      due.map((delivery: any) =>
        retryOne(delivery).catch((error: any) => {
          // One delivery that cannot be recorded does not stop the others: it
          // is due again once its lease is over.
          console.error(
            `[graphql-web-hook] the retry of delivery ${delivery.id} failed`,
            error
          )
          return null
        })
      )
    )
    return results.filter((result): result is DeliveryResult => !!result)

    async function retryOne(delivery: any): Promise<DeliveryResult | null> {
      const [claimed] = await Delivery.update(
        { nextAttemptAt: leaseUntil(now) },
        {
          where: {
            id: delivery.id,
            status: 'pending',
            nextAttemptAt: delivery.nextAttemptAt,
          },
        }
      )
      if (!claimed) {
        return null
      }
      await delivery.reload()
      const webhook = await Webhook.findByPk(delivery.webhookId)
      if (!webhook || webhook.state === 'paused') {
        await delivery.update({
          status: 'failed',
          nextAttemptAt: null,
          error: webhook
            ? 'The webhook is paused.'
            : 'The webhook was deleted.',
        })
        return toResult(delivery)
      }
      return attempt(webhook, delivery, { retry: true, now })
    }
  }

  /**
   * Sends a test event to one webhook, right now and without retry. The
   * delivery is marked `isTest` and does not change the state of the webhook.
   */
  async function sendTest(
    webhook: any,
    { eventType, data }: { eventType: string; data: any }
  ) {
    const delivery = await createDelivery(webhook, {
      eventType,
      payload: data,
      isTest: true,
    })
    await attempt(webhook, delivery, { retry: false })
    return delivery
  }

  /**
   * Sends the same body again, as a new delivery of the same webhook. Refused
   * while the webhook is paused.
   */
  async function resendDelivery(delivery: any) {
    const webhook = await models().webhook.findByPk(delivery.webhookId)
    if (!webhook) {
      throw new Error('webhook not found.')
    }
    if (webhook.state === 'paused') {
      throw new Error('The webhook is paused: resume it to send again.')
    }
    const copy = await createDelivery(webhook, {
      eventType: delivery.eventType,
      payload: delivery.payload,
      isTest: delivery.isTest,
    })
    await attempt(webhook, copy, { retry: !delivery.isTest })
    return copy
  }

  return {
    options: config,
    hasWebhookForEventType,
    deliver,
    retryDueDeliveries,
    sendTest,
    resendDelivery,
  }
}

export type WebhookService = ReturnType<typeof createWebhookService>
