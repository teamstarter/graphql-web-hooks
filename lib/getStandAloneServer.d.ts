/// <reference types="node" />
import http from 'http';
export default function getStandAloneServer(dbConfig: any, gsgParams: any, customMutations: any, getMetadataFromContext: any, apolloServerOptions?: any): Promise<http.Server<typeof http.IncomingMessage, typeof http.ServerResponse>>;
