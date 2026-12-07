const request = require('supertest')
const { Sequelize } = require('sequelize')

const {
  migrateDatabase,
  seedDatabase,
  getNewServer,
  models,
  closeEverything,
  deleteTables,
  resetDatabase,
  dbConfig,
} = require('./test-database.js')

// This is the maximum amount of time the band of test can run before timing-out
jest.setTimeout(600000)

let server = null

const webhook = (variables) => ({
  query: `query webhook($where: SequelizeJSON) {
    webhook(where: $where) {
      url
      headers {
        key
        value
      }
    }
  }`,
  variables,
  operationName: null,
})

/**
 * Starting the tests
 */
describe('Test server options', () => {
  beforeAll(async () => {
    await migrateDatabase()
    await seedDatabase()
  })

  beforeEach(async () => {
    await resetDatabase()
  })

  afterEach(async () => {
    await deleteTables()
  })

  afterAll(async () => {
    await closeEverything(server, models)
  })

  it('Check the server can be initialize with a sequelize connection already connected.', async () => {
    const sequelize = new Sequelize(dbConfig)
    server = await getNewServer(sequelize)

    const response = await request(server)
      .post('/graphql')
      .set('userId', 1)
      .send(webhook({}))

    expect(response.body.errors).toBeUndefined()
    expect(response.body.data).toMatchSnapshot()
  })
})
