"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.maskValue = exports.refuseHiddenFields = exports.withoutSystemFields = exports.WEBHOOK_SYSTEM_FIELDS = void 0;
/** Attributes of a webhook the library manages: never taken from an input. */
exports.WEBHOOK_SYSTEM_FIELDS = [
    'securityMetadata',
    'state',
    'secret',
    'previousSecret',
    'previousSecretExpiresAt',
    'consecutiveFailures',
    'pausedAt',
];
/** The attributes without the fields the library manages. */
function withoutSystemFields(attributes) {
    if (!attributes || typeof attributes !== 'object') {
        return attributes;
    }
    const result = { ...attributes };
    for (const field of exports.WEBHOOK_SYSTEM_FIELDS) {
        delete result[field];
    }
    return result;
}
exports.withoutSystemFields = withoutSystemFields;
const normalizePath = (key) => key.replace(/^\$|\$$/g, '');
function whereMentions(where, paths) {
    if (Array.isArray(where)) {
        for (const item of where) {
            const found = whereMentions(item, paths);
            if (found) {
                return found;
            }
        }
        return null;
    }
    if (!where || typeof where !== 'object') {
        return null;
    }
    for (const key of Object.keys(where)) {
        if (paths.includes(normalizePath(key))) {
            return normalizePath(key);
        }
        const found = whereMentions(where[key], paths);
        if (found) {
            return found;
        }
    }
    for (const symbol of Object.getOwnPropertySymbols(where)) {
        const found = whereMentions(where[symbol], paths);
        if (found) {
            return found;
        }
    }
    return null;
}
function orderMentions(order, paths) {
    if (typeof order !== 'string') {
        return null;
    }
    for (const part of order.split(',')) {
        const path = part
            .trim()
            .replace(/^reverse:/, '')
            .trim();
        if (paths.includes(path)) {
            return path;
        }
    }
    return null;
}
/**
 * Refuses a list whose `where` or `order` uses a field that cannot be read
 * (a secret, a masked header value): filtering on it would reveal it.
 */
function refuseHiddenFields(modelName, args, paths) {
    if (!paths.length || !args) {
        return;
    }
    const found = whereMentions(args.where, paths) || orderMentions(args.order, paths);
    if (found) {
        throw new Error(`${modelName} cannot be filtered or sorted by ${found}.`);
    }
}
exports.refuseHiddenFields = refuseHiddenFields;
/** A header value as it is read when maskHeaderValues is on: `••••` and its last 4 characters. */
function maskValue(value) {
    if (value === null || value === undefined) {
        return value;
    }
    const text = String(value);
    return text.length > 4 ? `••••${text.slice(-4)}` : '••••';
}
exports.maskValue = maskValue;
