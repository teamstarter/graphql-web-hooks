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
