import { Event } from './types';
/**
 * Whether the scope of the context has a webhook subscribed to the event (or
 * to `all`). Prefer createWebhookService().hasWebhookForEventType, which uses
 * the same rule as deliver.
 */
export default function getHasWebhookForEventType(getMetadataFromContext: any): ({ eventType, context }: Event) => Promise<boolean>;
