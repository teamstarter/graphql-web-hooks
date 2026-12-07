/** `pending`: waiting for its first send or a retry. `succeeded`: a 2xx
 * response. `failed`: no 2xx response after the last retry. */
export declare const DELIVERY_STATUSES: string[];
/**
 * One delivery of an event to a webhook. Its retries update the same row, so
 * the receiver gets the same delivery id on each attempt.
 */
export default function WebhookDelivery(sequelize: any, DataTypes: any): any;
