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
export type HookFunction = (params: any) => any;
export type ActionHooks = {
    before?: HookFunction;
    after?: HookFunction;
};
export type ModelHooks = {
    list?: ActionHooks;
    create?: ActionHooks;
    update?: ActionHooks;
    delete?: ActionHooks;
};
export type Hooks = {
    webhook?: ModelHooks;
    header?: ModelHooks;
    eventType?: ModelHooks;
};
export declare const HOOK_MODELS: string[];
export declare const HOOK_ACTIONS: string[];
export declare const HOOK_MOMENTS: string[];
/**
 * Lists the problems of a hooks object: unknown keys, and values that are not
 * functions. An empty list means every hook will be called.
 */
export declare function findHookProblems(hooks: unknown): string[];
/**
 * Warns once per problem, when the server starts. A wrong key is not an error,
 * so that no host breaks, but the hook it names is never called.
 */
export declare function warnAboutHooks(hooks: unknown, warn?: (message: string) => void): void;
/** The hooks of one model, with every action defined. */
export declare function getModelHooks(hooks: unknown, model: string): {
    list: {
        before: HookFunction | undefined;
        after: HookFunction | undefined;
    };
    create: {
        before: HookFunction | undefined;
        after: HookFunction | undefined;
    };
    update: {
        before: HookFunction | undefined;
        after: HookFunction | undefined;
    };
    delete: {
        before: HookFunction | undefined;
        after: HookFunction | undefined;
    };
};
/**
 * Calls a `before` hook and returns the value to use next: the one the hook
 * returned, or the current one when it returned nothing.
 */
export declare function runBefore<T>(hook: HookFunction | undefined, params: any, current: T): Promise<T>;
/** Calls an `after` hook and waits for it. Its return value is not used. */
export declare function runAfter(hook: HookFunction | undefined, params: any): Promise<void>;
