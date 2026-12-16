# graphql-web-hook

[![Node CI](https://github.com/teamstarter/graphql-web-hooks/actions/workflows/nodejs.yml/badge.svg)](https://github.com/teamstarter/graphql-web-hooks/actions/workflows/nodejs.yml)
[![npm](https://img.shields.io/npm/v/@teamstarter/graphql-web-hook)](https://www.npmjs.com/package/@teamstarter/graphql-web-hook)

Webhooks for a GraphQL API: your users register the URLs that receive the events of your application, and the library sends them, signed, with retries.

It gives you:

- a GraphQL server to manage the webhooks, their headers and the events they receive, built with [graphql-sequelize-generator](https://github.com/teamstarter/graphql-sequelize-generator) (GSG) on [Apollo Server 4](https://www.apollographql.com/docs/apollo-server/);
- a scope on every action: a request only reaches the webhooks of its owner (an organization, a user...);
- hooks before and after each action;
- a service that sends the events: one recorded delivery per webhook, an HMAC signature, retries after 1 min, 10 min and 1 h, and a pause after 10 failed deliveries in a row;
- the mutations of a settings page: save in one transaction, send a test, resend, rotate the secret, pause and resume;
- optional protections of the URLs (HTTPS only, no private address) and of the header values (write-only);
- a `gwh migrate` command for its tables, on SQLite or PostgreSQL.

This README is the reference documentation. The [older online documentation](https://teamstarter.github.io/gwh-documentation/) predates version 4.1.

## Contents

- [Requirements](#requirements)
- [Installation](#installation)
- [Database](#database)
- [Quick start](#quick-start)
- [Server options](#server-options)
- [Scope](#scope)
- [Hooks](#hooks)
- [Protecting the server](#protecting-the-server)
- [Subscriptions](#subscriptions)
- [GraphQL API](#graphql-api)
- [Settings page](#settings-page)
- [Sending events](#sending-events)
- [Other exports](#other-exports)
- [Data model](#data-model)
- [Upgrading](#upgrading)
- [Development](#development)

## Requirements

- Node 18 or later. The CI runs on Node 24.
- A database supported by Sequelize 6. The tests run on SQLite and PostgreSQL.
- Apollo Server 4 and graphql-sequelize-generator 9 (tested with 9.6.1).

## Installation

```bash
yarn add @teamstarter/graphql-web-hook
```

with its peer dependencies, and the driver of your database (`pg` or `sqlite3`):

```bash
yarn add @apollo/server @teamstarter/graphql-sequelize-generator graphql graphql-relay graphql-sequelize sequelize pg
```

`@apollo/client` is only needed for `getNewClient`.

## Database

The library has four tables: `webhook`, `header`, `eventType` and `webhookDelivery` (see [Data model](#data-model)). Create them, and update them after each upgrade, with:

```bash
npx gwh migrate ./config/gwh-database.js
```

The config file exports the [Sequelize options](https://sequelize.org/docs/v6/getting-started/) of the database, or one entry per `NODE_ENV`, like the config of sequelize-cli:

```js
// config/gwh-database.js
module.exports = {
  development: { dialect: 'sqlite', storage: 'data/gwh.sqlite' },
  production: {
    dialect: 'postgres',
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  },
}
```

- A relative path is read from the current folder.
- The applied migrations are recorded in the `gnj_sequelize_meta` table: running the command again only applies the new ones.
- A separate database keeps these tables apart from the ones of your application.
- The migrations are additive. Run them before you deploy the new version of the library.

## Quick start

```js
const http = require('http')
const express = require('express')
const cors = require('cors')
const { json } = require('body-parser')
const { expressMiddleware } = require('@apollo/server/express4')
const { getApolloServer } = require('@teamstarter/graphql-web-hook')
const dbConfig = require('./config/gwh-database.js')

async function start() {
  const server = await getApolloServer({
    dbConfig,
    // The webhooks a request can reach: those of its organization.
    getMetadataFromContext: (context) =>
      context.user ? { organizationId: context.user.organizationId } : null,
  })
  await server.start()

  const app = express()
  app.use(
    '/graphql',
    cors(),
    json(),
    expressMiddleware(server, {
      // Your authentication. The context is what getMetadataFromContext receives.
      context: async ({ req }) => ({ user: await authenticate(req) }),
    })
  )
  http.createServer(app).listen(8080)
}

start()
```

A user of organization 1 can now manage the webhooks of organization 1, and only them:

```graphql
mutation {
  webhookSave(
    webhook: {
      name: "CRM"
      url: "https://crm.example.com/hooks"
      eventTypes: ["project.published"]
      headers: [{ key: "Authorization", value: "Bearer ..." }]
    }
  ) {
    webhook {
      id
      state
    }
    secret
  }
}
```

and your application sends its events with [`createWebhookService`](#sending-events):

```js
await webhooks.deliver({ eventType: 'project.published', context, data })
```

## Server options

`getApolloServer(options)` returns a promise of an `ApolloServer`. Every option but `getMetadataFromContext` is optional.

| Option                                           | Default                        | Description                                                                                                                                                                                                     |
| ------------------------------------------------ | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getMetadataFromContext(context)`                | required                       | The `securityMetadata` of the webhooks a request can reach. It may be async. See [Scope](#scope).                                                                                                               |
| `dbConfig`                                       |                                | Sequelize options, or one entry per `NODE_ENV`, as for [`gwh migrate`](#database).                                                                                                                              |
| `sequelizeInstance`                              |                                | A Sequelize instance to use instead of `dbConfig`.                                                                                                                                                              |
| `hooks`                                          | `{}`                           | Functions called before and after each action. See [Hooks](#hooks).                                                                                                                                             |
| `gsgParams`                                      | `{}`                           | Passed as it is, last, to `generateApolloServer` of GSG (`apolloServerOptions`, `pubSubInstance`, `wsServer`, `useServerOptions`, `globalPreCallback`...). See [Protecting the server](#protecting-the-server). |
| `apolloServerOptions`                            | `{}`                           | Options of `new ApolloServer()`. With `gsgParams.apolloServerOptions` too, both are used: the keys of `gsgParams` win, and the plugins of both are kept.                                                        |
| `pubSubInstance`, `wsServer`, `useServerOptions` |                                | The subscriptions. See [Subscriptions](#subscriptions).                                                                                                                                                         |
| `customMutations`                                |                                | Extra mutations, passed to GSG.                                                                                                                                                                                 |
| `requireHttps`                                   | `false`                        | Only accept `https://` URLs. See [Webhook URLs](#webhook-urls).                                                                                                                                                 |
| `blockPrivateAddresses`                          | `false`                        | Refuse the URLs of private, loopback and link-local addresses. See [Webhook URLs](#webhook-urls).                                                                                                               |
| `maskHeaderValues`                               | `false`                        | Header values are write-only. See [Settings page](#settings-page).                                                                                                                                              |
| `webhookService`                                 | a service with default options | The service of `createWebhookService`, used by `webhookSendTest` and the resends, so that they send like your application does.                                                                                 |

The Sequelize models are created once per process, by the first function that needs them (`getApolloServer`, `createWebhookService`, `getModels`...): the database given to the later ones is ignored.

## Scope

Every webhook has a `securityMetadata` object, computed by the host from the request context with `getMetadataFromContext(context)`, which may be async. A request only reaches the webhooks whose `securityMetadata` holds every key of the metadata of the request, with the same value:

- `{ organizationId: 1 }` reaches the webhooks of organization 1;
- `{ organizationId: null }` reaches the global webhooks;
- `null` or `undefined` reaches nothing;
- `{}` reaches every webhook: only return it for a context that may see them all.

The rule applies to every action (list, count, create, update, delete) of `webhook`, of `header` and `eventType` through their webhook, and of `webhookDelivery`. A row out of the scope gives the error of an unknown id (`webhook not found.`, `header not found.`, `eventType not found.`). The `securityMetadata` of a webhook always comes from `getMetadataFromContext`: the one given in the input of `webhookCreate` or `webhookUpdate` is ignored. Subscribers only receive the events of the webhooks of their scope.

## Hooks

`getApolloServer({ hooks })` accepts hooks for `webhook`, `header` and `eventType`, with the same keys:

```js
const hooks = {
  webhook: {
    list: { before, after }, // before({ findOptions, args, context, info }) may return findOptions
    create: { before, after }, // before({ source, args, context, info }) may return the attributes
    update: { before, after }, // before({ source, args, context, info }) may return the attributes
    delete: { before, after }, // before({ where, source, args, context, info }) may return the where
  },
  header: {
    /* same keys */
  },
  eventType: {
    /* same keys */
  },
}
```

- Every hook is awaited. A hook that throws stops the action, with its error.
- A `before` hook may return a new value, which replaces the current one. When it returns nothing, the value is kept.
- The scope is applied after the `before` hooks: a hook can narrow what a request reaches, never widen it.
- The `after` hooks receive `createdEntity`, `updatedEntity` (with `previousPropertiesSnapshot`) or `deletedEntity`, or the `result` of the list.
- `webhookSave` calls the `create` or `update` hooks of `webhook`, and the hooks of the headers and event types it creates, changes or deletes: the `before` hooks in its transaction (one that throws cancels the whole save), the `after` hooks once it is committed. An `update.before` hook of `webhook` may change the id of the webhook to save.
- An unknown key (for example `webhook.create.afterCreate`) is ignored, with a warning when the server starts.

## Protecting the server

The scope says which webhooks a request reaches; your own rules say who may manage them. Add them with an Apollo plugin, in `gsgParams.apolloServerOptions.plugins`. Its `serverWillStart({ schema })` receives the whole schema, and can wrap each root field:

```js
const { defaultFieldResolver } = require('graphql')

// Only the admins of an organization manage its webhooks.
const onlyAdmins = {
  async serverWillStart({ schema }) {
    for (const type of [schema.getQueryType(), schema.getMutationType()]) {
      for (const field of Object.values(type.getFields())) {
        const resolve = field.resolve || defaultFieldResolver
        field.resolve = (source, args, context, info) => {
          if (!context.user || !context.user.isAdmin) {
            throw new Error('Forbidden')
          }
          return resolve(source, args, context, info)
        }
      }
    }
  },
}

const server = await getApolloServer({
  dbConfig,
  getMetadataFromContext,
  gsgParams: { apolloServerOptions: { plugins: [onlyAdmins] } },
})
```

## Subscriptions

GSG publishes the changes of the webhooks when it has a `PubSub` and a WebSocket server (also accepted in `gsgParams`):

```js
const { WebSocketServer } = require('ws')
const { PubSub } = require('graphql-subscriptions')

const httpServer = http.createServer(app)
const server = await getApolloServer({
  dbConfig,
  getMetadataFromContext,
  pubSubInstance: new PubSub(),
  wsServer: new WebSocketServer({ server: httpServer, path: '/graphql' }),
  // The context of a subscription, given to getMetadataFromContext.
  useServerOptions: {
    context: async (ctx) => ({
      user: await authenticateToken(ctx.connectionParams?.authToken),
    }),
  },
})
```

The subscriptions are `webhookCreated`, `webhookUpdated`, `webhookDeleted`, `headerUpdated` and `headerDeleted`. A subscriber only receives the events of the webhooks of its scope.

## GraphQL API

The queries take the arguments of GSG: `id`, `where` (a Sequelize where, in JSON), `order` (`"name"`, `"reverse:createdAt"`), `limit` and `offset`.

| Query                                     | Returns                                                            |
| ----------------------------------------- | ------------------------------------------------------------------ |
| `webhook`, `webhookCount`                 | The webhooks, with their `headers`, `eventTypes` and `deliveries`. |
| `header`, `headerCount`                   | The headers.                                                       |
| `eventType`                               | The event types.                                                   |
| `webhookDelivery`, `webhookDeliveryCount` | The deliveries.                                                    |

| Mutation                                                                                                                                     | Does                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `webhookCreate`, `webhookUpdate`, `webhookDelete`                                                                                            | One webhook. Deleting it deletes its headers and event types. |
| `headerCreate`, `headerUpdate`, `headerDelete`                                                                                               | One header of a webhook.                                      |
| `eventTypeCreate`, `eventTypeUpdate`, `eventTypeDelete`                                                                                      | One event type of a webhook. `all` receives every event.      |
| `webhookSave`, `webhookSendTest`, `webhookSecretRotate`, `webhookPause`, `webhookResume`, `webhookDeliveryResend`, `webhookDeliveriesResend` | See [Settings page](#settings-page).                          |

The fields a webhook manages itself (`securityMetadata`, `state`, the secrets, `consecutiveFailures`, `pausedAt`) are ignored in the inputs.

## Settings page

With the same scope as the other actions, the server offers what a settings page needs:

| Field                                                                | What it does                                                                                                                                                                                                |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `webhookDelivery`, `webhookDeliveryCount`, `webhook { deliveries }`  | Read the deliveries. Filter with `where` (`webhookId`, `status`, `eventType`, `isTest`, `createdAt`...) and sort with `order`.                                                                              |
| `webhookSave(webhook: { id, name, url, headers, eventTypes })`       | Creates or changes a webhook with its headers and event types, in one transaction. Returns `{ webhook, secret }`: the secret only on creation. A header given with its `id` and no `value` keeps its value. |
| `webhookSendTest(webhookId, eventType, data)`                        | Sends to this webhook only, right now, without retry. The delivery is marked `isTest` and does not change the state of the webhook.                                                                         |
| `webhookDeliveryResend(id)`, `webhookDeliveriesResend(where, limit)` | Send the same body again, as new deliveries (at most 100 at once). Refused, or skipped, while the webhook is paused.                                                                                        |
| `webhookSecretRotate(id)`                                            | A new secret, returned once. The previous one keeps signing for 24 hours.                                                                                                                                   |
| `webhookPause(id)`, `webhookResume(id)`                              | Pause and resume the webhook.                                                                                                                                                                               |

The secret of a webhook is never readable through the `webhook` type: only `webhookSave` (on creation) and `webhookSecretRotate` return it. A webhook created with `webhookCreate` has a secret too: rotate it to read one.

`getApolloServer` options for this page:

- `webhookService`: the service of `createWebhookService`, so that `webhookSendTest` and the resends send like the host does (prefix, timeout, retries, `onWebhookPaused`). Without it, a service with the default options is used.
- `maskHeaderValues` (off by default): a header value cannot be read anymore. It reads as `••••` and its last 4 characters (`••••` alone for 4 characters or less), is only written, and cannot be used to filter or sort.

## Sending events

`createWebhookService` sends the events of the host to its webhooks. Each webhook gets its own delivery, recorded in the `webhookDelivery` table, signed, retried, and the webhook is paused after repeated failures.

```js
const { createWebhookService } = require('@teamstarter/graphql-web-hook')

const webhooks = createWebhookService({
  // Which webhooks receive the events of a context: one securityMetadata, or a list.
  getScopeFromContext: (context) => [
    { organizationId: context.organizationId },
    { organizationId: null }, // the global webhooks
  ],
  headerPrefix: 'X-Webhook', // default
  timeoutMs: 10000, // default
  retryDelaysMs: [60000, 600000, 3600000], // default: 1 min, 10 min, 1 h
  pauseAfterFailures: 10, // default
  onWebhookPaused: async ({ webhook, lastDelivery }) => {
    // Tell the owner of the webhook, for example by e-mail.
  },
  requireHttps: false, // default
  blockPrivateAddresses: false, // default
})

if (
  await webhooks.hasWebhookForEventType({
    eventType: 'project.published',
    context,
  })
) {
  const results = await webhooks.deliver({
    eventType: 'project.published',
    context,
    data,
  })
  // One result per webhook: { webhookId, deliveryId, status, succeeded, responseStatus, durationMs, error, attempt, nextAttemptAt, attempts }
}
```

- `hasWebhookForEventType` and `deliver` use the same rule, `getScopeFromContext`. A webhook receives the events it is subscribed to, or every event with the `all` event type. A paused webhook receives nothing.
- A send succeeds on a 2xx response within `timeoutMs`. Redirects are not followed. The status, the first 2 KB of the body and the duration of the response are kept on the delivery.
- Each attempt (the first send, each retry, a resend, a test send) is also appended to the `attempts` of its delivery, oldest first: `{ attempt, at, responseStatus, durationMs, error }`, where `at` is when the attempt started (ISO 8601). The body is kept for the last attempt only.
- A failing webhook never stops the others, and `deliver` never throws because of a receiver.
- The body of the request is `data`, in JSON.
- The service uses the models of `getApolloServer`. In a process without the server (a worker), give it `dbConfig` or `sequelizeInstance`.
- An option given as `undefined` keeps its default.

### Headers and signature

Every request carries:

| Header               | Value                                                                                                                                                                                                                 |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Content-Type`       | `application/json`                                                                                                                                                                                                    |
| `<prefix>-Event`     | The event type.                                                                                                                                                                                                       |
| `<prefix>-Delivery`  | The id of the delivery: the same on each retry.                                                                                                                                                                       |
| `<prefix>-Timestamp` | The time of the send, in seconds since 1970.                                                                                                                                                                          |
| `<prefix>-Signature` | `sha256=` and the HMAC SHA-256, in hex, of `<timestamp>.<body>` with the secret of the webhook. After a rotation, a second `sha256=...` follows, separated by a comma, signed with the previous secret, for 24 hours. |

The custom headers of the webhook are sent too, but cannot replace these. The receiver checks the signature with the raw body, before parsing it:

```js
const crypto = require('crypto')

/**
 * Checks the signature of a webhook delivery, on the receiver side.
 *
 * @param {string} secret The signing secret of the webhook (whsec_...).
 * @param {object} headers The request headers, with lower-case names.
 * @param {string} rawBody The request body, exactly as received.
 * @param {object} [options]
 * @param {string} [options.prefix] The header prefix, in lower case.
 * @param {number} [options.toleranceSeconds] Maximum age of a delivery.
 * @returns {boolean} true when one of the signatures matches.
 */
function verifyWebhookSignature(
  secret,
  headers,
  rawBody,
  { prefix = 'x-webhook', toleranceSeconds = 300 } = {}
) {
  const timestamp = headers[`${prefix}-timestamp`]
  const signatures = headers[`${prefix}-signature`]
  if (!timestamp || !signatures) {
    return false
  }
  // Refuses old deliveries, so that a captured request cannot be replayed.
  const age = Math.abs(Date.now() / 1000 - Number(timestamp))
  if (!Number.isFinite(age) || age > toleranceSeconds) {
    return false
  }
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex')
  // During a rotation, the header holds one signature per valid secret.
  return signatures.split(',').some((signature) => {
    const [scheme, value] = signature.trim().split('=')
    return (
      scheme === 'sha256' &&
      typeof value === 'string' &&
      value.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(value), Buffer.from(expected))
    )
  })
}

module.exports = verifyWebhookSignature
```

With Express, keep the raw body for the check:

```js
app.post('/hooks', express.raw({ type: 'application/json' }), (req, res) => {
  const rawBody = req.body.toString('utf8')
  if (
    !verifyWebhookSignature(process.env.WEBHOOK_SECRET, req.headers, rawBody)
  ) {
    return res.sendStatus(401)
  }
  const event = JSON.parse(rawBody)
  // ...
  res.sendStatus(200)
})
```

### Retries and pause

The library has no scheduler. A failed send is retried after 1 min, 10 min and 1 h (`retryDelaysMs`); the host sends the due retries from its own jobs:

```js
// Every minute, for example.
await webhooks.retryDueDeliveries({ now: new Date(), limit: 100 })
```

A delivery is claimed before it is sent, so two workers never send it twice. The state of a webhook follows its deliveries:

- `active`: the last delivery succeeded. The first success brings a webhook back to `active` and its `consecutiveFailures` to 0.
- `failing`: a delivery failed after its last retry.
- `paused`: `pauseAfterFailures` deliveries (10 by default) failed in a row, or someone paused it. A paused webhook receives nothing, its due retries are dropped, and `onWebhookPaused` is called once.

### Webhook URLs

Two options, off by default, of `createWebhookService` and `getApolloServer`:

- `requireHttps`: only `https://` URLs.
- `blockPrivateAddresses`: refuse the addresses that are not public:

  - IPv4: 0.0.0.0/8, 10.0.0.0/8, 100.64.0.0/10 (including the Alibaba Cloud metadata), 127.0.0.0/8, 169.254.0.0/16 (including the AWS, GCP and Azure metadata), 172.16.0.0/12, 192.0.0.0/24, 192.0.2.0/24, 192.168.0.0/16, 198.18.0.0/15, 198.51.100.0/24, 203.0.113.0/24, 224.0.0.0/4 and 240.0.0.0/4;
  - IPv6: ::, ::1, 100::/64, 2001::/32, fc00::/7, fe80::/10, ff00::/8, and the IPv4-mapped, NAT64 and 6to4 forms of the IPv4 addresses above.

  They are checked when a webhook is saved and on every send, on the address the connection actually uses.

A refused URL gives a `WebhookUrlError`, with a `code`: `GWH_HTTPS_REQUIRED`, `GWH_BLOCKED_ADDRESS`, `GWH_INVALID_URL` or `GWH_UNRESOLVED_HOST`.

### Before 4.2: getCallWebhook

`getCallWebhook(getMetadataFromContext)` and `hasWebhookForEventType(getMetadataFromContext)` keep working as before:

```js
const { getCallWebhook } = require('@teamstarter/graphql-web-hook')

const callWebhook = getCallWebhook(getMetadataFromContext)
await callWebhook({ eventType: 'project.published', context, data })
```

It sends `data` in a JSON `POST` to each webhook of the scope, with the custom headers of the webhook. It does not sign, record, retry or skip the paused webhooks. A failing webhook does not stop the next ones: the first error is thrown once every webhook was called. `hasWebhookForEvenType` is the deprecated name of `hasWebhookForEventType`.

## Other exports

| Export                                                                                                   | Description                                                                               |
| -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `retryDueDeliveries({ now, limit, ...serviceOptions })`                                                  | Same as `createWebhookService(serviceOptions).retryDueDeliveries({ now, limit })`.        |
| `computeSignature(secret, timestamp, body)`                                                              | The hex HMAC SHA-256 of `<timestamp>.<body>`.                                             |
| `signatureHeaderValue(secrets, timestamp, body)`                                                         | The value of the signature header: `sha256=...` for each secret, separated by commas.     |
| `validateWebhookUrl(url, { requireHttps, blockPrivateAddresses })`                                       | Throws a `WebhookUrlError` when the URL is refused.                                       |
| `isBlockedAddress(ip)`                                                                                   | Whether `blockPrivateAddresses` refuses this IP address.                                  |
| `getModels({ dbConfig, sequelizeInstance })`                                                             | The Sequelize models of the library, and `sequelize`.                                     |
| `getStandAloneServer(dbConfig, gsgParams, customMutations, getMetadataFromContext, apolloServerOptions)` | Starts an Express server on `PORT` (8080 by default), with the GraphQL API at `/graphql`. |
| `getNewClient(uri, apolloClientOptions)`                                                                 | An Apollo client for the API.                                                             |

The TypeScript declarations are included, with the types `WebhookServiceOptions`, `DeliveryResult`, `WebhookService`, `Hooks`, `GetMetadataFromContext` and `UrlOptions`.

## Data model

| Table             | Columns                                                                                                                                                                                                                       |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `webhook`         | `id`, `name`, `url`, `securityMetadata` (JSON), `state` (`active`, `failing` or `paused`), `secret`, `previousSecret`, `previousSecretExpiresAt`, `consecutiveFailures`, `pausedAt`, timestamps, `deletedAt`                  |
| `header`          | `id`, `key`, `value`, `webhookId`, timestamps, `deletedAt`                                                                                                                                                                    |
| `eventType`       | `id`, `type`, `webhookId`, timestamps, `deletedAt`                                                                                                                                                                            |
| `webhookDelivery` | `id`, `webhookId`, `eventType`, `payload` (JSON), `status` (`pending`, `succeeded` or `failed`), `responseStatus`, `responseBody`, `error`, `durationMs`, `attempt`, `nextAttemptAt`, `attempts` (JSON), `isTest`, timestamps |

`webhook`, `header` and `eventType` are paranoid: a deleted row keeps its `deletedAt`. The deliveries are kept until you delete them: purge the old ones from your jobs if the table grows too much.

## Upgrading

From 4.0 to 4.1:

- The `securityMetadata` of a webhook comes from `getMetadataFromContext`, never from the input.
- An update or a delete out of the scope gives `webhook not found.`, like an unknown id. Headers and event types are checked through their webhook on every action.
- The hooks are awaited, and the value a `before` hook returns replaces the current one.
- Run `gwh migrate` before you deploy: new columns on `webhook`, and the `webhookDelivery` table.
- Everything else is optional: `createWebhookService`, the settings page, the URL and header options. `getCallWebhook` keeps working as before.

From 4.1 to 4.2:

- Run `gwh migrate` before you deploy: the `attempts` column on `webhookDelivery`. The deliveries sent before read `attempts: []`.
- Nothing is removed: `DeliveryResult` and the GraphQL type of `webhookDelivery` gain `attempts`.

## Development

```bash
git clone git@github.com:teamstarter/graphql-web-hooks.git
cd graphql-web-hooks
yarn
```

| Command              | Does                                                                                                                       |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `yarn test`          | Builds, then runs the tests on SQLite in memory.                                                                           |
| `yarn test:postgres` | The same tests on PostgreSQL, at `GWH_TEST_DATABASE_URL` (default `postgres://postgres:postgres@localhost:5432/gwh_test`). |
| `yarn lint`          | ESLint.                                                                                                                    |
| `yarn format`        | Prettier. `yarn format:check` only checks.                                                                                 |
| `yarn build`         | Compiles `src/` to `lib/`, with the type declarations.                                                                     |
| `yarn start`         | A server on port 8080 with the seeded webhooks. Send the header `userId: 1` or `userId: 2`.                                |

- `lib/` is committed: build it and commit it with the sources. The CI checks that it matches them.
- To debug a test: `node --inspect-brk ./node_modules/jest/bin/jest.js --runInBand tests/scope.spec.js`.
- A maintainer releases with `yarn release`, then `npm publish`.

## License

Apache-2.0
