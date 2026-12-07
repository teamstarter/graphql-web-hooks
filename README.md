# Graphql-Web-Hook

GWH provides a flexible and simple tool to executes and manages webhooks in a GraphQL environement.

It is based on [graphql-sequelize-generator](https://teamstarter.github.io/gsg-documentation/) and inspired by [graphql-node-jobs](https://teamstarter.github.io/gnj-documentation/).

## How to use

Get started with [the online documentation](https://teamstarter.github.io/gwh-documentation/)

## Scope

Every webhook has a `securityMetadata` object, computed by the host from the request context with `getMetadataFromContext(context)`. A request only reaches the webhooks whose `securityMetadata` holds every key of the metadata of the request, with the same value:

- `{ organizationId: 1 }` reaches the webhooks of organization 1;
- `{ organizationId: null }` reaches the global webhooks;
- `null` or `undefined` reaches nothing;
- `{}` reaches every webhook: only return it for a context that may see them all.

The rule applies to every action (list, count, create, update, delete) of `webhook`, and of `header` and `eventType` through their webhook. A row out of the scope gives the error of an unknown id (`webhook not found.`, `header not found.`, `eventType not found.`). The `securityMetadata` of a webhook always comes from `getMetadataFromContext`: the one given in the input of `webhookCreate` or `webhookUpdate` is ignored. Subscribers only receive the events of the webhooks of their scope.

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
- An unknown key (for example `webhook.create.afterCreate`) is ignored, with a warning when the server starts.

## Protecting the server

`gsgParams` is passed as it is to `generateApolloServer` of [graphql-sequelize-generator](https://github.com/teamstarter/graphql-sequelize-generator). A host adds its own access rules with an Apollo plugin in `gsgParams.apolloServerOptions.plugins`: its `serverWillStart({ schema })` receives the whole schema, and can wrap each root field with a rule.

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
  // One result per webhook: { webhookId, deliveryId, status, succeeded, responseStatus, durationMs, error, attempt, nextAttemptAt }
}
```

- `hasWebhookForEventType` and `deliver` use the same rule, `getScopeFromContext`. A webhook receives the events it is subscribed to, or every event with the `all` event type.
- A send succeeds on a 2xx response within `timeoutMs`. Redirects are not followed. The status, the first 2 KB of the body and the duration of the response are kept on the delivery.
- A failing webhook never stops the others, and `deliver` never throws because of a receiver.
- `getCallWebhook` and `hasWebhookForEvenType` keep working as before. `hasWebhookForEvenType` is deprecated: use `hasWebhookForEventType`.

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
- `blockPrivateAddresses`: refuse the private, loopback, link-local and metadata addresses (127.0.0.0/8, 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 169.254.0.0/16, 0.0.0.0/8, ::1, fc00::/7, fe80::/10, and the IPv4-mapped forms). They are checked when a webhook is saved and on every send, on the address the connection actually uses.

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
