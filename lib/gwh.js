#!/usr/bin/env node
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const commander_1 = __importDefault(require("commander"));
const path_1 = __importDefault(require("path"));
const migrate_1 = __importDefault(require("./migrate"));
const models_1 = __importDefault(require("./models"));
commander_1.default
    .command('migrate <configPath>')
    .description('Migrate the database with the last schema of graphql-web-hook. We advise to provide a separated schema.')
    .action(async function (configPath) {
    let dbConfig;
    try {
        // A relative path is read from the current folder.
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- a file of the host, read at run time
        dbConfig = require(path_1.default.resolve(process.cwd(), configPath));
    }
    catch (e) {
        throw new Error(`Could not load the given config: ${e.message}`, {
            cause: e,
        });
    }
    const models = (0, models_1.default)({ dbConfig });
    await (0, migrate_1.default)(models);
    await models.sequelize.close();
});
commander_1.default.command('help', 'Display the help');
commander_1.default.parseAsync(process.argv).catch((error) => {
    console.error(error.message);
    process.exit(1);
});
