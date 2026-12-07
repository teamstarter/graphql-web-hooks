import { expressMiddleware } from '@apollo/server/express4'
import { json } from 'body-parser'
import cors from 'cors'
import express from 'express'
import http from 'http'
import { WebSocketServer } from 'ws'
import getApolloServer from './graphql/getApolloServer'

export default async function getStandAloneServer(
  dbConfig: any,
  gsgParams: any = {},
  customMutations: any = {},
  getMetadataFromContext: any,
  apolloServerOptions: any = {}
) {
  const app = express()

  const httpServer = http.createServer(app)

  const wsServer = new WebSocketServer({
    // The subscriptions use the same server and path as the queries.
    server: httpServer,
    path: '/graphql',
  })

  const server = await getApolloServer({
    dbConfig,
    gsgParams,
    customMutations,
    getMetadataFromContext,
    apolloServerOptions,
    wsServer,
  })

  await server.start()

  app.use('/graphql', cors(), json(), expressMiddleware(server, {}))

  const port = process.env.PORT || 8080

  httpServer.listen(port, async () => {
    console.log(`🚀 Server ready at http://localhost:${port}/graphql`)
  })

  return httpServer
}
