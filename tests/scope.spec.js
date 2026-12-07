const {
  models,
  deleteTables,
  resetDatabase,
  dbConfig,
} = require('./test-database.js')
const { getMetadataFromContext, executeAs } = require('./tools.js')
const { getApolloServer } = require('../lib/index')

jest.setTimeout(60000)

/**
 * Seeds (see ./seeders):
 * - webhook 1 and webhook 3 belong to user 1, webhook 2 to user 2;
 * - headers 1 and 2 belong to webhook 1;
 * - eventTypes 1 and 2 belong to webhook 1, 3 to webhook 2, 4 and 5 to webhook 3.
 */
let server = null

beforeAll(async () => {
  server = await getApolloServer({ dbConfig, getMetadataFromContext })
  await server.start()
})

beforeEach(async () => {
  await resetDatabase()
})

afterEach(async () => {
  await deleteTables()
})

afterAll(async () => {
  await server.stop()
  await models.sequelize.close()
})

const ids = (rows) => rows.map((row) => row.id).sort((a, b) => a - b)
const messages = (result) => (result.errors || []).map((e) => e.message)

describe('webhook stays in the scope of its context', () => {
  const list = `query { webhook(order: "id") { id url } webhookCount }`
  const update = `mutation webhookUpdate($webhook: webhookInput!) {
    webhookUpdate(webhook: $webhook) { id url securityMetadata }
  }`
  const create = `mutation webhookCreate($webhook: webhookInput!) {
    webhookCreate(webhook: $webhook) { id url securityMetadata }
  }`
  const remove = `mutation webhookDelete($id: Int!) { webhookDelete(id: $id) }`

  it('lists and counts only the webhooks of the scope', async () => {
    const result = await executeAs(server, 2, list)
    expect(result.errors).toBeUndefined()
    expect(ids(result.data.webhook)).toEqual([2])
    expect(result.data.webhookCount).toBe(1)

    const filtered = await executeAs(
      server,
      2,
      `query { webhook(where: { id: 1 }) { id } }`
    )
    expect(filtered.data.webhook).toEqual([])
  })

  it('lists nothing without securityMetadata', async () => {
    const result = await executeAs(server, null, list)
    expect(result.errors).toBeUndefined()
    expect(result.data.webhook).toEqual([])
    expect(result.data.webhookCount).toBe(0)
  })

  it('refuses to update a webhook of another scope, with the error of an unknown id', async () => {
    const result = await executeAs(server, 2, update, {
      webhook: { id: 1, url: 'https://elsewhere.example' },
    })
    const unknown = await executeAs(server, 2, update, {
      webhook: { id: 999, url: 'https://elsewhere.example' },
    })

    expect(messages(result)).toEqual(['webhook not found.'])
    expect(messages(unknown)).toEqual(messages(result))
    const webhook = await models.webhook.findByPk(1)
    expect(webhook.url).toBe('https://example.com/webhook')
  })

  it('updates a webhook of the scope', async () => {
    const result = await executeAs(server, 2, update, {
      webhook: { id: 2, url: 'https://mine.example' },
    })
    expect(result.errors).toBeUndefined()
    expect(result.data.webhookUpdate.url).toBe('https://mine.example')
  })

  it('ignores the securityMetadata of the update input', async () => {
    for (const securityMetadata of [{ userId: 2 }, null, {}]) {
      const result = await executeAs(server, 1, update, {
        webhook: { id: 1, url: 'https://moved.example', securityMetadata },
      })
      expect(result.errors).toBeUndefined()
      const webhook = await models.webhook.findByPk(1)
      expect(webhook.securityMetadata).toEqual({ userId: 1 })
    }
  })

  it('takes the securityMetadata of a new webhook from the context, never from the input', async () => {
    const result = await executeAs(server, 1, create, {
      webhook: { url: 'https://new.example', securityMetadata: { userId: 2 } },
    })
    expect(result.errors).toBeUndefined()
    const webhook = await models.webhook.findByPk(result.data.webhookCreate.id)
    expect(webhook.securityMetadata).toEqual({ userId: 1 })
  })

  it('refuses to delete a webhook of another scope, with the error of an unknown id', async () => {
    const result = await executeAs(server, 2, remove, { id: 1 })
    const unknown = await executeAs(server, 2, remove, { id: 999 })

    expect(messages(result)).toEqual(['webhook not found.'])
    expect(messages(unknown)).toEqual(messages(result))
    expect(await models.webhook.findByPk(1)).not.toBeNull()
    expect(await models.header.count({ where: { webhookId: 1 } })).toBe(2)
  })

  it('deletes a webhook of the scope', async () => {
    const result = await executeAs(server, 1, remove, { id: 3 })
    expect(result.errors).toBeUndefined()
    expect(await models.webhook.findByPk(3)).toBeNull()
  })
})

describe('header stays in the scope of its webhook', () => {
  const list = `query { header { id } headerCount }`
  const create = `mutation headerCreate($header: headerInput!) {
    headerCreate(header: $header) { id webhookId }
  }`
  const update = `mutation headerUpdate($header: headerInput!) {
    headerUpdate(header: $header) { id value webhookId }
  }`
  const remove = `mutation headerDelete($id: Int!) { headerDelete(id: $id) }`

  it('lists and counts only the headers of the webhooks of the scope', async () => {
    const other = await executeAs(server, 2, list)
    expect(other.errors).toBeUndefined()
    expect(other.data.header).toEqual([])
    expect(other.data.headerCount).toBe(0)

    const owner = await executeAs(server, 1, list)
    expect(ids(owner.data.header)).toEqual([1, 2])
    expect(owner.data.headerCount).toBe(2)
  })

  it('still lists the headers through the webhook', async () => {
    const result = await executeAs(
      server,
      1,
      `query { webhook(where: { id: 1 }) { headers { id } } }`
    )
    expect(result.errors).toBeUndefined()
    expect(ids(result.data.webhook[0].headers)).toEqual([1, 2])
  })

  it('refuses to create a header on a webhook of another scope', async () => {
    const result = await executeAs(server, 2, create, {
      header: { key: 'a', value: '1', webhookId: 1 },
    })
    expect(messages(result)).toEqual(['webhook not found.'])
    expect(await models.header.count()).toBe(2)
  })

  it('refuses to update a header of another scope, with the error of an unknown id', async () => {
    const result = await executeAs(server, 2, update, {
      header: { id: 1, value: 'changed' },
    })
    const unknown = await executeAs(server, 2, update, {
      header: { id: 999, value: 'changed' },
    })
    expect(messages(result)).toEqual(['header not found.'])
    expect(messages(unknown)).toEqual(messages(result))
    expect((await models.header.findByPk(1)).value).toBe('header-value-1')
  })

  it('refuses to move a header to a webhook of another scope', async () => {
    const result = await executeAs(server, 1, update, {
      header: { id: 1, webhookId: 2 },
    })
    expect(messages(result)).toEqual(['webhook not found.'])
    expect((await models.header.findByPk(1)).webhookId).toBe(1)

    const moved = await executeAs(server, 1, update, {
      header: { id: 1, webhookId: 3 },
    })
    expect(moved.errors).toBeUndefined()
    expect(moved.data.headerUpdate.webhookId).toBe(3)
  })

  it('refuses to delete a header of another scope, with the error of an unknown id', async () => {
    const result = await executeAs(server, 2, remove, { id: 1 })
    const unknown = await executeAs(server, 2, remove, { id: 999 })
    expect(messages(result)).toEqual(['header not found.'])
    expect(messages(unknown)).toEqual(messages(result))
    expect(await models.header.findByPk(1)).not.toBeNull()

    const own = await executeAs(server, 1, remove, { id: 1 })
    expect(own.errors).toBeUndefined()
    expect(await models.header.findByPk(1)).toBeNull()
  })
})

describe('eventType stays in the scope of its webhook', () => {
  const list = `query { eventType { id } }`
  const create = `mutation eventTypeCreate($eventType: eventTypeInput!) {
    eventTypeCreate(eventType: $eventType) { id webhookId }
  }`
  const update = `mutation eventTypeUpdate($eventType: eventTypeInput!) {
    eventTypeUpdate(eventType: $eventType) { id type webhookId }
  }`
  const remove = `mutation eventTypeDelete($id: Int!) { eventTypeDelete(id: $id) }`

  it('lists only the event types of the webhooks of the scope', async () => {
    const result = await executeAs(server, 2, list)
    expect(result.errors).toBeUndefined()
    expect(ids(result.data.eventType)).toEqual([3])

    const nobody = await executeAs(server, null, list)
    expect(nobody.data.eventType).toEqual([])
  })

  it('refuses to subscribe a webhook of another scope', async () => {
    const result = await executeAs(server, 2, create, {
      eventType: { type: 'publish', webhookId: 1 },
    })
    expect(messages(result)).toEqual(['webhook not found.'])
    expect(await models.eventType.count({ where: { webhookId: 1 } })).toBe(2)

    const own = await executeAs(server, 2, create, {
      eventType: { type: 'publish', webhookId: 2 },
    })
    expect(own.errors).toBeUndefined()
  })

  it('refuses to update an event type of another scope, or to move it there', async () => {
    const result = await executeAs(server, 2, update, {
      eventType: { id: 1, type: 'all' },
    })
    expect(messages(result)).toEqual(['eventType not found.'])
    expect((await models.eventType.findByPk(1)).type).toBe('publish')

    const moved = await executeAs(server, 2, update, {
      eventType: { id: 3, webhookId: 1 },
    })
    expect(messages(moved)).toEqual(['webhook not found.'])
    expect((await models.eventType.findByPk(3)).webhookId).toBe(2)
  })

  it('refuses to delete an event type of another scope', async () => {
    const result = await executeAs(server, 2, remove, { id: 1 })
    expect(messages(result)).toEqual(['eventType not found.'])
    expect(await models.eventType.findByPk(1)).not.toBeNull()

    const own = await executeAs(server, 2, remove, { id: 3 })
    expect(own.errors).toBeUndefined()
    expect(await models.eventType.findByPk(3)).toBeNull()
  })
})

describe('subscriptions stay in the scope of their context', () => {
  const { PubSub } = require('graphql-subscriptions')
  const { parse, subscribe } = require('graphql')

  it('only sends the events of the webhooks of the scope', async () => {
    let schema = null
    const pubSubInstance = new PubSub()
    const subscriptionServer = await getApolloServer({
      dbConfig,
      getMetadataFromContext,
      gsgParams: {
        pubSubInstance,
        apolloServerOptions: {
          plugins: [
            {
              async serverWillStart(service) {
                schema = service.schema
              },
            },
          ],
        },
      },
    })
    await subscriptionServer.start()

    const subscribeAs = (userId, query) =>
      subscribe({
        schema,
        document: parse(query),
        contextValue: { headers: { userid: String(userId) } },
      })
    const webhookEvents = await subscribeAs(
      2,
      `subscription { webhookUpdated { id } }`
    )
    const headerEvents = await subscribeAs(
      2,
      `subscription { headerUpdated { id } }`
    )

    // The PubSub iterator only listens once next() is called: ask for the
    // next events before publishing them.
    const nextWebhookEvent = webhookEvents.next()
    const nextHeaderEvent = headerEvents.next()

    const updateWebhook = `mutation webhookUpdate($webhook: webhookInput!) {
      webhookUpdate(webhook: $webhook) { id }
    }`
    // An event of user 1, then one of user 2: user 2 only receives its own.
    await executeAs(subscriptionServer, 1, updateWebhook, {
      webhook: { id: 1, url: 'https://one.example' },
    })
    await executeAs(subscriptionServer, 2, updateWebhook, {
      webhook: { id: 2, url: 'https://two.example' },
    })
    const event = await nextWebhookEvent
    expect(event.value.data.webhookUpdated.id).toBe(2)

    await executeAs(
      subscriptionServer,
      1,
      `mutation headerUpdate($header: headerInput!) { headerUpdate(header: $header) { id } }`,
      { header: { id: 1, value: 'changed' } }
    )
    const nothing = await Promise.race([
      nextHeaderEvent.then(() => 'event'),
      new Promise((resolve) => setTimeout(() => resolve('nothing'), 200)),
    ])
    expect(nothing).toBe('nothing')

    // Its own header event does reach user 1.
    const ownHeaderEvents = await subscribeAs(
      1,
      `subscription { headerUpdated { id } }`
    )
    const nextOwnHeaderEvent = ownHeaderEvents.next()
    await executeAs(
      subscriptionServer,
      1,
      `mutation headerUpdate($header: headerInput!) { headerUpdate(header: $header) { id } }`,
      { header: { id: 2, value: 'changed' } }
    )
    expect((await nextOwnHeaderEvent).value.data.headerUpdated.id).toBe(2)
    await ownHeaderEvents.return()

    await webhookEvents.return()
    await headerEvents.return()
    await subscriptionServer.stop()
  })
})
