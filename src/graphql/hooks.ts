/**
 * Hooks the host passes to `getApolloServer({ hooks })`.
 *
 * Each model (`webhook`, `header`, `eventType`) accepts the same keys:
 * `list`, `create`, `update` and `delete`, each with a `before` and an `after`
 * function. Every hook is awaited.
 *
 * A `before` hook may return a new value, which replaces the current one:
 * - `list.before` returns the `findOptions`;
 * - `create.before` and `update.before` return the attributes (`args.<model>`);
 * - `delete.before` returns the `where`.
 * When it returns nothing (`undefined` or `null`), the value is kept as it is.
 *
 * The scope of the library (see `scope.ts`) is applied after the `before`
 * hooks: a hook can narrow what a request reaches, never widen it.
 */
export type HookFunction = (params: any) => any

export type ActionHooks = {
  before?: HookFunction
  after?: HookFunction
}

export type ModelHooks = {
  list?: ActionHooks
  create?: ActionHooks
  update?: ActionHooks
  delete?: ActionHooks
}

export type Hooks = {
  webhook?: ModelHooks
  header?: ModelHooks
  eventType?: ModelHooks
}

export const HOOK_MODELS = ['webhook', 'header', 'eventType']
export const HOOK_ACTIONS = ['list', 'create', 'update', 'delete']
export const HOOK_MOMENTS = ['before', 'after']

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Lists the problems of a hooks object: unknown keys, and values that are not
 * functions. An empty list means every hook will be called.
 */
export function findHookProblems(hooks: unknown): string[] {
  if (hooks === undefined || hooks === null) {
    return []
  }
  if (!isObject(hooks)) {
    return ['hooks must be an object']
  }

  const problems: string[] = []
  for (const model of Object.keys(hooks)) {
    if (!HOOK_MODELS.includes(model)) {
      problems.push(`Unknown hook ${model}`)
      continue
    }
    const modelHooks = hooks[model]
    if (modelHooks === undefined || modelHooks === null) {
      continue
    }
    if (!isObject(modelHooks)) {
      problems.push(`Hook ${model} must be an object`)
      continue
    }
    for (const action of Object.keys(modelHooks)) {
      if (!HOOK_ACTIONS.includes(action)) {
        problems.push(`Unknown hook ${model}.${action}`)
        continue
      }
      const actionHooks = modelHooks[action]
      if (actionHooks === undefined || actionHooks === null) {
        continue
      }
      if (!isObject(actionHooks)) {
        problems.push(`Hook ${model}.${action} must be an object`)
        continue
      }
      for (const moment of Object.keys(actionHooks)) {
        if (!HOOK_MOMENTS.includes(moment)) {
          problems.push(`Unknown hook ${model}.${action}.${moment}`)
          continue
        }
        const hook = actionHooks[moment]
        if (hook !== undefined && hook !== null && typeof hook !== 'function') {
          problems.push(`Hook ${model}.${action}.${moment} is not a function`)
        }
      }
    }
  }
  return problems
}

/**
 * Warns once per problem, when the server starts. A wrong key is not an error,
 * so that no host breaks, but the hook it names is never called.
 */
export function warnAboutHooks(
  hooks: unknown,
  warn: (message: string) => void = console.warn
) {
  for (const problem of findHookProblems(hooks)) {
    warn(
      `[graphql-web-hook] ${problem}: it is ignored. Known hooks: ${HOOK_MODELS.join(
        '|'
      )}.${HOOK_ACTIONS.join('|')}.${HOOK_MOMENTS.join('|')}.`
    )
  }
}

/** The hooks of one model, with every action defined. */
export function getModelHooks(hooks: unknown, model: string) {
  const modelHooks =
    isObject(hooks) && isObject(hooks[model])
      ? (hooks[model] as Record<string, unknown>)
      : {}
  const pick = (action: string, moment: string): HookFunction | undefined => {
    const actionHooks = modelHooks[action]
    if (!isObject(actionHooks)) {
      return undefined
    }
    const hook = actionHooks[moment]
    return typeof hook === 'function' ? (hook as HookFunction) : undefined
  }
  return {
    list: { before: pick('list', 'before'), after: pick('list', 'after') },
    create: {
      before: pick('create', 'before'),
      after: pick('create', 'after'),
    },
    update: {
      before: pick('update', 'before'),
      after: pick('update', 'after'),
    },
    delete: {
      before: pick('delete', 'before'),
      after: pick('delete', 'after'),
    },
  }
}

/**
 * Calls a `before` hook and returns the value to use next: the one the hook
 * returned, or the current one when it returned nothing.
 */
export async function runBefore<T>(
  hook: HookFunction | undefined,
  params: any,
  current: T
): Promise<T> {
  if (!hook) {
    return current
  }
  const result = await hook(params)
  return result === undefined || result === null ? current : result
}

/** Calls an `after` hook and waits for it. Its return value is not used. */
export async function runAfter(hook: HookFunction | undefined, params: any) {
  if (hook) {
    await hook(params)
  }
}
