import getModels from './models'
import { Event } from './types'

/**
 * Whether the scope of the context has a webhook subscribed to the event (or
 * to `all`). Prefer createWebhookService().hasWebhookForEventType, which uses
 * the same rule as deliver.
 */
export default function getHasWebhookForEventType(getMetadataFromContext: any) {
  return async function hasWebhookForEventType({ eventType, context }: Event) {
    const models = getModels({ dbConfig: {} })
    const metadata = await getMetadataFromContext(context)
    const webhooks = await models.webhook.findAll({
      where: {
        // No metadata reaches no webhook.
        securityMetadata: metadata === undefined ? null : metadata,
      },
      include: [
        {
          model: models.eventType,
          as: 'eventTypes',
          required: true,
          where: { type: [eventType, 'all'] },
        },
      ],
    })

    return webhooks.length > 0
  }
}
