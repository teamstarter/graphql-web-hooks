"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
exports.__esModule = true;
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
    var result = __assign({}, attributes);
    for (var _i = 0, WEBHOOK_SYSTEM_FIELDS_1 = exports.WEBHOOK_SYSTEM_FIELDS; _i < WEBHOOK_SYSTEM_FIELDS_1.length; _i++) {
        var field = WEBHOOK_SYSTEM_FIELDS_1[_i];
        delete result[field];
    }
    return result;
}
exports.withoutSystemFields = withoutSystemFields;
var normalizePath = function (key) { return key.replace(/^\$|\$$/g, ''); };
function whereMentions(where, paths) {
    if (Array.isArray(where)) {
        for (var _i = 0, where_1 = where; _i < where_1.length; _i++) {
            var item = where_1[_i];
            var found = whereMentions(item, paths);
            if (found) {
                return found;
            }
        }
        return null;
    }
    if (!where || typeof where !== 'object') {
        return null;
    }
    for (var _a = 0, _b = Object.keys(where); _a < _b.length; _a++) {
        var key = _b[_a];
        if (paths.includes(normalizePath(key))) {
            return normalizePath(key);
        }
        var found = whereMentions(where[key], paths);
        if (found) {
            return found;
        }
    }
    for (var _c = 0, _d = Object.getOwnPropertySymbols(where); _c < _d.length; _c++) {
        var symbol = _d[_c];
        var found = whereMentions(where[symbol], paths);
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
    for (var _i = 0, _a = order.split(','); _i < _a.length; _i++) {
        var part = _a[_i];
        var path = part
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
    var found = whereMentions(args.where, paths) || orderMentions(args.order, paths);
    if (found) {
        throw new Error("".concat(modelName, " cannot be filtered or sorted by ").concat(found, "."));
    }
}
exports.refuseHiddenFields = refuseHiddenFields;
/** A header value as it is read when maskHeaderValues is on: `••••` and its last 4 characters. */
function maskValue(value) {
    if (value === null || value === undefined) {
        return value;
    }
    var text = String(value);
    return text.length > 4 ? "\u2022\u2022\u2022\u2022".concat(text.slice(-4)) : '••••';
}
exports.maskValue = maskValue;
