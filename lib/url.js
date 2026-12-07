"use strict";
var __extends = (this && this.__extends) || (function () {
    var extendStatics = function (d, b) {
        extendStatics = Object.setPrototypeOf ||
            ({ __proto__: [] } instanceof Array && function (d, b) { d.__proto__ = b; }) ||
            function (d, b) { for (var p in b) if (Object.prototype.hasOwnProperty.call(b, p)) d[p] = b[p]; };
        return extendStatics(d, b);
    };
    return function (d, b) {
        if (typeof b !== "function" && b !== null)
            throw new TypeError("Class extends value " + String(b) + " is not a constructor or null");
        extendStatics(d, b);
        function __() { this.constructor = d; }
        d.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
    };
})();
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
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g;
    return g = { next: verb(0), "throw": verb(1), "return": verb(2) }, typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
exports.__esModule = true;
exports.validateWebhookUrl = exports.safeLookup = exports.hostnameOf = exports.isBlockedAddress = exports.WebhookUrlError = void 0;
var dns_1 = __importDefault(require("dns"));
var net_1 = __importDefault(require("net"));
/** An error the host can show as is: the URL of the webhook is refused. */
var WebhookUrlError = /** @class */ (function (_super) {
    __extends(WebhookUrlError, _super);
    function WebhookUrlError(message, code) {
        var _this = _super.call(this, message) || this;
        _this.name = 'WebhookUrlError';
        _this.code = code;
        // Keeps `instanceof` working when compiled to ES5.
        Object.setPrototypeOf(_this, WebhookUrlError.prototype);
        return _this;
    }
    return WebhookUrlError;
}(Error));
exports.WebhookUrlError = WebhookUrlError;
var blockList = new net_1["default"].BlockList();
// IPv4: "this network", private, loopback, link-local (and cloud metadata).
blockList.addSubnet('0.0.0.0', 8, 'ipv4');
blockList.addSubnet('10.0.0.0', 8, 'ipv4');
blockList.addSubnet('127.0.0.0', 8, 'ipv4');
blockList.addSubnet('169.254.0.0', 16, 'ipv4');
blockList.addSubnet('172.16.0.0', 12, 'ipv4');
blockList.addSubnet('192.168.0.0', 16, 'ipv4');
// IPv6: unspecified, loopback, unique local (includes fd00:ec2::254), link-local.
blockList.addAddress('::', 'ipv6');
blockList.addAddress('::1', 'ipv6');
blockList.addSubnet('fc00::', 7, 'ipv6');
blockList.addSubnet('fe80::', 10, 'ipv6');
/** The 8 groups of an IPv6 address, as numbers. */
function ipv6Groups(address) {
    var text = address.toLowerCase().split('%')[0];
    // A trailing dotted IPv4 (::ffff:127.0.0.1) becomes two groups.
    var dotted = text.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (dotted) {
        var _a = dotted.slice(1).map(Number), a = _a[0], b = _a[1], c = _a[2], d = _a[3];
        text =
            text.slice(0, -dotted[0].length) +
                ((a << 8) | b).toString(16) +
                ':' +
                ((c << 8) | d).toString(16);
    }
    var _b = text.split('::'), head = _b[0], tail = _b[1];
    var headGroups = head ? head.split(':') : [];
    var tailGroups = tail !== undefined && tail ? tail.split(':') : [];
    var missing = tail === undefined ? 0 : 8 - headGroups.length - tailGroups.length;
    var groups = __spreadArray(__spreadArray(__spreadArray([], headGroups, true), new Array(missing).fill('0'), true), tailGroups, true).map(function (group) { return parseInt(group, 16); });
    return groups.length === 8 && groups.every(function (g) { return g >= 0 && g <= 0xffff; })
        ? groups
        : null;
}
/**
 * Whether a webhook may not reach this IP address. Anything that is not an IP
 * address is refused.
 */
function isBlockedAddress(address) {
    var family = net_1["default"].isIP(address);
    if (family === 4) {
        return blockList.check(address, 'ipv4');
    }
    if (family === 6) {
        var groups = ipv6Groups(address);
        if (!groups) {
            return true;
        }
        // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible (::a.b.c.d) addresses.
        if (groups.slice(0, 5).every(function (g) { return g === 0; }) &&
            (groups[5] === 0xffff || (groups[5] === 0 && groups[6] !== 0))) {
            var ipv4 = [
                groups[6] >> 8,
                groups[6] & 0xff,
                groups[7] >> 8,
                groups[7] & 0xff,
            ].join('.');
            return blockList.check(ipv4, 'ipv4');
        }
        return blockList.check(address.split('%')[0], 'ipv6');
    }
    return true;
}
exports.isBlockedAddress = isBlockedAddress;
function blockedAddressError(hostname, address) {
    return new WebhookUrlError("The URL of the webhook points to a private address (".concat(hostname, " is ").concat(address, ")."), 'GWH_BLOCKED_ADDRESS');
}
/** The host name of a URL, without the brackets of an IPv6 address. */
function hostnameOf(url) {
    return url.hostname.replace(/^\[(.*)\]$/, '$1');
}
exports.hostnameOf = hostnameOf;
/**
 * A `lookup` for http.request that refuses private addresses at connection
 * time: the address checked is the one the socket connects to, so a DNS
 * answer cannot change between the check and the connection.
 */
function safeLookup(hostname, options, callback) {
    var lookupOptions = typeof options === 'object' && options ? options : {};
    dns_1["default"].lookup(hostname, __assign(__assign({}, lookupOptions), { all: true }), function (error, addresses) {
        if (error) {
            callback(error);
            return;
        }
        var list = addresses;
        var blocked = list.find(function (entry) { return isBlockedAddress(entry.address); });
        if (blocked) {
            callback(blockedAddressError(hostname, blocked.address));
            return;
        }
        if (list.length === 0) {
            callback(new WebhookUrlError("The host of the webhook URL cannot be resolved (".concat(hostname, ")."), 'GWH_UNRESOLVED_HOST'));
            return;
        }
        if (lookupOptions.all) {
            callback(null, list);
            return;
        }
        callback(null, list[0].address, list[0].family);
    });
}
exports.safeLookup = safeLookup;
/**
 * Parses and checks a webhook URL against the options. Without options, the
 * URL is only parsed when it is sent (the behaviour of the versions before 4.2).
 * Resolves the host name when `blockPrivateAddresses` is on.
 */
function validateWebhookUrl(url, _a) {
    var _b = _a === void 0 ? {} : _a, _c = _b.requireHttps, requireHttps = _c === void 0 ? false : _c, _d = _b.blockPrivateAddresses, blockPrivateAddresses = _d === void 0 ? false : _d;
    return __awaiter(this, void 0, void 0, function () {
        var parsed, hostname_1;
        return __generator(this, function (_e) {
            switch (_e.label) {
                case 0:
                    if (!requireHttps && !blockPrivateAddresses) {
                        return [2 /*return*/, null];
                    }
                    try {
                        parsed = new URL(url);
                    }
                    catch (e) {
                        throw new WebhookUrlError('The URL of the webhook is not a valid URL.', 'GWH_INVALID_URL');
                    }
                    if (requireHttps && parsed.protocol !== 'https:') {
                        throw new WebhookUrlError('The URL of the webhook must start with https://.', 'GWH_HTTPS_REQUIRED');
                    }
                    if (!['http:', 'https:'].includes(parsed.protocol)) {
                        throw new WebhookUrlError('The URL of the webhook must start with https:// or http://.', 'GWH_INVALID_URL');
                    }
                    if (!blockPrivateAddresses) return [3 /*break*/, 3];
                    hostname_1 = hostnameOf(parsed);
                    if (!net_1["default"].isIP(hostname_1)) return [3 /*break*/, 1];
                    if (isBlockedAddress(hostname_1)) {
                        throw blockedAddressError(hostname_1, hostname_1);
                    }
                    return [3 /*break*/, 3];
                case 1: return [4 /*yield*/, new Promise(function (resolve, reject) {
                        return safeLookup(hostname_1, { all: true }, function (error) {
                            if (error && !(error instanceof WebhookUrlError)) {
                                reject(new WebhookUrlError("The host of the webhook URL cannot be resolved (".concat(hostname_1, ")."), 'GWH_UNRESOLVED_HOST'));
                                return;
                            }
                            error ? reject(error) : resolve();
                        });
                    })];
                case 2:
                    _e.sent();
                    _e.label = 3;
                case 3: return [2 /*return*/, parsed];
            }
        });
    });
}
exports.validateWebhookUrl = validateWebhookUrl;
