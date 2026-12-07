/**
 * A server to try the library by hand: `yarn start`, then send GraphQL
 * requests to http://localhost:8080/graphql with the header `userId: 1`
 * (or 2: see ./seeders). SQLite in memory, migrated and seeded at start.
 */
const { resetDatabase, getNewServer } = require('./test-database')

async function start() {
  await resetDatabase()
  await getNewServer()
}

start()
