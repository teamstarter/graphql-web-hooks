import { Event } from './types';
/**
 * Sends an event to the webhooks of the scope of the context.
 * Prefer createWebhookService().deliver, which signs, records and retries
 * each delivery.
 */
export default function getCallWebhook(getMetadataFromContext: any): ({ eventType, context, data }: Event) => Promise<void>;
