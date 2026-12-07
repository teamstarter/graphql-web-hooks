/** `active`: deliveries succeed. `failing`: the last delivery failed after
 * its retries. `paused`: the webhook receives nothing until it is resumed. */
export declare const WEBHOOK_STATES: string[];
export default function Webhook(sequelize: any, DataTypes: any): any;
