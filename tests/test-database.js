const path = require('path')
const fs = require('fs')
const Umzug = require('umzug')
const express = require('express')
const http = require('http')
const { PubSub } = require('graphql-subscriptions')
const { WebSocketServer } = require('ws')
const { expressMiddleware } = require('@apollo/server/express4')
const cors = require('cors')
const { json } = require('body-parser')

const { getModels, getApolloServer } = require('./../lib/index')

const { getMetadataFromContext } = require('./tools')
const dbConfig = require('./testDatabaseConfig')

const models = getModels({ dbConfig })
const sequelize = models.sequelize // sequelize is the instance of the db

/**
 * The database of the tests (see ./testDatabaseConfig.js) and their server:
 * - migrateDatabase, seedDatabase, resetDatabase (both), deleteTables
 * - models, dbConfig
 * - getNewServer: starts the test server; closeEverything: stops it.
 */

/**
 * Generates options for umzug. `path` indicates where to find the migrations or seeders (either in ./migrations or ./seeders).
 * Returns a JS plain Object with the correct options, ready to feed `new Umzug(...)`.
 */
const umzugOptions = (path) => ({
  storage: 'sequelize',
  storageOptions: {
    sequelize,
  },
  migrations: {
    params: [
      sequelize.getQueryInterface(), // queryInterface
      sequelize.constructor, // DataTypes
      function () {
        throw new Error(
          'Migration tried to use old style "done" callback. Please upgrade to "umzug" and return a promise instead.'
        )
      },
    ],
    path,
    pattern: /\.js$/,
  },
})

// Array containing the filenames of the migrations files without extensions, sorted chronologically.
const migrationFiles = fs
  .readdirSync('./migrations/')
  .sort()
  .map((f) => path.basename(f, '.js'))

// Array containing the filenames of the seeders files without extensions, sorted chronologically.
const seederFiles = fs
  .readdirSync('./seeders/')
  .sort()
  .map((f) => path.basename(f, '.js'))

// Instances of Umzug for migrations and seeders
const umzugMigrations = new Umzug(umzugOptions('./migrations'))
const umzugSeeders = new Umzug(umzugOptions('./seeders'))

/**
 * Migrates the database
 */
exports.migrateDatabase = async () =>
  umzugMigrations.up({
    migrations: migrationFiles,
  })

/**
 * Seeds the database with mockup data
 */
exports.seedDatabase = async () => {
  await umzugSeeders.up({
    migrations: seederFiles,
  })
  // The seeders give explicit ids: PostgreSQL sequences must start after them.
  if (sequelize.getDialect() === 'postgres') {
    for (const table of ['webhook', 'header', 'eventType']) {
      await sequelize.query(
        `SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), (SELECT MAX(id) FROM "${table}"))`
      )
    }
  }
}

/**
 * Deletes all the tables
 */
exports.deleteTables = async () => {
  await sequelize.getQueryInterface().dropAllTables()
}

exports.resetDatabase = async () => {
  try {
    await exports.migrateDatabase()
    await exports.seedDatabase()
  } catch (e) {
    console.log('Critical error during the database migration', e.message, e)
    throw e
  }
}

exports.models = models

async function closeConnections() {
  await models.sequelize.close()
}

exports.closeEverything = async (mainServer, models) => {
  await new Promise((resolve) => mainServer.close(() => resolve()))
  await closeConnections(models)
}

exports.dbConfig = dbConfig

/**
 * Starts the test server on PORT.
 * @param sequelizeInstance Optional Sequelize instance to give instead of dbConfig.
 * @param options Optional extra options of getApolloServer (hooks, gsgParams...).
 */
exports.getNewServer = async (sequelizeInstance, options = {}) => {
  const app = express()
  const httpServer = http.createServer(app)

  const wsServer = new WebSocketServer({
    server: httpServer,
    path: '/graphql',
  })
  const pubSubInstance = new PubSub()

  const server = await getApolloServer({
    ...(sequelizeInstance ? { sequelizeInstance } : { dbConfig }),
    getMetadataFromContext,
    pubSubInstance,
    wsServer,
    apolloServerOptions: {},
    ...options,
  })

  await server.start()

  app.use(
    '/graphql',
    cors(),
    json(),
    expressMiddleware(server, {
      context: ({ req }) => req,
    })
  )

  const port = process.env.PORT || 8080

  httpServer.listen(port, async () => {
    console.log(`🚀 Server ready at http://localhost:${port}/graphql`)
  })
  return httpServer
}
