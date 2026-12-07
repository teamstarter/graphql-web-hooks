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
var graphql_sequelize_generator_1 = require("@teamstarter/graphql-sequelize-generator");
var eventType_1 = __importDefault(require("../graphql/eventType"));
var header_1 = __importDefault(require("../graphql/header"));
var webhook_1 = __importDefault(require("../graphql/webhook"));
var models_1 = __importDefault(require("../models"));
var webhookService_1 = __importDefault(require("../webhookService"));
var guards_1 = require("./guards");
var hooks_1 = require("./hooks");
var scope_1 = __importDefault(require("./scope"));
var webhookDelivery_1 = __importDefault(require("./webhookDelivery"));
var webhookMutations_1 = require("./webhookMutations");
/**
 * Builds the Apollo server that manages the webhooks of a scope.
 *
 * @param dbConfig Sequelize database configuration object.
 * @param sequelizeInstance A Sequelize instance to use instead of dbConfig.
 * @param getMetadataFromContext Computes the securityMetadata of a request
 *   from its context. Only the webhooks whose securityMetadata matches it are
 *   reachable.
 * @param hooks Functions called before and after each action, see hooks.ts.
 * @param gsgParams Params from graphql-sequelize-generator that overwrite the
 *   default ones, passed as they are to generateApolloServer. A host protects
 *   the server with its own Apollo plugin through
 *   `gsgParams.apolloServerOptions.plugins`.
 * @param requireHttps Only accept `https://` webhook URLs. Default false.
 * @param blockPrivateAddresses Refuse webhook URLs that resolve to a private,
 *   loopback, link-local or metadata address. Default false.
 * @param maskHeaderValues Header values cannot be read anymore: they read as
 *   `••••` and their last 4 characters, and are only written. Default false.
 * @param webhookService The service of createWebhookService, used by
 *   webhookSendTest and the resend mutations, so that they send like the
 *   host does. Without it, a service with the default options is used.
 */
function getApolloServer(_a) {
    var _b, _c;
    var dbConfig = _a.dbConfig, sequelizeInstance = _a.sequelizeInstance, gsgParams = _a.gsgParams, customMutations = _a.customMutations, getMetadataFromContext = _a.getMetadataFromContext, apolloServerOptions = _a.apolloServerOptions, hooks = _a.hooks, requireHttps = _a.requireHttps, blockPrivateAddresses = _a.blockPrivateAddresses, _d = _a.maskHeaderValues, maskHeaderValues = _d === void 0 ? false : _d, webhookService = _a.webhookService;
    return __awaiter(this, void 0, void 0, function () {
        var models, types, scope, urlOptions, service, mutationParams, graphqlSchemaDeclaration, server, valueField, resolve_1;
        var _this = this;
        return __generator(this, function (_e) {
            (0, hooks_1.warnAboutHooks)(hooks);
            if (typeof getMetadataFromContext !== 'function') {
                console.warn('[graphql-web-hook] getMetadataFromContext is missing: every request will fail until it is given.');
            }
            models = (0, models_1["default"])({ dbConfig: dbConfig, sequelizeInstance: sequelizeInstance });
            types = (0, graphql_sequelize_generator_1.generateModelTypes)(models);
            scope = (0, scope_1["default"])(models, getMetadataFromContext);
            urlOptions = {
                requireHttps: (_b = requireHttps !== null && requireHttps !== void 0 ? requireHttps : webhookService === null || webhookService === void 0 ? void 0 : webhookService.options.requireHttps) !== null && _b !== void 0 ? _b : false,
                blockPrivateAddresses: (_c = blockPrivateAddresses !== null && blockPrivateAddresses !== void 0 ? blockPrivateAddresses : webhookService === null || webhookService === void 0 ? void 0 : webhookService.options.blockPrivateAddresses) !== null && _c !== void 0 ? _c : false
            };
            service = webhookService ||
                (0, webhookService_1["default"])(__assign({ getScopeFromContext: getMetadataFromContext }, urlOptions));
            mutationParams = { types: types, models: models, scope: scope, hooks: hooks, service: service, urlOptions: urlOptions };
            graphqlSchemaDeclaration = {
                webhook: (0, webhook_1["default"])(types, models, scope, hooks, {
                    urlOptions: urlOptions,
                    maskHeaderValues: maskHeaderValues,
                    additionalMutations: (0, webhookMutations_1.webhookMutations)(mutationParams)
                }),
                header: (0, header_1["default"])(types, models, scope, hooks, { maskHeaderValues: maskHeaderValues }),
                eventType: (0, eventType_1["default"])(types, models, scope, hooks),
                webhookDelivery: (0, webhookDelivery_1["default"])(types, models, scope, (0, webhookMutations_1.deliveryMutations)(mutationParams))
            };
            server = (0, graphql_sequelize_generator_1.generateApolloServer)(__assign({ graphqlSchemaDeclaration: graphqlSchemaDeclaration, types: types, models: models, globalPreCallback: function () { }, apolloServerOptions: __assign({ playground: true, 
                    //context: addDataloaderContext,
                    //   extensions: [
                    //     () => new WebTransactionExtension(),
                    //     () => new ErrorTrackingExtension()
                    //   ],
                    // Be sure to enable tracing
                    tracing: false }, apolloServerOptions), customMutations: customMutations }, gsgParams));
            if (maskHeaderValues) {
                valueField = types.outputTypes.header.getFields().value;
                resolve_1 = valueField.resolve;
                valueField.resolve = function (source, args, context, info) { return __awaiter(_this, void 0, void 0, function () {
                    var _a, _b;
                    return __generator(this, function (_c) {
                        switch (_c.label) {
                            case 0:
                                _a = guards_1.maskValue;
                                if (!resolve_1) return [3 /*break*/, 2];
                                return [4 /*yield*/, resolve_1(source, args, context, info)];
                            case 1:
                                _b = _c.sent();
                                return [3 /*break*/, 3];
                            case 2:
                                _b = source.value;
                                _c.label = 3;
                            case 3: return [2 /*return*/, _a.apply(void 0, [_b])];
                        }
                    });
                }); };
            }
            return [2 /*return*/, server];
        });
    });
}
exports["default"] = getApolloServer;
