import { Op } from 'sequelize'

// Sequelize where clauses, kept loose: GSG and Sequelize do not share one type for them.
type WhereOptions = any

export type GetMetadataFromContext = (context: any) => any

/**
 * The scope of a request: the webhooks whose `securityMetadata` matches what
 * the host computes from the request context with `getMetadataFromContext`.
 *
 * A webhook is in the scope when its `securityMetadata` holds every key of the
 * computed metadata with the same value (`{ organizationId: 1 }` matches
 * `{ organizationId: 1 }`, `{ organizationId: null }` matches the global
 * webhooks). When the host returns `null` or `undefined`, nothing is in the
 * scope.
 *
 * Every access check of the library (webhook, header, eventType, deliveries)
 * goes through this object, so that they all follow the same rule.
 */
export type Scope = {
  /** The securityMetadata of the request (`null` when the host gives none). */
  metadata(context: any): any
  /** The `where` that selects the webhooks of the scope. */
  where(context: any): WhereOptions
  /** The webhook with this id if it is in the scope, otherwise `null`. */
  findWebhook(
    context: any,
    id: unknown,
    options?: { paranoid?: boolean; transaction?: any }
  ): Promise<any | null>
  /**
   * The webhook with this id if it is in the scope. Throws the error of an
   * unknown id (`webhook not found.`) otherwise.
   */
  getWebhook(
    context: any,
    id: unknown,
    options?: { paranoid?: boolean; transaction?: any }
  ): Promise<any>
  /** The ids of the webhooks of the scope. */
  webhookIds(context: any, options?: { transaction?: any }): Promise<number[]>
  /**
   * Restricts a `where` on a model that has a `webhookId` (header, eventType,
   * webhookDelivery) to the rows whose webhook is in the scope.
   */
  restrictToScope(
    where: WhereOptions | undefined,
    context: any
  ): Promise<WhereOptions>
}

/** The error GraphQL returns for an unknown id, as graphql-sequelize-generator does. */
export function notFound(modelName: string) {
  return new Error(`${modelName} not found.`)
}

function isValidId(id: unknown) {
  return (
    (typeof id === 'number' && Number.isInteger(id)) ||
    (typeof id === 'string' && /^\d+$/.test(id))
  )
}

export default function createScope(
  models: any,
  getMetadataFromContext: GetMetadataFromContext
): Scope {
  const metadata = (context: any) => {
    if (typeof getMetadataFromContext !== 'function') {
      throw new Error(
        'graphql-web-hook: getMetadataFromContext must be a function that returns the securityMetadata of the request.'
      )
    }
    const value = getMetadataFromContext(context)
    // Sequelize refuses `undefined` in a where: no metadata means no webhook.
    return value === undefined ? null : value
  }

  const where = (context: any): WhereOptions => ({
    securityMetadata: metadata(context),
  })

  const findWebhook: Scope['findWebhook'] = async (
    context,
    id,
    options = {}
  ) => {
    if (!isValidId(id)) {
      return null
    }
    return models.webhook.findOne({
      where: { [Op.and]: [{ id }, where(context)] },
      ...options,
    })
  }

  const getWebhook: Scope['getWebhook'] = async (context, id, options) => {
    const webhook = await findWebhook(context, id, options)
    if (!webhook) {
      throw notFound('webhook')
    }
    return webhook
  }

  const webhookIds: Scope['webhookIds'] = async (context, options = {}) => {
    const webhooks = await models.webhook.findAll({
      where: where(context),
      attributes: ['id'],
      ...options,
    })
    return webhooks.map((webhook: any) => webhook.id)
  }

  const restrictToScope: Scope['restrictToScope'] = async (
    currentWhere,
    context
  ) => {
    const scoped = { webhookId: { [Op.in]: await webhookIds(context) } }
    if (!currentWhere) {
      return scoped
    }
    return { [Op.and]: [currentWhere, scoped] }
  }

  return {
    metadata,
    where,
    findWebhook,
    getWebhook,
    webhookIds,
    restrictToScope,
  }
}
