"use strict";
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
exports.__esModule = true;
var models_1 = __importDefault(require("./models"));
var tools_1 = require("./tools");
/**
 * Sends an event to the webhooks of the scope of the context.
 * Prefer createWebhookService().deliver, which signs, records and retries
 * each delivery.
 */
function getCallWebhook(getMetadataFromContext) {
    return function callWebhook(_a) {
        var eventType = _a.eventType, context = _a.context, data = _a.data;
        return __awaiter(this, void 0, void 0, function () {
            var models, webhooks, firstError, _i, webhooks_1, webhook, headers, url, e_1;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        models = (0, models_1["default"])({ dbConfig: {} });
                        return [4 /*yield*/, models.webhook.findAll({
                                where: {
                                    securityMetadata: getMetadataFromContext(context)
                                },
                                include: [
                                    { model: models.header, as: 'headers' },
                                    {
                                        model: models.eventType,
                                        as: 'eventTypes',
                                        required: true,
                                        where: { type: [eventType, 'all'] }
                                    },
                                ]
                            })
                            // A webhook in error does not stop the next ones: the first error is
                            // thrown once every webhook was called.
                        ];
                    case 1:
                        webhooks = _b.sent();
                        firstError = null;
                        _i = 0, webhooks_1 = webhooks;
                        _b.label = 2;
                    case 2:
                        if (!(_i < webhooks_1.length)) return [3 /*break*/, 8];
                        webhook = webhooks_1[_i];
                        return [4 /*yield*/, webhook.getHeaders()];
                    case 3:
                        headers = _b.sent();
                        url = webhook.url;
                        _b.label = 4;
                    case 4:
                        _b.trys.push([4, 6, , 7]);
                        return [4 /*yield*/, (0, tools_1.postRequest)({
                                url: url,
                                data: data,
                                headers: headers.reduce(function (acc, header) {
                                    acc[header.key] = header.value;
                                    return acc;
                                }, {})
                            })];
                    case 5:
                        _b.sent();
                        return [3 /*break*/, 7];
                    case 6:
                        e_1 = _b.sent();
                        if (!firstError) {
                            firstError = new Error('Error during the request: ' + e_1);
                        }
                        return [3 /*break*/, 7];
                    case 7:
                        _i++;
                        return [3 /*break*/, 2];
                    case 8:
                        if (firstError) {
                            throw firstError;
                        }
                        return [2 /*return*/];
                }
            });
        });
    };
}
exports["default"] = getCallWebhook;
