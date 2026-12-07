/**
 * Database of the tests: SQLite in memory by default.
 * `GWH_TEST_DIALECT=postgres` runs the same tests on PostgreSQL, the database
 * of the platform (see `yarn test:postgres`). The connection is read from
 * GWH_TEST_DATABASE_URL, or defaults to postgres:postgres@localhost:5432/gwh_test.
 */
const path = require('path')

if (process.env.GWH_TEST_DIALECT === 'postgres') {
  const url =
    process.env.GWH_TEST_DATABASE_URL ||
    'postgres://postgres:postgres@localhost:5432/gwh_test'
  const { hostname, port, username, password, pathname } = new URL(url)
  module.exports = {
    dialect: 'postgres',
    host: hostname,
    port: port ? parseInt(port, 10) : 5432,
    username: decodeURIComponent(username),
    password: decodeURIComponent(password),
    database: pathname.slice(1),
    logging: false,
  }
} else {
  module.exports = require(path.join(__dirname, '/sqliteTestConfig.js')).test
}
