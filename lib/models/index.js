"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const sequelize_1 = require("sequelize");
const eventType_1 = __importDefault(require("./eventType"));
const header_1 = __importDefault(require("./header"));
const webhook_1 = __importDefault(require("./webhook"));
const webhookDelivery_1 = __importDefault(require("./webhookDelivery"));
const MODELS = [webhook_1.default, header_1.default, eventType_1.default, webhookDelivery_1.default];
let db = null;
/**
 * The Sequelize instance of a dbConfig: Sequelize options, or one entry per
 * NODE_ENV like the config of sequelize-cli. An entry with
 * `use_env_variable` reads the URL of the database from that variable.
 */
function createSequelize(dbConfig) {
    const connection = process.env.NODE_ENV && dbConfig[process.env.NODE_ENV] !== undefined
        ? dbConfig[process.env.NODE_ENV]
        : dbConfig;
    if (connection.use_env_variable) {
        const url = process.env[connection.use_env_variable];
        if (!url) {
            throw new Error(`graphql-web-hook: the environment variable ${connection.use_env_variable} must hold the URL of the database.`);
        }
        return new sequelize_1.Sequelize(url, connection);
    }
    return new sequelize_1.Sequelize(connection);
}
/**
 * Builds the models. They are cached only once they are all built: a failed
 * attempt can be followed by one with a correct configuration.
 */
function initDb({ dbConfig, sequelizeInstance, }) {
    if (!dbConfig && !sequelizeInstance) {
        throw new Error('You must provide either a dbConfig or a sequelizeInstance');
    }
    const sequelize = sequelizeInstance || createSequelize(dbConfig);
    const models = {};
    for (const defineModel of MODELS) {
        const model = defineModel(sequelize, sequelize_1.DataTypes);
        models[model.name] = model;
    }
    for (const model of Object.values(models)) {
        if (model.associate) {
            model.associate(models);
        }
    }
    models.sequelize = sequelize;
    models.Sequelize = sequelize_1.Sequelize;
    return models;
}
/**
 * The models of the library. They are created once per process, by the first
 * call: the database given to the later calls is ignored.
 */
function getModels({ dbConfig, sequelizeInstance, }) {
    if (!db) {
        db = initDb({ dbConfig, sequelizeInstance });
    }
    return db;
}
exports.default = getModels;
