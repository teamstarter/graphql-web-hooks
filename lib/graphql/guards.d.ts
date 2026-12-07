/** Attributes of a webhook the library manages: never taken from an input. */
export declare const WEBHOOK_SYSTEM_FIELDS: string[];
/** The attributes without the fields the library manages. */
export declare function withoutSystemFields(attributes: any): any;
/**
 * Refuses a list whose `where` or `order` uses a field that cannot be read
 * (a secret, a masked header value): filtering on it would reveal it.
 */
export declare function refuseHiddenFields(modelName: string, args: any, paths: string[]): void;
/** A header value as it is read when maskHeaderValues is on: `••••` and its last 4 characters. */
export declare function maskValue(value: unknown): string | null | undefined;
