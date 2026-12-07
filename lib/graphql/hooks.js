"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g;
    return g = { next: verb(0), "throw": verb(1), "return": verb(2) }, typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
exports.__esModule = true;
exports.runAfter = exports.runBefore = exports.getModelHooks = exports.warnAboutHooks = exports.findHookProblems = exports.HOOK_MOMENTS = exports.HOOK_ACTIONS = exports.HOOK_MODELS = void 0;
exports.HOOK_MODELS = ['webhook', 'header', 'eventType'];
exports.HOOK_ACTIONS = ['list', 'create', 'update', 'delete'];
exports.HOOK_MOMENTS = ['before', 'after'];
var isObject = function (value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
};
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
    var problems = [];
    for (var _i = 0, _a = Object.keys(hooks); _i < _a.length; _i++) {
        var model = _a[_i];
        if (!exports.HOOK_MODELS.includes(model)) {
            problems.push("Unknown hook ".concat(model));
            continue;
        }
        var modelHooks = hooks[model];
        if (modelHooks === undefined || modelHooks === null) {
            continue;
        }
        if (!isObject(modelHooks)) {
            problems.push("Hook ".concat(model, " must be an object"));
            continue;
        }
        for (var _b = 0, _c = Object.keys(modelHooks); _b < _c.length; _b++) {
            var action = _c[_b];
            if (!exports.HOOK_ACTIONS.includes(action)) {
                problems.push("Unknown hook ".concat(model, ".").concat(action));
                continue;
            }
            var actionHooks = modelHooks[action];
            if (actionHooks === undefined || actionHooks === null) {
                continue;
            }
            if (!isObject(actionHooks)) {
                problems.push("Hook ".concat(model, ".").concat(action, " must be an object"));
                continue;
            }
            for (var _d = 0, _e = Object.keys(actionHooks); _d < _e.length; _d++) {
                var moment = _e[_d];
                if (!exports.HOOK_MOMENTS.includes(moment)) {
                    problems.push("Unknown hook ".concat(model, ".").concat(action, ".").concat(moment));
                    continue;
                }
                var hook = actionHooks[moment];
                if (hook !== undefined && hook !== null && typeof hook !== 'function') {
                    problems.push("Hook ".concat(model, ".").concat(action, ".").concat(moment, " is not a function"));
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
function warnAboutHooks(hooks, warn) {
    if (warn === void 0) { warn = console.warn; }
    for (var _i = 0, _a = findHookProblems(hooks); _i < _a.length; _i++) {
        var problem = _a[_i];
        warn("[graphql-web-hook] ".concat(problem, ": it is ignored. Known hooks: ").concat(exports.HOOK_MODELS.join('|'), ".").concat(exports.HOOK_ACTIONS.join('|'), ".").concat(exports.HOOK_MOMENTS.join('|'), "."));
    }
}
exports.warnAboutHooks = warnAboutHooks;
/** The hooks of one model, with every action defined. */
function getModelHooks(hooks, model) {
    var modelHooks = isObject(hooks) && isObject(hooks[model])
        ? hooks[model]
        : {};
    var pick = function (action, moment) {
        var actionHooks = modelHooks[action];
        if (!isObject(actionHooks)) {
            return undefined;
        }
        var hook = actionHooks[moment];
        return typeof hook === 'function' ? hook : undefined;
    };
    return {
        list: { before: pick('list', 'before'), after: pick('list', 'after') },
        create: {
            before: pick('create', 'before'),
            after: pick('create', 'after')
        },
        update: {
            before: pick('update', 'before'),
            after: pick('update', 'after')
        },
        "delete": {
            before: pick('delete', 'before'),
            after: pick('delete', 'after')
        }
    };
}
exports.getModelHooks = getModelHooks;
/**
 * Calls a `before` hook and returns the value to use next: the one the hook
 * returned, or the current one when it returned nothing.
 */
function runBefore(hook, params, current) {
    return __awaiter(this, void 0, void 0, function () {
        var result;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!hook) {
                        return [2 /*return*/, current];
                    }
                    return [4 /*yield*/, hook(params)];
                case 1:
                    result = _a.sent();
                    return [2 /*return*/, result === undefined || result === null ? current : result];
            }
        });
    });
}
exports.runBefore = runBefore;
/** Calls an `after` hook and waits for it. Its return value is not used. */
function runAfter(hook, params) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!hook) return [3 /*break*/, 2];
                    return [4 /*yield*/, hook(params)];
                case 1:
                    _a.sent();
                    _a.label = 2;
                case 2: return [2 /*return*/];
            }
        });
    });
}
exports.runAfter = runAfter;
