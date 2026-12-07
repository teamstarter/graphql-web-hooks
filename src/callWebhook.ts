import getModels from './models'
import { postRequest } from './tools'
import { Event, Header } from './types'

/**
 * Sends an event to the webhooks of the scope of the context.
 * Prefer createWebhookService().deliver, which signs, records and retries
 * each delivery.
 */
export default function getCallWebhook(getMetadataFromContext: any) {
  return async function callWebhook({ eventType, context, data }: Event) {
    const models = getModels({ dbConfig: {} })
    const metadata = await getMetadataFromContext(context)
    const webhooks = await models.webhook.findAll({
      where: {
        // No metadata reaches no webhook.
        securityMetadata: metadata === undefined ? null : metadata,
      },
      include: [
        { model: models.header, as: 'headers' },
        {
          model: models.eventType,
          as: 'eventTypes',
          required: true,
          where: { type: [eventType, 'all'] },
        },
      ],
    })

    // A webhook in error does not stop the next ones: the first error is
    // thrown once every webhook was called.
    let firstError: Error | null = null
    for (const webhook of webhooks) {
      const headers = webhook.headers || []
      const url = webhook.url
      try {
        await postRequest({
          url,
          data,
          headers: headers.reduce((acc: any, header: Header) => {
            acc[header.key] = header.value
            return acc
          }, {}),
        })
      } catch (e) {
        if (!firstError) {
          firstError = new Error('Error during the request: ' + e)
        }
      }
    }
    if (firstError) {
      throw firstError
    }
  }
}
