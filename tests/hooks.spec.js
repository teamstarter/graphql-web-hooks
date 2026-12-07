const {
  models,
  deleteTables,
  resetDatabase,
  dbConfig,
} = require('./test-database.js')
const { getMetadataFromContext, executeAs } = require('./tools.js')
const { getApolloServer } = require('../lib/index')

jest.setTimeout(60000)

const servers = []
async function startServer(options = {}) {
  const server = await getApolloServer({
    dbConfig,
    getMetadataFromContext,
    ...options,
  })
  await server.start()
  servers.push(server)
  return server
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const ids = (rows) => rows.map((row) => row.id).sort((a, b) => a - b)
const messages = (result) => (result.errors || []).map((e) => e.message)

beforeEach(async () => {
  await resetDatabase()
})

afterEach(async () => {
  while (servers.length) {
    await servers.pop().stop()
  }
  jest.restoreAllMocks()
  await deleteTables()
})

afterAll(async () => {
  await models.sequelize.close()
})

const webhookList = `query { webhook { id url } }`
const webhookCreate = `mutation webhookCreate($webhook: webhookInput!) {
  webhookCreate(webhook: $webhook) { id url }
}`
const webhookUpdate = `mutation webhookUpdate($webhook: webhookInput!) {
  webhookUpdate(webhook: $webhook) { id url }
}`
const webhookDelete = `mutation webhookDelete($id: Int!) { webhookDelete(id: $id) }`

describe('hooks are awaited', () => {
  it('waits for every before and after hook of the webhook', async () => {
    const calls = []
    const slow = (name) => async () => {
      await wait(20)
      calls.push(name)
    }
    const server = await startServer({
      hooks: {
        webhook: {
          list: { before: slow('list.before'), after: slow('list.after') },
          create: {
            before: slow('create.before'),
            after: slow('create.after'),
          },
          update: {
            before: slow('update.before'),
            after: slow('update.after'),
          },
          delete: {
            before: slow('delete.before'),
            after: slow('delete.after'),
          },
        },
      },
    })

    await executeAs(server, 1, webhookList)
    expect(calls).toEqual(['list.before', 'list.after'])

    const created = await executeAs(server, 1, webhookCreate, {
      webhook: { url: 'https://new.example' },
    })
    expect(calls.slice(2)).toEqual(['create.before', 'create.after'])

    const id = created.data.webhookCreate.id
    await executeAs(server, 1, webhookUpdate, {
      webhook: { id, url: 'https://changed.example' },
    })
    expect(calls.slice(4)).toEqual(['update.before', 'update.after'])

    await executeAs(server, 1, webhookDelete, { id })
    expect(calls.slice(6)).toEqual(['delete.before', 'delete.after'])
  })

  it('stops the action when a before hook throws', async () => {
    const server = await startServer({
      hooks: {
        webhook: {
          create: {
            before: async () => {
              throw new Error('Refused by the host')
            },
          },
        },
      },
    })
    const result = await executeAs(server, 1, webhookCreate, {
      webhook: { url: 'https://new.example' },
    })
    expect(messages(result)).toEqual(['Refused by the host'])
    expect(await models.webhook.count()).toBe(3)
  })
})

describe('the value returned by a before hook is used', () => {
  it('list.before narrows the list, and cannot widen it past the scope', async () => {
    const server = await startServer({
      hooks: {
        webhook: {
          list: {
            before: async ({ findOptions, context }) =>
              context.headers.userid === '1'
                ? { ...findOptions, where: { id: 3 } }
                : { ...findOptions, where: {} },
          },
        },
      },
    })
    const narrowed = await executeAs(server, 1, webhookList)
    expect(ids(narrowed.data.webhook)).toEqual([3])

    const widened = await executeAs(server, 2, webhookList)
    expect(ids(widened.data.webhook)).toEqual([2])
  })

  it('keeps the value when the hook returns nothing', async () => {
    const before = jest.fn(async () => undefined)
    const server = await startServer({
      hooks: { webhook: { list: { before }, create: { before } } },
    })
    const list = await executeAs(server, 1, webhookList)
    expect(ids(list.data.webhook)).toEqual([1, 3])

    const created = await executeAs(server, 1, webhookCreate, {
      webhook: { url: 'https://kept.example' },
    })
    expect(created.data.webhookCreate.url).toBe('https://kept.example')
    expect(before).toHaveBeenCalledTimes(2)
  })

  it('create.before and update.before replace the attributes, never the scope', async () => {
    const server = await startServer({
      hooks: {
        webhook: {
          create: {
            before: async ({ args }) => ({
              ...args.webhook,
              url: args.webhook.url.toLowerCase(),
              securityMetadata: { userId: 2 },
            }),
          },
          update: {
            before: async ({ args }) => ({
              ...args.webhook,
              url: `${args.webhook.url}/v2`,
            }),
          },
        },
      },
    })

    const created = await executeAs(server, 1, webhookCreate, {
      webhook: { url: 'HTTPS://LOUD.EXAMPLE' },
    })
    expect(created.errors).toBeUndefined()
    const webhook = await models.webhook.findByPk(created.data.webhookCreate.id)
    expect(webhook.url).toBe('https://loud.example')
    expect(webhook.securityMetadata).toEqual({ userId: 1 })

    const updated = await executeAs(server, 1, webhookUpdate, {
      webhook: { id: 1, url: 'https://api.example' },
    })
    expect(updated.data.webhookUpdate.url).toBe('https://api.example/v2')
  })

  it('delete.before replaces the where, and cannot reach another scope', async () => {
    const server = await startServer({
      hooks: {
        webhook: {
          delete: {
            before: async ({ where, context }) =>
              context.headers.userid === '1'
                ? { ...where, url: 'https://not-this-one.example' }
                : { id: 1 },
          },
        },
      },
    })

    const narrowed = await executeAs(server, 1, webhookDelete, { id: 1 })
    expect(messages(narrowed)).toEqual(['webhook not found.'])
    expect(await models.webhook.findByPk(1)).not.toBeNull()

    const otherScope = await executeAs(server, 2, webhookDelete, { id: 2 })
    expect(messages(otherScope)).toEqual(['webhook not found.'])
    expect(await models.webhook.findByPk(1)).not.toBeNull()
  })
})

describe('header and eventType accept the same hooks', () => {
  it('calls the header hooks and uses their return value', async () => {
    const after = jest.fn()
    const server = await startServer({
      hooks: {
        header: {
          create: {
            before: async ({ args }) => ({
              ...args.header,
              key: args.header.key.toUpperCase(),
            }),
            after,
          },
        },
      },
    })
    const result = await executeAs(
      server,
      1,
      `mutation headerCreate($header: headerInput!) {
        headerCreate(header: $header) { id key }
      }`,
      { header: { key: 'x-token', value: 'secret', webhookId: 1 } }
    )
    expect(result.errors).toBeUndefined()
    expect(result.data.headerCreate.key).toBe('X-TOKEN')
    expect(after).toHaveBeenCalledTimes(1)
    expect(after.mock.calls[0][0].createdEntity.key).toBe('X-TOKEN')
  })

  it('applies the scope after the header hook: it cannot create on another webhook', async () => {
    const server = await startServer({
      hooks: {
        header: {
          create: {
            before: async ({ args }) => ({ ...args.header, webhookId: 2 }),
          },
        },
      },
    })
    const result = await executeAs(
      server,
      1,
      `mutation headerCreate($header: headerInput!) {
        headerCreate(header: $header) { id }
      }`,
      { header: { key: 'k', value: 'v', webhookId: 1 } }
    )
    expect(messages(result)).toEqual(['webhook not found.'])
  })

  it('calls the eventType hooks', async () => {
    const server = await startServer({
      hooks: {
        eventType: {
          list: {
            before: async ({ findOptions }) => ({
              ...findOptions,
              where: { type: 'publish' },
            }),
          },
          delete: { after: jest.fn() },
        },
      },
    })
    const result = await executeAs(server, 1, `query { eventType { id } }`)
    expect(ids(result.data.eventType)).toEqual([1, 5])
  })
})

describe('unknown hooks', () => {
  it('warns about each unknown key when the server starts, without failing', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const afterCreate = jest.fn()
    const server = await startServer({
      hooks: {
        webhook: { create: { afterCreate } },
        project: {},
        header: { remove: {} },
      },
    })
    const warnings = warn.mock.calls.map((call) => call[0])
    expect(warnings).toEqual([
      expect.stringContaining('Unknown hook webhook.create.afterCreate'),
      expect.stringContaining('Unknown hook project'),
      expect.stringContaining('Unknown hook header.remove'),
    ])

    const created = await executeAs(server, 1, webhookCreate, {
      webhook: { url: 'https://still.works' },
    })
    expect(created.errors).toBeUndefined()
    expect(afterCreate).not.toHaveBeenCalled()
  })

  it('does not warn about known hooks', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    await startServer({
      hooks: {
        webhook: { create: { before: jest.fn(), after: jest.fn() } },
        header: { list: { before: jest.fn() } },
        eventType: { delete: { after: jest.fn() } },
      },
    })
    expect(warn).not.toHaveBeenCalled()
  })
})

describe('the options of the server', () => {
  it('accepts the subscription options at the top level', async () => {
    const { PubSub } = require('graphql-subscriptions')
    let schema = null
    await startServer({
      pubSubInstance: new PubSub(),
      apolloServerOptions: {
        plugins: [{ serverWillStart: (params) => (schema = params.schema) }],
      },
    })

    expect(Object.keys(schema.getSubscriptionType().getFields())).toEqual(
      expect.arrayContaining(['webhookCreated', 'headerUpdated'])
    )
  })

  it('keeps the top-level Apollo options next to the ones of gsgParams', async () => {
    const seen = []
    const plugin = (name) => ({ serverWillStart: () => seen.push(name) })
    await startServer({
      apolloServerOptions: { plugins: [plugin('top level')] },
      gsgParams: { apolloServerOptions: { plugins: [plugin('gsgParams')] } },
    })

    expect(seen).toEqual(['top level', 'gsgParams'])
  })

  it('accepts an async getMetadataFromContext', async () => {
    const server = await startServer({
      getMetadataFromContext: async (context) =>
        getMetadataFromContext(context),
    })

    const list = await executeAs(server, 1, `query { webhook { id } }`)
    const created = await executeAs(
      server,
      1,
      `mutation { webhookCreate(webhook: { url: "https://example.com/a" }) { id securityMetadata } }`
    )

    expect(ids(list.data.webhook)).toEqual([1, 3])
    expect(created.data.webhookCreate.securityMetadata).toEqual({ userId: 1 })
  })
})

describe('an Apollo plugin given through gsgParams', () => {
  it('reaches the schema, and can wrap every root field', async () => {
    let schemaSeen = null
    const plugin = {
      async serverWillStart({ schema }) {
        schemaSeen = schema
        // The platform wraps each root field with a rule; here, one refuses.
        const field = schema.getMutationType().getFields().webhookDelete
        field.resolve = async () => {
          throw new Error('Refused by the host plugin')
        }
      },
    }
    const server = await startServer({
      gsgParams: { apolloServerOptions: { plugins: [plugin] } },
    })

    expect(schemaSeen).not.toBeNull()
    expect(Object.keys(schemaSeen.getQueryType().getFields())).toEqual(
      expect.arrayContaining(['webhook', 'header', 'eventType'])
    )
    const result = await executeAs(server, 1, webhookDelete, { id: 1 })
    expect(messages(result)).toEqual(['Refused by the host plugin'])
    expect(await models.webhook.findByPk(1)).not.toBeNull()
  })
})
