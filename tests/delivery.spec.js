const fs = require('fs')
const path = require('path')
const { models, deleteTables, resetDatabase } = require('./test-database.js')
const { startFakeReceiver } = require('./fakeReceiver')
const verifyWebhookSignature = require('../examples/verifySignature')
const {
  createWebhookService,
  retryDueDeliveries,
  hasWebhookForEventType,
  hasWebhookForEvenType,
  isBlockedAddress,
  validateWebhookUrl,
} = require('../lib/index')

jest.setTimeout(60000)

/**
 * These tests use their own webhooks (userId 10 and up, event "order.paid")
 * so that the seeded webhooks are never called.
 */
const EVENT = 'order.paid'
const MINUTE = 60 * 1000

let receiver = null

beforeAll(async () => {
  receiver = await startFakeReceiver()
})

beforeEach(async () => {
  await resetDatabase()
  receiver.reset()
})

afterEach(async () => {
  await deleteTables()
})

afterAll(async () => {
  await receiver.close()
  await models.sequelize.close()
})

async function createWebhook({
  path: receiverPath = '/ok',
  url,
  securityMetadata = { userId: 10 },
  eventTypes = [EVENT],
  headers = [],
} = {}) {
  const webhook = await models.webhook.create({
    url: url || receiver.url(receiverPath),
    securityMetadata,
  })
  for (const type of eventTypes) {
    await models.eventType.create({ type, webhookId: webhook.id })
  }
  for (const header of headers) {
    await models.header.create({ ...header, webhookId: webhook.id })
  }
  return webhook
}

const service = (options = {}) =>
  createWebhookService({
    getScopeFromContext: (context) => context.scope,
    timeoutMs: 300,
    ...options,
  })

const context = (scope = { userId: 10 }) => ({ scope })
const event = (data = { orderId: 42 }, scope) => ({
  eventType: EVENT,
  context: context(scope),
  data,
})

describe('deliver', () => {
  it('sends the event to each webhook of the scope and records each delivery', async () => {
    const first = await createWebhook({ path: '/ok' })
    const second = await createWebhook({ path: '/ok', eventTypes: ['all'] })
    await createWebhook({ path: '/ok', eventTypes: ['order.refunded'] })
    await createWebhook({ path: '/ok', securityMetadata: { userId: 11 } })

    const results = await service().deliver(event())

    expect(results.map((r) => r.webhookId)).toEqual([first.id, second.id])
    expect(results.every((r) => r.succeeded && r.status === 'succeeded')).toBe(
      true
    )
    expect(receiver.requests).toHaveLength(2)
    expect(JSON.parse(receiver.requests[0].body)).toEqual({ orderId: 42 })

    const deliveries = await models.webhookDelivery.findAll({
      // Sent in parallel: the ids do not follow the order of the webhooks.
      order: [['webhookId', 'ASC']],
    })
    expect(deliveries).toHaveLength(2)
    expect(deliveries[0].get({ plain: true })).toMatchObject({
      webhookId: first.id,
      eventType: EVENT,
      payload: { orderId: 42 },
      status: 'succeeded',
      responseStatus: 200,
      responseBody: 'ok',
      attempt: 1,
      nextAttemptAt: null,
      isTest: false,
      error: null,
    })
    expect(deliveries[0].durationMs).toBeGreaterThanOrEqual(0)
  })

  it('sends one delivery to a webhook subscribed to the event and to all', async () => {
    const webhook = await createWebhook({ eventTypes: [EVENT, 'all'] })

    const results = await service().deliver(event())

    expect(results.map((r) => r.webhookId)).toEqual([webhook.id])
    expect(receiver.requests).toHaveLength(1)
    expect(await models.webhookDelivery.count()).toBe(1)
  })

  it('keeps the default of an option given as undefined', async () => {
    const webhook = await createWebhook({ path: '/error' })
    const webhooks = service({
      timeoutMs: undefined,
      retryDelaysMs: undefined,
      pauseAfterFailures: undefined,
      headerPrefix: undefined,
    })
    const start = Date.now()

    const [result] = await webhooks.deliver(event())

    expect(webhooks.options).toMatchObject({
      timeoutMs: 10000,
      pauseAfterFailures: 10,
      headerPrefix: 'X-Webhook',
    })
    expect(result.webhookId).toBe(webhook.id)
    expect(result.nextAttemptAt.getTime()).toBeGreaterThanOrEqual(
      start + MINUTE
    )
    expect(receiver.requests[0].headers['x-webhook-event']).toBe(EVENT)
  })

  it('stores a response body that holds a NUL character', async () => {
    await createWebhook({ path: '/nul' })

    const [result] = await service().deliver(event())

    expect(result.succeeded).toBe(true)
    const delivery = await models.webhookDelivery.findByPk(result.deliveryId)
    expect(delivery.responseBody).toBe('a\ufffdb')
  })

  it('does not throw when the webhook is deleted during its last send', async () => {
    const webhook = await createWebhook({ path: '/slow' })
    const sending = service({ retryDelaysMs: [] }).deliver(event())
    await new Promise((resolve) => setTimeout(resolve, 100))
    await webhook.destroy()

    const [result] = await sending

    expect(result).toMatchObject({ status: 'failed', succeeded: false })
  })

  it('keeps the status and the start of the body of a failed response', async () => {
    await createWebhook({ path: '/unauthorized' })
    await createWebhook({ path: '/error' })
    await createWebhook({ path: '/big' })
    await createWebhook({ path: '/redirect' })

    const results = await service({ retryDelaysMs: [] }).deliver(event())

    expect(results.map((r) => [r.status, r.responseStatus])).toEqual([
      ['failed', 401],
      ['failed', 500],
      ['succeeded', 200],
      ['failed', 302],
    ])
    const deliveries = await models.webhookDelivery.findAll({
      // Sent in parallel: the ids do not follow the order of the webhooks.
      order: [['webhookId', 'ASC']],
    })
    expect(deliveries[0].responseBody).toBe('Bad token')
    expect(deliveries[1].responseBody).toBe('Internal error')
    expect(deliveries[2].responseBody).toHaveLength(2048)
    // Redirects are not followed.
    expect(receiver.requests.filter((r) => r.path === '/ok')).toHaveLength(0)
  })

  it('stops waiting after the timeout', async () => {
    await createWebhook({ path: '/slow' })
    const startedAt = Date.now()
    const [result] = await service({
      timeoutMs: 200,
      retryDelaysMs: [],
    }).deliver(event())
    expect(Date.now() - startedAt).toBeLessThan(1500)
    expect(result.status).toBe('failed')
    expect(result.responseStatus).toBeNull()
    expect(result.error).toBe('No response within 200 ms.')
  })

  it('a failing webhook does not stop the others', async () => {
    await createWebhook({ url: 'http://127.0.0.1:1/closed' })
    await createWebhook({ path: '/slow' })
    const ok = await createWebhook({ path: '/ok' })

    const results = await service({ timeoutMs: 200 }).deliver(event())

    expect(results).toHaveLength(3)
    expect(results.find((r) => r.webhookId === ok.id).succeeded).toBe(true)
    expect(results.filter((r) => !r.succeeded)).toHaveLength(2)
  })

  it('adds the headers of the library after the custom headers', async () => {
    await createWebhook({
      headers: [
        { key: 'Authorization', value: 'Bearer token' },
        { key: 'X-Webhook-Signature', value: 'forged' },
      ],
    })
    await service().deliver(event())

    const { headers } = receiver.requests[0]
    const delivery = await models.webhookDelivery.findOne()
    expect(headers.authorization).toBe('Bearer token')
    expect(headers['content-type']).toBe('application/json')
    expect(headers['x-webhook-event']).toBe(EVENT)
    expect(headers['x-webhook-delivery']).toBe(String(delivery.id))
    expect(Number(headers['x-webhook-timestamp'])).toBeCloseTo(
      Date.now() / 1000,
      -1
    )
    expect(headers['x-webhook-signature']).toMatch(/^sha256=[0-9a-f]{64}$/)
  })

  it('uses the header prefix of the host', async () => {
    await createWebhook()
    await service({ headerPrefix: 'X-Teamstarter' }).deliver(event())
    const { headers } = receiver.requests[0]
    expect(headers['x-teamstarter-event']).toBe(EVENT)
    expect(headers['x-teamstarter-signature']).toMatch(/^sha256=/)
    expect(headers['x-webhook-event']).toBeUndefined()
  })

  it('reaches nothing when the scope is empty', async () => {
    await createWebhook()
    for (const scope of [null, undefined, []]) {
      expect(
        await service().deliver({
          eventType: EVENT,
          context: { scope },
          data: {},
        })
      ).toEqual([])
    }
    expect(receiver.requests).toHaveLength(0)
  })
})

describe('one scope rule for hasWebhookForEventType and deliver', () => {
  it('reaches the global webhooks when the scope lists them', async () => {
    // Only a global webhook is subscribed: the organization has none.
    const global = await createWebhook({ securityMetadata: { userId: null } })
    const globalAndOwn = (ctx) => [ctx.scope, { userId: null }]
    const webhooks = service({ getScopeFromContext: globalAndOwn })

    expect(
      await webhooks.hasWebhookForEventType({
        eventType: EVENT,
        context: context(),
      })
    ).toBe(true)
    const results = await webhooks.deliver(event())
    expect(results.map((r) => r.webhookId)).toEqual([global.id])

    expect(
      await webhooks.hasWebhookForEventType({
        eventType: 'order.refunded',
        context: context(),
      })
    ).toBe(false)
  })

  it('keeps hasWebhookForEvenType as a deprecated name of hasWebhookForEventType', async () => {
    expect(hasWebhookForEvenType).toBe(hasWebhookForEventType)
    await createWebhook()
    const has = hasWebhookForEventType((ctx) => ctx.scope)
    expect(await has({ eventType: EVENT, context: context() })).toBe(true)
  })
})

describe('signature', () => {
  it('is checked by the example code of the README', async () => {
    const webhook = await createWebhook()
    await service().deliver(event({ orderId: 7, label: 'Café' }))
    const { headers, body } = receiver.requests[0]

    expect(verifyWebhookSignature(webhook.secret, headers, body)).toBe(true)
    expect(verifyWebhookSignature('whsec_wrong', headers, body)).toBe(false)
    expect(verifyWebhookSignature(webhook.secret, headers, body + ' ')).toBe(
      false
    )
    expect(
      verifyWebhookSignature(
        webhook.secret,
        {
          ...headers,
          'x-webhook-timestamp': String(
            Number(headers['x-webhook-timestamp']) - 3600
          ),
        },
        body
      )
    ).toBe(false)
  })

  it('is the code of the README, word for word', () => {
    const readme = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8')
    const code = fs.readFileSync(
      path.join(__dirname, '../examples/verifySignature.js'),
      'utf8'
    )
    expect(readme).toContain(code.trim())
  })

  it('signs with the previous secret too while it is valid', async () => {
    const webhook = await createWebhook()
    const oldSecret = webhook.secret
    await webhook.update({
      secret: 'whsec_new',
      previousSecret: oldSecret,
      previousSecretExpiresAt: new Date(Date.now() + MINUTE),
    })
    await service().deliver(event())
    const first = receiver.requests[0]
    expect(first.headers['x-webhook-signature'].split(',')).toHaveLength(2)
    expect(verifyWebhookSignature('whsec_new', first.headers, first.body)).toBe(
      true
    )
    expect(verifyWebhookSignature(oldSecret, first.headers, first.body)).toBe(
      true
    )

    await webhook.update({
      previousSecretExpiresAt: new Date(Date.now() - 1000),
    })
    await service().deliver(event())
    const second = receiver.requests[1]
    expect(second.headers['x-webhook-signature'].split(',')).toHaveLength(1)
    expect(verifyWebhookSignature(oldSecret, second.headers, second.body)).toBe(
      false
    )
  })

  it('gives a secret to every new webhook', async () => {
    const webhook = await createWebhook()
    const other = await createWebhook()
    expect(webhook.secret).toMatch(/^whsec_[0-9a-f]{64}$/)
    expect(other.secret).not.toBe(webhook.secret)
  })

  it('gives a secret to the existing webhooks in the migration', async () => {
    const { Sequelize } = require('sequelize')
    const queryInterface = models.sequelize.getQueryInterface()
    const migrationsDir = path.join(__dirname, '../migrations')
    const files = fs.readdirSync(migrationsDir).sort()
    const run = (file) =>
      require(path.join(migrationsDir, file)).up(queryInterface, Sequelize)

    await deleteTables()
    const before = files.filter((file) => file < '20261207')
    const after = files.filter((file) => file >= '20261207')
    for (const file of before) {
      await run(file)
    }
    const now = new Date()
    await queryInterface.bulkInsert('webhook', [
      {
        url: 'https://a.example',
        securityMetadata: '{"userId":1}',
        createdAt: now,
        updatedAt: now,
      },
      {
        url: 'https://b.example',
        securityMetadata: '{"userId":2}',
        createdAt: now,
        updatedAt: now,
      },
    ])
    for (const file of after) {
      await run(file)
    }

    const webhooks = await models.webhook.findAll({ order: [['id', 'ASC']] })
    expect(webhooks.map((w) => w.state)).toEqual(['active', 'active'])
    expect(webhooks.map((w) => w.consecutiveFailures)).toEqual([0, 0])
    expect(webhooks.every((w) => /^whsec_[0-9a-f]{64}$/.test(w.secret))).toBe(
      true
    )
    expect(webhooks[0].secret).not.toBe(webhooks[1].secret)
  })
})

describe('retries and pause', () => {
  it('retries after 1 min, 10 min and 1 h, then marks the delivery failed and the webhook failing', async () => {
    const webhook = await createWebhook({ path: '/error' })
    const webhooks = service()
    const t0 = Date.now()

    const [first] = await webhooks.deliver(event())
    expect(first.status).toBe('pending')
    expect(first.attempt).toBe(1)
    expect(first.nextAttemptAt.getTime()).toBeGreaterThanOrEqual(t0 + MINUTE)
    expect(first.nextAttemptAt.getTime()).toBeLessThan(t0 + MINUTE + 5000)
    expect((await webhook.reload()).state).toBe('active')

    // Not due yet.
    expect(
      await webhooks.retryDueDeliveries({ now: new Date(t0 + 30 * 1000) })
    ).toEqual([])

    let now = new Date(t0 + 2 * MINUTE)
    let [retry] = await webhooks.retryDueDeliveries({ now })
    expect(retry).toMatchObject({ status: 'pending', attempt: 2 })
    expect(retry.nextAttemptAt.getTime()).toBe(now.getTime() + 10 * MINUTE)

    now = new Date(now.getTime() + 11 * MINUTE)
    ;[retry] = await webhooks.retryDueDeliveries({ now })
    expect(retry).toMatchObject({ status: 'pending', attempt: 3 })
    expect(retry.nextAttemptAt.getTime()).toBe(now.getTime() + 60 * MINUTE)

    now = new Date(now.getTime() + 61 * MINUTE)
    ;[retry] = await webhooks.retryDueDeliveries({ now })
    expect(retry).toMatchObject({
      status: 'failed',
      attempt: 4,
      nextAttemptAt: null,
    })
    expect(retry.deliveryId).toBe(first.deliveryId)

    await webhook.reload()
    expect(webhook.state).toBe('failing')
    expect(webhook.consecutiveFailures).toBe(1)
    expect(receiver.requests).toHaveLength(4)
    // Same delivery id on every attempt.
    expect(
      new Set(receiver.requests.map((r) => r.headers['x-webhook-delivery']))
        .size
    ).toBe(1)
  })

  it('makes the webhook active again at the first success', async () => {
    const webhook = await createWebhook({ path: '/error' })
    await service({ retryDelaysMs: [] }).deliver(event())
    await webhook.reload()
    expect(webhook.state).toBe('failing')

    await webhook.update({ url: receiver.url('/ok') })
    await service().deliver(event())
    await webhook.reload()
    expect(webhook.state).toBe('active')
    expect(webhook.consecutiveFailures).toBe(0)
  })

  it('pauses the webhook at the 10th failed delivery in a row, and sends it nothing more', async () => {
    const webhook = await createWebhook({ path: '/error' })
    const onWebhookPaused = jest.fn()
    const webhooks = service({ retryDelaysMs: [], onWebhookPaused })

    for (let i = 1; i <= 9; i++) {
      await webhooks.deliver(event({ i }))
    }
    await webhook.reload()
    expect(webhook.state).toBe('failing')
    expect(webhook.consecutiveFailures).toBe(9)
    expect(onWebhookPaused).not.toHaveBeenCalled()

    await webhooks.deliver(event({ i: 10 }))
    await webhook.reload()
    expect(webhook.state).toBe('paused')
    expect(webhook.pausedAt).not.toBeNull()
    expect(onWebhookPaused).toHaveBeenCalledTimes(1)
    const { webhook: pausedWebhook, lastDelivery } =
      onWebhookPaused.mock.calls[0][0]
    expect(pausedWebhook.id).toBe(webhook.id)
    expect(pausedWebhook.state).toBe('paused')
    expect(lastDelivery.payload).toEqual({ i: 10 })

    expect(await webhooks.deliver(event({ i: 11 }))).toEqual([])
    expect(
      await webhooks.hasWebhookForEventType({
        eventType: EVENT,
        context: context(),
      })
    ).toBe(false)
    expect(receiver.requests).toHaveLength(10)
  })

  it('honours pauseAfterFailures', async () => {
    const webhook = await createWebhook({ path: '/error' })
    const webhooks = service({ retryDelaysMs: [], pauseAfterFailures: 2 })
    await webhooks.deliver(event())
    await webhooks.deliver(event())
    expect((await webhook.reload()).state).toBe('paused')
  })

  it('does not send the due retries of a paused webhook', async () => {
    const webhook = await createWebhook({ path: '/error' })
    const webhooks = service()
    const [first] = await webhooks.deliver(event())
    await webhook.update({ state: 'paused' })

    const [retry] = await webhooks.retryDueDeliveries({
      now: new Date(Date.now() + 2 * MINUTE),
    })
    expect(retry).toMatchObject({
      deliveryId: first.deliveryId,
      status: 'failed',
      error: 'The webhook is paused.',
    })
    expect(receiver.requests).toHaveLength(1)
  })

  it('sends a due retry only once when two workers run at the same time', async () => {
    await createWebhook({ path: '/error' })
    const webhooks = service()
    await webhooks.deliver(event())
    const now = new Date(Date.now() + 2 * MINUTE)

    const [a, b] = await Promise.all([
      webhooks.retryDueDeliveries({ now }),
      webhooks.retryDueDeliveries({ now }),
    ])
    expect(a.length + b.length).toBe(1)
    expect(receiver.requests).toHaveLength(2)
  })

  it('is also exported as retryDueDeliveries(options)', async () => {
    await createWebhook({ path: '/error' })
    await service().deliver(event())
    const results = await retryDueDeliveries({
      getScopeFromContext: () => null,
      now: new Date(Date.now() + 2 * MINUTE),
      limit: 10,
    })
    expect(results).toHaveLength(1)
    expect(results[0].attempt).toBe(2)
  })
})

describe('attempts', () => {
  const plain = (delivery) => delivery.get({ plain: true })

  it('a delivery that succeeds keeps its one attempt', async () => {
    const webhook = await createWebhook({ path: '/ok' })
    const before = Date.now()

    const [result] = await service().deliver(event())

    const delivery = await models.webhookDelivery.findByPk(result.deliveryId)
    expect(delivery.webhookId).toBe(webhook.id)
    expect(delivery.attempts).toHaveLength(1)
    const [only] = delivery.attempts
    expect(only).toEqual({
      attempt: 1,
      at: expect.any(String),
      responseStatus: 200,
      durationMs: delivery.durationMs,
      error: null,
    })
    expect(Date.parse(only.at)).toBeGreaterThanOrEqual(before)
    expect(Date.parse(only.at)).toBeLessThanOrEqual(Date.now())
    // The body stays on the row, for the last attempt only.
    expect(delivery.responseBody).toBe('ok')
    expect(result.attempts).toEqual(delivery.attempts)
  })

  it('a delivery that fails, then succeeds at the second retry, keeps its three attempts in order', async () => {
    const webhook = await createWebhook({ path: '/error' })
    const webhooks = service()
    const t0 = Date.now()

    const [first] = await webhooks.deliver(event())
    const firstRetry = new Date(t0 + 2 * MINUTE)
    await webhooks.retryDueDeliveries({ now: firstRetry })
    await webhook.update({ url: receiver.url('/ok') })
    const secondRetry = new Date(firstRetry.getTime() + 11 * MINUTE)
    const [last] = await webhooks.retryDueDeliveries({ now: secondRetry })

    expect(last).toMatchObject({
      deliveryId: first.deliveryId,
      status: 'succeeded',
      attempt: 3,
    })
    const delivery = await models.webhookDelivery.findByPk(first.deliveryId)
    expect(delivery.attempts.map((a) => a.attempt)).toEqual([1, 2, 3])
    expect(delivery.attempts.map((a) => a.responseStatus)).toEqual([
      500, 500, 200,
    ])
    expect(delivery.attempts.map((a) => a.error)).toEqual([null, null, null])
    expect(Date.parse(delivery.attempts[0].at)).toBeGreaterThanOrEqual(t0)
    expect(Date.parse(delivery.attempts[0].at)).toBeLessThan(t0 + MINUTE)
    expect(delivery.attempts[1].at).toBe(firstRetry.toISOString())
    expect(delivery.attempts[2].at).toBe(secondRetry.toISOString())
    expect(
      delivery.attempts.every((a) => typeof a.durationMs === 'number')
    ).toBe(true)
    expect(last.attempts).toEqual(delivery.attempts)
    expect(receiver.requests).toHaveLength(3)
  })

  it('keeps the error of an attempt that got no response', async () => {
    const webhook = await createWebhook({ path: '/slow' })
    const [result] = await service({ retryDelaysMs: [] }).deliver(event())
    expect(result.status).toBe('failed')
    expect(result.attempts).toEqual([
      {
        attempt: 1,
        at: expect.any(String),
        responseStatus: null,
        durationMs: expect.any(Number),
        error: expect.any(String),
      },
    ])
    expect(result.attempts[0].error).toBe(result.error)
    expect(result.webhookId).toBe(webhook.id)
  })

  it('adds no attempt when a due retry is dropped because the webhook is paused', async () => {
    const webhook = await createWebhook({ path: '/error' })
    const webhooks = service()
    const [first] = await webhooks.deliver(event())
    await webhook.update({ state: 'paused' })

    const [retry] = await webhooks.retryDueDeliveries({
      now: new Date(Date.now() + 2 * MINUTE),
    })
    expect(retry.status).toBe('failed')
    expect(retry.attempts).toHaveLength(1)
    const delivery = await models.webhookDelivery.findByPk(first.deliveryId)
    expect(delivery.attempts.map((a) => a.responseStatus)).toEqual([500])
  })

  it('sendTest and resendDelivery record their attempt', async () => {
    const webhook = await createWebhook({ path: '/ok' })
    const webhooks = service()
    const test = await webhooks.sendTest(webhook, {
      eventType: EVENT,
      data: { test: true },
    })
    expect((await test.reload()).attempts).toMatchObject([
      { attempt: 1, responseStatus: 200 },
    ])
    const copy = await webhooks.resendDelivery(test)
    expect((await copy.reload()).attempts).toMatchObject([
      { attempt: 1, responseStatus: 200 },
    ])
    // The original keeps its own attempts.
    expect((await test.reload()).attempts).toHaveLength(1)
  })

  it('a delivery sent before the migration reads []', async () => {
    const { Sequelize } = require('sequelize')
    const queryInterface = models.sequelize.getQueryInterface()
    const migrationsDir = path.join(__dirname, '../migrations')
    const files = fs.readdirSync(migrationsDir).sort()
    const run = (file) =>
      require(path.join(migrationsDir, file)).up(queryInterface, Sequelize)
    const migration = '20261216120000-add-webhook-delivery-attempts.js'
    expect(files).toContain(migration)

    await deleteTables()
    for (const file of files.filter((file) => file < migration)) {
      await run(file)
    }
    const now = new Date()
    await queryInterface.bulkInsert('webhookDelivery', [
      {
        webhookId: 1,
        eventType: EVENT,
        payload: '{"orderId":1}',
        status: 'succeeded',
        responseStatus: 200,
        attempt: 1,
        isTest: false,
        createdAt: now,
        updatedAt: now,
      },
    ])
    for (const file of files.filter((file) => file >= migration)) {
      await run(file)
    }

    const [old] = await models.webhookDelivery.findAll()
    expect(old.getDataValue('attempts')).toEqual([])
    expect(old.attempts).toEqual([])
    expect(plain(old).attempts).toEqual([])
    expect(old.toJSON().attempts).toEqual([])
  })
})

describe('webhook URLs', () => {
  it('refuses private, loopback, link-local and metadata addresses', () => {
    for (const address of [
      '127.0.0.1',
      '10.1.2.3',
      '172.16.0.1',
      '172.31.255.255',
      '192.168.1.1',
      '169.254.169.254',
      '0.0.0.0',
      '::1',
      '::',
      'fc00::1',
      'fd00:ec2::254',
      'fe80::1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
      '::ffff:169.254.169.254',
      '100.100.100.200',
      '100.64.0.1',
      '198.18.0.1',
      '224.0.0.1',
      '255.255.255.255',
      '64:ff9b::a9fe:a9fe',
      '64:ff9b::127.0.0.1',
      '2002:7f00:1::',
      '2002:a9fe:a9fe::1',
      '2001:0:4136:e378::1',
      'ff02::1',
    ]) {
      expect([address, isBlockedAddress(address)]).toEqual([address, true])
    }
    for (const address of [
      '8.8.8.8',
      '172.32.0.1',
      '1.1.1.1',
      '2606:4700::1111',
      '100.128.0.1',
      '64:ff9b::808:808',
      '2002:808:808::1',
    ]) {
      expect([address, isBlockedAddress(address)]).toEqual([address, false])
    }
  })

  it('checks the URL when the options ask for it', async () => {
    await expect(
      validateWebhookUrl('http://example.com', { requireHttps: true })
    ).rejects.toThrow('must start with https://')
    await expect(
      validateWebhookUrl('not a url', { requireHttps: true })
    ).rejects.toThrow('not a valid URL')
    await expect(
      validateWebhookUrl('https://127.0.0.1/hook', {
        blockPrivateAddresses: true,
      })
    ).rejects.toThrow('private address')
    await expect(
      validateWebhookUrl('https://[::1]/hook', { blockPrivateAddresses: true })
    ).rejects.toThrow('private address')
    await expect(
      validateWebhookUrl('https://localhost/hook', {
        blockPrivateAddresses: true,
      })
    ).rejects.toThrow('private address')
    // Without options, nothing is checked (as before 4.2).
    await expect(validateWebhookUrl('oklm.com')).resolves.toBeNull()
  })

  it('refuses to send to such URLs, after DNS resolution', async () => {
    await createWebhook({ url: 'http://localhost:1/hook' })
    await createWebhook({ url: 'http://127.0.0.1:1/hook' })
    await createWebhook({ url: receiver.url('/ok') })
    const results = await service({
      blockPrivateAddresses: true,
      retryDelaysMs: [],
    }).deliver(event())
    expect(results.map((r) => r.status)).toEqual(['failed', 'failed', 'failed'])
    expect(results.every((r) => /private address/.test(r.error))).toBe(true)
    expect(receiver.requests).toHaveLength(0)

    const https = await service({
      requireHttps: true,
      retryDelaysMs: [],
    }).deliver(event())
    expect(https.every((r) => /https:\/\//.test(r.error))).toBe(true)
  })
})
