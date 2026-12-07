import { DataTypes, Sequelize } from 'sequelize'
import EventType from './eventType'
import Header from './header'
import Webhook from './webhook'
import WebhookDelivery from './webhookDelivery'

const MODELS = [Webhook, Header, EventType, WebhookDelivery]

let db: any = null

/**
 * The Sequelize instance of a dbConfig: Sequelize options, or one entry per
 * NODE_ENV like the config of sequelize-cli. An entry with
 * `use_env_variable` reads the URL of the database from that variable.
 */
function createSequelize(dbConfig: any) {
  const connection =
    process.env.NODE_ENV && dbConfig[process.env.NODE_ENV] !== undefined
      ? dbConfig[process.env.NODE_ENV]
      : dbConfig
  if (connection.use_env_variable) {
    const url = process.env[connection.use_env_variable]
    if (!url) {
      throw new Error(
        `graphql-web-hook: the environment variable ${connection.use_env_variable} must hold the URL of the database.`
      )
    }
    return new Sequelize(url, connection)
  }
  return new Sequelize(connection)
}

/**
 * Builds the models. They are cached only once they are all built: a failed
 * attempt can be followed by one with a correct configuration.
 */
function initDb({
  dbConfig,
  sequelizeInstance,
}: {
  dbConfig: any
  sequelizeInstance: any
}) {
  if (!dbConfig && !sequelizeInstance) {
    throw new Error('You must provide either a dbConfig or a sequelizeInstance')
  }
  const sequelize = sequelizeInstance || createSequelize(dbConfig)

  const models: any = {}
  for (const defineModel of MODELS) {
    const model = defineModel(sequelize, DataTypes)
    models[model.name] = model
  }
  for (const model of Object.values(models) as any[]) {
    if (model.associate) {
      model.associate(models)
    }
  }
  models.sequelize = sequelize
  models.Sequelize = Sequelize
  return models
}

/**
 * The models of the library. They are created once per process, by the first
 * call: the database given to the later calls is ignored.
 */
export default function getModels({
  dbConfig,
  sequelizeInstance,
}: {
  dbConfig?: any
  sequelizeInstance?: any
}) {
  if (!db) {
    db = initDb({ dbConfig, sequelizeInstance })
  }
  return db
}
