"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_fetch_1 = __importDefault(require("node-fetch"));
const core_1 = require("@apollo/client/core");
const cache_1 = require("@apollo/client/cache");
function getNewClient(uri, apolloClientOptions = {}) {
    const link = (0, core_1.createHttpLink)({
        uri,
        fetch: node_fetch_1.default,
    });
    const cache = new cache_1.InMemoryCache();
    const client = new core_1.ApolloClient({
        link,
        cache,
        ...apolloClientOptions,
    });
    return client;
}
exports.default = getNewClient;
