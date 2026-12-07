"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runAfter = exports.runBefore = exports.getModelHooks = exports.warnAboutHooks = exports.findHookProblems = exports.HOOK_MOMENTS = exports.HOOK_ACTIONS = exports.HOOK_MODELS = void 0;
exports.HOOK_MODELS = ['webhook', 'header', 'eventType'];
exports.HOOK_ACTIONS = ['list', 'create', 'update', 'delete'];
exports.HOOK_MOMENTS = ['before', 'after'];
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
/**
 * Lists the problems of a hooks object: unknown keys, and values that are not
 * functions. An empty list means every hook will be called.
 */
function findHookProblems(hooks) {
    if (hooks === undefined || hooks === null) {
        return [];
    }
    if (!isObject(hooks)) {
        return ['hooks must be an object'];
    }
    const problems = [];
    for (const model of Object.keys(hooks)) {
        if (!exports.HOOK_MODELS.includes(model)) {
            problems.push(`Unknown hook ${model}`);
            continue;
        }
        const modelHooks = hooks[model];
        if (modelHooks === undefined || modelHooks === null) {
            continue;
        }
        if (!isObject(modelHooks)) {
            problems.push(`Hook ${model} must be an object`);
            continue;
        }
        for (const action of Object.keys(modelHooks)) {
            if (!exports.HOOK_ACTIONS.includes(action)) {
                problems.push(`Unknown hook ${model}.${action}`);
                continue;
            }
            const actionHooks = modelHooks[action];
            if (actionHooks === undefined || actionHooks === null) {
                continue;
            }
            if (!isObject(actionHooks)) {
                problems.push(`Hook ${model}.${action} must be an object`);
                continue;
            }
            for (const moment of Object.keys(actionHooks)) {
                if (!exports.HOOK_MOMENTS.includes(moment)) {
                    problems.push(`Unknown hook ${model}.${action}.${moment}`);
                    continue;
                }
                const hook = actionHooks[moment];
                if (hook !== undefined && hook !== null && typeof hook !== 'function') {
                    problems.push(`Hook ${model}.${action}.${moment} is not a function`);
                }
            }
        }
    }
    return problems;
}
exports.findHookProblems = findHookProblems;
/**
 * Warns once per problem, when the server starts. A wrong key is not an error,
 * so that no host breaks, but the hook it names is never called.
 */
function warnAboutHooks(hooks, warn = console.warn) {
    for (const problem of findHookProblems(hooks)) {
        warn(`[graphql-web-hook] ${problem}: it is ignored. Known hooks: ${exports.HOOK_MODELS.join('|')}.${exports.HOOK_ACTIONS.join('|')}.${exports.HOOK_MOMENTS.join('|')}.`);
    }
}
exports.warnAboutHooks = warnAboutHooks;
/** The hooks of one model, with every action defined. */
function getModelHooks(hooks, model) {
    const modelHooks = isObject(hooks) && isObject(hooks[model])
        ? hooks[model]
        : {};
    const pick = (action, moment) => {
        const actionHooks = modelHooks[action];
        if (!isObject(actionHooks)) {
            return undefined;
        }
        const hook = actionHooks[moment];
        return typeof hook === 'function' ? hook : undefined;
    };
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
    };
}
exports.getModelHooks = getModelHooks;
/**
 * Calls a `before` hook and returns the value to use next: the one the hook
 * returned, or the current one when it returned nothing.
 */
async function runBefore(hook, params, current) {
    if (!hook) {
        return current;
    }
    const result = await hook(params);
    return result === undefined || result === null ? current : result;
}
exports.runBefore = runBefore;
/** Calls an `after` hook and waits for it. Its return value is not used. */
async function runAfter(hook, params) {
    if (hook) {
        await hook(params);
    }
}
exports.runAfter = runAfter;
