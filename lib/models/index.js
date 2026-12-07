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
 * In a standard project the configuration is a commited file. But here
 * you can specify it if needed. So we have to expose a getter that caches
 * the models.
 *
 * It must be noted that NJ does not support changing the models configuration
 * once the models are fetched.
 */
function initDb({ dbConfig, sequelizeInstance, }) {
    db = {};
    if (!dbConfig && !sequelizeInstance) {
        throw new Error('You must provide either a dbConfig or a sequelizeInstance');
    }
    if (dbConfig &&
        typeof dbConfig.use_env_variable !== 'undefined' &&
        dbConfig.use_env_variable &&
        !sequelizeInstance) {
        sequelizeInstance = new sequelize_1.Sequelize();
    }
    else if (!sequelizeInstance) {
        const connexion = process.env.NODE_ENV &&
            typeof dbConfig[process.env.NODE_ENV] !== 'undefined'
            ? dbConfig[process.env.NODE_ENV]
            : dbConfig;
        sequelizeInstance = new sequelize_1.Sequelize(connexion);
    }
    for (const defineModel of MODELS) {
        const model = defineModel(sequelizeInstance, sequelize_1.DataTypes);
        db[model.name] = model;
    }
    Object.keys(db).forEach(function (modelName) {
        if (db[modelName].associate) {
            db[modelName].associate(db);
        }
    });
    db.sequelize = sequelizeInstance;
    db.Sequelize = sequelize_1.Sequelize;
}
function getModels({ dbConfig, sequelizeInstance, }) {
    if (!db) {
        initDb({ dbConfig, sequelizeInstance });
    }
    return db;
}
exports.default = getModels;
