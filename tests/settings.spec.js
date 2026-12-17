const {
  models,
  deleteTables,
  resetDatabase,
  dbConfig,
} = require('./test-database.js')
const { getMetadataFromContext, executeAs } = require('./tools.js')
const { startFakeReceiver } = require('./fakeReceiver')
const verifyWebhookSignature = require('../examples/verifySignature')
const { getApolloServer, createWebhookService } = require('../lib/index')

jest.setTimeout(60000)

/**
 * The GraphQL fields of the settings page. User 1 owns webhooks 1 and 3,
 * user 2 owns webhook 2 (see ./seeders).
 */
let receiver = null
const servers = []

async function startServer(options = {}) {
  const server = await getApolloServer({
    dbConfig,
    getMetadataFromContext,
    webhookService: createWebhookService({
      getScopeFromContext: getMetadataFromContext,
      timeoutMs: 500,
    }),
    ...options,
  })
  await server.start()
  servers.push(server)
  return server
}

beforeAll(async () => {
  receiver = await startFakeReceiver()
})

beforeEach(async () => {
  await resetDatabase()
  receiver.reset()
})

afterEach(async () => {
  while (servers.length) {
    await servers.pop().stop()
  }
  await deleteTables()
})

afterAll(async () => {
  await receiver.close()
  await models.sequelize.close()
})

const messages = (result) => (result.errors || []).map((e) => e.message)

const save = `mutation webhookSave($webhook: webhookSaveInput!) {
  webhookSave(webhook: $webhook) {
    secret
    webhook {
      id name url state
      headers(order: "id") { id key value }
      eventTypes(order: "type") { type }
    }
  }
}`

describe('webhookSave', () => {
  it('creates a webhook with its headers and event types, and returns its secret once', async () => {
    const server = await startServer()
    const result = await executeAs(server, 1, save, {
      webhook: {
        name: 'CRM',
        url: receiver.url('/ok'),
        headers: [{ key: 'Authorization', value: 'Bearer abc' }],
        eventTypes: ['project.published', 'project.published', 'all'],
      },
    })
    expect(result.errors).toBeUndefined()
    const { webhook, secret } = result.data.webhookSave
    expect(webhook).toMatchObject({
      name: 'CRM',
      state: 'active',
      headers: [{ key: 'Authorization', value: 'Bearer abc' }],
      eventTypes: [{ type: 'all' }, { type: 'project.published' }],
    })
    const stored = await models.webhook.findByPk(webhook.id)
    expect(secret).toBe(stored.secret)
    expect(stored.securityMetadata).toEqual({ userId: 1 })

    // The secret cannot be read, nor used to filter.
    const read = await executeAs(server, 1, `query { webhook { secret } }`)
    expect(messages(read)[0]).toMatch(/Cannot query field "secret"/)
    const filtered = await executeAs(
      server,
      1,
      `query { webhook(where: { secret: { like: "whsec_a%" } }) { id } }`
    )
    expect(messages(filtered)).toEqual([
      'webhook cannot be filtered or sorted by secret.',
    ])
  })

  it('changes a webhook: keeps the value of a header given without one, removes the others', async () => {
    const server = await startServer()
    const result = await executeAs(server, 1, save, {
      webhook: {
        id: 1,
        url: 'https://changed.example',
        headers: [
          { id: 1, key: 'header-key-1-renamed' },
          { key: 'new', value: 'v' },
        ],
        eventTypes: ['cancel'],
      },
    })
    expect(result.errors).toBeUndefined()
    const { webhook, secret } = result.data.webhookSave
    expect(secret).toBeNull()
    expect(webhook.url).toBe('https://changed.example')
    expect(webhook.headers.map((h) => [h.key, h.value])).toEqual([
      ['header-key-1-renamed', 'header-value-1'],
      ['new', 'v'],
    ])
    expect(webhook.eventTypes).toEqual([{ type: 'cancel' }])
  })

  it('writes nothing when a part fails', async () => {
    const server = await startServer()
    const result = await executeAs(server, 1, save, {
      webhook: {
        id: 1,
        url: 'https://changed.example',
        eventTypes: ['cancel'],
        // Header 3 does not belong to webhook 1.
        headers: [{ id: 3, key: 'x' }],
      },
    })
    expect(messages(result)).toEqual(['header not found.'])
    const webhook = await models.webhook.findByPk(1)
    expect(webhook.url).toBe('https://example.com/webhook')
    expect(await models.eventType.count({ where: { webhookId: 1 } })).toBe(2)
  })

  it('stays in the scope of the request', async () => {
    const server = await startServer()
    const result = await executeAs(server, 2, save, {
      webhook: { id: 1, url: 'https://elsewhere.example' },
    })
    expect(messages(result)).toEqual(['webhook not found.'])
    expect((await models.webhook.findByPk(1)).url).toBe(
      'https://example.com/webhook'
    )
  })

  it('calls the webhook hooks', async () => {
    const after = jest.fn()
    const server = await startServer({
      hooks: {
        webhook: {
          create: {
            before: async ({ args }) => ({
              ...args.webhook,
              name: 'From hook',
            }),
            after,
          },
        },
      },
    })
    const result = await executeAs(server, 1, save, {
      webhook: { url: receiver.url('/ok') },
    })
    expect(result.data.webhookSave.webhook.name).toBe('From hook')
    expect(after).toHaveBeenCalledTimes(1)
  })

  it('calls the header and eventType hooks too', async () => {
    const calls = []
    const record = (name) => async (params) => {
      calls.push(name)
      if (name === 'header.create.before') {
        return { ...params.args.header, value: 'From hook' }
      }
    }
    const server = await startServer({
      hooks: {
        header: {
          create: {
            before: record('header.create.before'),
            after: record('header.create.after'),
          },
          update: { before: record('header.update.before') },
          delete: {
            before: record('header.delete.before'),
            after: record('header.delete.after'),
          },
        },
        eventType: {
          create: { before: record('eventType.create.before') },
          delete: { before: record('eventType.delete.before') },
        },
      },
    })

    // Webhook 1 has the headers 1 and 2: 1 is kept, 2 is deleted, one is added.
    const result = await executeAs(server, 1, save, {
      webhook: {
        id: 1,
        headers: [
          { id: 1, key: 'header-key-1' },
          { key: 'X-New', value: 'v' },
        ],
        eventTypes: ['order.paid'],
      },
    })

    expect(result.errors).toBeUndefined()
    expect(calls).toEqual(
      expect.arrayContaining([
        'header.update.before',
        'header.create.before',
        'header.create.after',
        'header.delete.before',
        'header.delete.after',
        'eventType.create.before',
        'eventType.delete.before',
      ])
    )
    expect(result.data.webhookSave.webhook.headers).toEqual([
      { id: 1, key: 'header-key-1', value: 'header-value-1' },
      expect.objectContaining({ key: 'X-New', value: 'From hook' }),
    ])
  })

  it('writes nothing when a header or eventType hook refuses', async () => {
    const server = await startServer({
      hooks: {
        eventType: {
          create: {
            before: ({ args }) => {
              if (args.eventType.type === 'all') {
                throw new Error('The event type all is not allowed.')
              }
            },
          },
        },
      },
    })

    const result = await executeAs(server, 1, save, {
      webhook: {
        url: receiver.url('/ok'),
        name: 'Refused',
        eventTypes: ['all'],
      },
    })

    expect(messages(result)).toEqual(['The event type all is not allowed.'])
    expect(await models.webhook.count({ where: { name: 'Refused' } })).toBe(0)
  })

  it('updates the webhook whose id the update hook returns', async () => {
    const server = await startServer({
      hooks: {
        webhook: {
          // The host maps a public id to the database id.
          update: { before: ({ args }) => ({ ...args.webhook, id: 3 }) },
        },
      },
    })

    const result = await executeAs(server, 1, save, {
      webhook: { id: 999, name: 'Mapped' },
    })

    expect(result.errors).toBeUndefined()
    expect(result.data.webhookSave.webhook.id).toBe(3)
    expect((await models.webhook.findByPk(3)).name).toBe('Mapped')
  })
})

describe('URL options of the server', () => {
  const create = `mutation webhookCreate($webhook: webhookInput!) {
    webhookCreate(webhook: $webhook) { id }
  }`
  const update = `mutation webhookUpdate($webhook: webhookInput!) {
    webhookUpdate(webhook: $webhook) { id }
  }`

  it('are off by default', async () => {
    const server = await startServer()
    const result = await executeAs(server, 1, create, {
      webhook: { url: 'http://127.0.0.1/hook' },
    })
    expect(result.errors).toBeUndefined()
  })

  it('refuse a URL that is not https, or that points to a private address', async () => {
    const server = await startServer({
      requireHttps: true,
      blockPrivateAddresses: true,
    })
    const http = await executeAs(server, 1, create, {
      webhook: { url: 'http://example.com/hook' },
    })
    expect(messages(http)).toEqual([
      'The URL of the webhook must start with https://.',
    ])

    const local = await executeAs(server, 1, update, {
      webhook: { id: 1, url: 'https://169.254.169.254/latest/meta-data' },
    })
    expect(messages(local)[0]).toMatch(/private address/)

    const saved = await executeAs(server, 1, save, {
      webhook: { url: 'https://localhost/hook' },
    })
    expect(messages(saved)[0]).toMatch(/private address/)
    expect(await models.webhook.count()).toBe(3)
  })
})

describe('webhook input', () => {
  it('ignores the fields the library manages', async () => {
    const server = await startServer()
    const result = await executeAs(
      server,
      1,
      `mutation webhookUpdate($webhook: webhookInput!) { webhookUpdate(webhook: $webhook) { id state } }`,
      {
        webhook: {
          id: 1,
          state: 'paused',
          secret: 'whsec_mine',
          consecutiveFailures: 99,
        },
      }
    )
    expect(result.errors).toBeUndefined()
    const webhook = await models.webhook.findByPk(1)
    expect(webhook.state).toBe('active')
    expect(webhook.secret).not.toBe('whsec_mine')
    expect(webhook.consecutiveFailures).toBe(0)
  })
})

describe('sending from the settings page', () => {
  async function ownWebhook(urlPath, userId = 1) {
    const webhook = await models.webhook.create({
      url: receiver.url(urlPath),
      securityMetadata: { userId },
    })
    await models.eventType.create({ type: 'order.paid', webhookId: webhook.id })
    return webhook
  }

  const sendTest = `mutation webhookSendTest($webhookId: Int!, $eventType: String!, $data: SequelizeJSON) {
    webhookSendTest(webhookId: $webhookId, eventType: $eventType, data: $data) {
      id status responseStatus responseBody isTest attempt attempts
    }
  }`

  it('webhookSendTest sends to this webhook only, without changing its state', async () => {
    const server = await startServer()
    const failing = await ownWebhook('/error')
    const result = await executeAs(server, 1, sendTest, {
      webhookId: failing.id,
      eventType: 'order.paid',
      data: { test: true },
    })
    expect(result.errors).toBeUndefined()
    expect(result.data.webhookSendTest).toMatchObject({
      status: 'failed',
      responseStatus: 500,
      responseBody: 'Internal error',
      isTest: true,
      attempt: 1,
    })
    const [testAttempt] = result.data.webhookSendTest.attempts
    expect(result.data.webhookSendTest.attempts).toHaveLength(1)
    expect(testAttempt).toMatchObject({
      attempt: 1,
      responseStatus: 500,
      error: null,
    })
    expect(Number.isNaN(Date.parse(testAttempt.at))).toBe(false)
    expect(testAttempt).not.toHaveProperty('responseBody')
    await failing.reload()
    expect(failing.state).toBe('active')
    expect(failing.consecutiveFailures).toBe(0)
    expect(JSON.parse(receiver.requests[0].body)).toEqual({ test: true })

    const other = await executeAs(server, 2, sendTest, {
      webhookId: failing.id,
      eventType: 'order.paid',
    })
    expect(messages(other)).toEqual(['webhook not found.'])
  })

  it('webhookSecretRotate returns a new secret, and the previous one signs for 24 hours', async () => {
    const server = await startServer()
    const webhook = await ownWebhook('/ok')
    const oldSecret = webhook.secret
    const result = await executeAs(
      server,
      1,
      `mutation { webhookSecretRotate(id: ${webhook.id}) { secret webhook { id previousSecretExpiresAt } } }`
    )
    expect(result.errors).toBeUndefined()
    const { secret, webhook: rotated } = result.data.webhookSecretRotate
    expect(secret).toMatch(/^whsec_/)
    expect(secret).not.toBe(oldSecret)
    const expiresAt = new Date(rotated.previousSecretExpiresAt).getTime()
    expect(Math.abs(expiresAt - (Date.now() + 24 * 3600 * 1000))).toBeLessThan(
      60000
    )

    await executeAs(server, 1, sendTest, {
      webhookId: webhook.id,
      eventType: 'order.paid',
    })
    const { headers, body } = receiver.requests[0]
    expect(verifyWebhookSignature(secret, headers, body)).toBe(true)
    expect(verifyWebhookSignature(oldSecret, headers, body)).toBe(true)
  })

  it('webhookPause and webhookResume', async () => {
    const server = await startServer()
    const webhook = await ownWebhook('/ok')
    const paused = await executeAs(
      server,
      1,
      `mutation { webhookPause(id: ${webhook.id}) { state pausedAt } }`
    )
    expect(paused.data.webhookPause.state).toBe('paused')
    expect(paused.data.webhookPause.pausedAt).not.toBeNull()

    await webhook.update({ consecutiveFailures: 10 })
    const resumed = await executeAs(
      server,
      1,
      `mutation { webhookResume(id: ${webhook.id}) { state pausedAt consecutiveFailures } }`
    )
    expect(resumed.data.webhookResume).toEqual({
      state: 'active',
      pausedAt: null,
      consecutiveFailures: 0,
    })

    const other = await executeAs(
      server,
      2,
      `mutation { webhookPause(id: ${webhook.id}) { id } }`
    )
    expect(messages(other)).toEqual(['webhook not found.'])
  })

  it('reads the deliveries of the scope, filtered, and sends them again', async () => {
    const server = await startServer()
    const service = createWebhookService({
      getScopeFromContext: getMetadataFromContext,
      retryDelaysMs: [],
    })
    const mine = await ownWebhook('/error', 1)
    await ownWebhook('/ok', 2)
    const as = (userId) => ({ headers: { userid: String(userId) } })
    await service.deliver({
      eventType: 'order.paid',
      context: as(1),
      data: { n: 1 },
    })
    await service.deliver({
      eventType: 'order.paid',
      context: as(2),
      data: { n: 2 },
    })

    const list = await executeAs(
      server,
      1,
      `query { webhookDelivery(order: "id") { webhookId status payload } webhookDeliveryCount }`
    )
    expect(list.errors).toBeUndefined()
    expect(list.data.webhookDelivery).toEqual([
      { webhookId: mine.id, status: 'failed', payload: { n: 1 } },
    ])
    expect(list.data.webhookDeliveryCount).toBe(1)

    const filtered = await executeAs(
      server,
      2,
      `query { webhookDelivery(where: { status: "failed" }) { id } webhook { deliveries { status } } }`
    )
    expect(filtered.data.webhookDelivery).toEqual([])
    expect(
      filtered.data.webhook.find((w) => w.deliveries.length).deliveries
    ).toEqual([{ status: 'succeeded' }])

    const since = await executeAs(
      server,
      1,
      `query($since: SequelizeJSON) { webhookDelivery(where: $since) { id } }`,
      {
        since: {
          createdAt: { gte: new Date(Date.now() + 60000).toISOString() },
        },
      }
    )
    expect(since.data.webhookDelivery).toEqual([])

    const [delivery] = await models.webhookDelivery.findAll({
      where: { webhookId: mine.id },
    })
    await mine.update({ url: receiver.url('/ok') })
    const resent = await executeAs(
      server,
      1,
      `mutation { webhookDeliveryResend(id: ${delivery.id}) { id status payload attempts } }`
    )
    expect(resent.errors).toBeUndefined()
    expect(resent.data.webhookDeliveryResend.id).not.toBe(delivery.id)
    expect(resent.data.webhookDeliveryResend).toMatchObject({
      status: 'succeeded',
      payload: { n: 1 },
      attempts: [{ attempt: 1, responseStatus: 200, error: null }],
    })

    const notMine = await executeAs(
      server,
      2,
      `mutation { webhookDeliveryResend(id: ${delivery.id}) { id } }`
    )
    expect(messages(notMine)).toEqual(['webhookDelivery not found.'])

    const bulk = await executeAs(
      server,
      1,
      `mutation { webhookDeliveriesResend(where: { status: "failed" }) { status payload } }`
    )
    expect(bulk.data.webhookDeliveriesResend).toEqual([
      { status: 'succeeded', payload: { n: 1 } },
    ])

    await mine.update({ state: 'paused' })
    const paused = await executeAs(
      server,
      1,
      `mutation { webhookDeliveryResend(id: ${delivery.id}) { id } }`
    )
    expect(messages(paused)).toEqual([
      'The webhook is paused: resume it to send again.',
    ])
    const skipped = await executeAs(
      server,
      1,
      `mutation { webhookDeliveriesResend(where: {}) { id } }`
    )
    expect(skipped.data.webhookDeliveriesResend).toEqual([])
  })
})

describe('maskHeaderValues', () => {
  it('is off by default', async () => {
    const server = await startServer()
    const result = await executeAs(
      server,
      1,
      `query { header(order: "id") { value } }`
    )
    expect(result.data.header[0].value).toBe('header-value-1')
  })

  it('masks every read of a header value, which is only written', async () => {
    const server = await startServer({ maskHeaderValues: true })

    const list = await executeAs(
      server,
      1,
      `query { header(order: "id") { value } webhook(where: { id: 1 }) { headers(order: "id") { value } } }`
    )
    expect(list.errors).toBeUndefined()
    expect(list.data.header.map((h) => h.value)).toEqual([
      '••••ue-1',
      '••••ue-2',
    ])
    expect(list.data.webhook[0].headers.map((h) => h.value)).toEqual([
      '••••ue-1',
      '••••ue-2',
    ])

    const created = await executeAs(
      server,
      1,
      `mutation { headerCreate(header: { key: "k", value: "abc", webhookId: 1 }) { id value } }`
    )
    expect(created.data.headerCreate.value).toBe('••••')
    const stored = await models.header.findByPk(created.data.headerCreate.id)
    expect(stored.value).toBe('abc')

    const updated = await executeAs(
      server,
      1,
      `mutation { headerUpdate(header: { id: 1, key: "renamed" }) { key value } }`
    )
    expect(updated.data.headerUpdate).toEqual({
      key: 'renamed',
      value: '••••ue-1',
    })
    expect((await models.header.findByPk(1)).value).toBe('header-value-1')

    for (const query of [
      `query { header(where: { value: { like: "header%" } }) { id } }`,
      `query { headerCount(where: { value: "header-value-1" }) }`,
      `query { header(order: "reverse:value") { id } }`,
    ]) {
      expect(messages(await executeAs(server, 1, query))).toEqual([
        'header cannot be filtered or sorted by value.',
      ])
    }
    expect(
      messages(
        await executeAs(
          server,
          1,
          `query { webhook(order: "headers.value") { id } }`
        )
      )
    ).toEqual(['webhook cannot be filtered or sorted by headers.value.'])
  })
})
