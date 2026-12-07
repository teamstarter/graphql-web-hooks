"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express4_1 = require("@apollo/server/express4");
const body_parser_1 = require("body-parser");
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const ws_1 = require("ws");
const getApolloServer_1 = __importDefault(require("./graphql/getApolloServer"));
async function getStandAloneServer(dbConfig, gsgParams = {}, customMutations = {}, getMetadataFromContext, apolloServerOptions = {}) {
    const app = (0, express_1.default)();
    const httpServer = http_1.default.createServer(app);
    const wsServer = new ws_1.WebSocketServer({
        // The subscriptions use the same server and path as the queries.
        server: httpServer,
        path: '/graphql',
    });
    const server = await (0, getApolloServer_1.default)({
        dbConfig,
        gsgParams,
        customMutations,
        getMetadataFromContext,
        apolloServerOptions,
        wsServer,
    });
    await server.start();
    app.use('/graphql', (0, cors_1.default)(), (0, body_parser_1.json)(), (0, express4_1.expressMiddleware)(server, {}));
    const port = process.env.PORT || 8080;
    httpServer.listen(port, async () => {
        console.log(`🚀 Server ready at http://localhost:${port}/graphql`);
    });
    return httpServer;
}
exports.default = getStandAloneServer;
