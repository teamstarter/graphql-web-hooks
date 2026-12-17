import { UrlOptions } from './url';
export type WebhookServiceOptions = UrlOptions & {
    /**
     * Which webhooks receive the events of a context: the securityMetadata of
     * the webhooks to reach, or a list of them. For example
     * `[{ organizationId }, { organizationId: null }]` reaches the webhooks of
     * the organization and the global ones. `null` or `[]` reaches nothing.
     * The same rule is used by hasWebhookForEventType and deliver.
     */
    getScopeFromContext: (context: any) => any;
    /** Prefix of the headers the library adds. Default `X-Webhook`. */
    headerPrefix?: string;
    /** Deadline of one send, in ms. Default 10 000. */
    timeoutMs?: number;
    /** Delays before each retry, in ms. Default 1 min, 10 min, 1 h. */
    retryDelaysMs?: number[];
    /** A webhook is paused after this many deliveries failed in a row. Default 10. */
    pauseAfterFailures?: number;
    /** Called once when a webhook is paused after its failures. */
    onWebhookPaused?: (params: {
        webhook: any;
        lastDelivery: any;
    }) => Promise<void> | void;
    /** Optional: the database, when the models are not loaded yet. */
    dbConfig?: any;
    sequelizeInstance?: any;
};
/** One attempt of a delivery, as kept in its `attempts` column. */
export type DeliveryAttempt = {
    /** 1 for the first send, 2 for the first retry... */
    attempt: number;
    /** When the attempt started, as an ISO 8601 string. */
    at: string;
    responseStatus: number | null;
    durationMs: number | null;
    error: string | null;
};
export type DeliveryResult = {
    webhookId: number;
    deliveryId: number;
    status: 'pending' | 'succeeded' | 'failed';
    succeeded: boolean;
    responseStatus: number | null;
    durationMs: number | null;
    error: string | null;
    attempt: number;
    nextAttemptAt: Date | null;
    /** Every attempt of the delivery so far, oldest first. */
    attempts: DeliveryAttempt[];
};
export declare const DEFAULT_RETRY_DELAYS_MS: number[];
/**
 * Sends the events of the host to its webhooks: one delivery row per webhook,
 * signed, with retries and a pause after repeated failures.
 */
export default function createWebhookService(options: WebhookServiceOptions): {
    options: {
        headerPrefix: string;
        timeoutMs: number;
        retryDelaysMs: number[];
        pauseAfterFailures: number;
        requireHttps: boolean;
        blockPrivateAddresses: boolean;
        /**
         * Which webhooks receive the events of a context: the securityMetadata of
         * the webhooks to reach, or a list of them. For example
         * `[{ organizationId }, { organizationId: null }]` reaches the webhooks of
         * the organization and the global ones. `null` or `[]` reaches nothing.
         * The same rule is used by hasWebhookForEventType and deliver.
         */
        getScopeFromContext: (context: any) => any;
        /** Called once when a webhook is paused after its failures. */
        onWebhookPaused?: ((params: {
            webhook: any;
            lastDelivery: any;
        }) => void | Promise<void>) | undefined;
        /** Optional: the database, when the models are not loaded yet. */
        dbConfig?: any;
        sequelizeInstance?: any;
    };
    hasWebhookForEventType: ({ eventType, context, }: {
        eventType: string;
        context: any;
    }) => Promise<boolean>;
    deliver: ({ eventType, context, data, }: {
        eventType: string;
        context: any;
        data: any;
    }) => Promise<DeliveryResult[]>;
    retryDueDeliveries: ({ now, limit, }?: {
        now?: Date | undefined;
        limit?: number | undefined;
    }) => Promise<DeliveryResult[]>;
    sendTest: (webhook: any, { eventType, data }: {
        eventType: string;
        data: any;
    }) => Promise<any>;
    resendDelivery: (delivery: any) => Promise<any>;
};
export type WebhookService = ReturnType<typeof createWebhookService>;
