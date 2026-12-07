import { DataTypes, Sequelize } from 'sequelize'
import EventType from './eventType'
import Header from './header'
import Webhook from './webhook'
import WebhookDelivery from './webhookDelivery'

const MODELS = [Webhook, Header, EventType, WebhookDelivery]

let db: any = null

/**
 * In a standard project the configuration is a commited file. But here
 * you can specify it if needed. So we have to expose a getter that caches
 * the models.
 *
 * It must be noted that NJ does not support changing the models configuration
 * once the models are fetched.
 */
function initDb({
  dbConfig,
  sequelizeInstance,
}: {
  dbConfig: any
  sequelizeInstance: any
}) {
  db = {}

  if (!dbConfig && !sequelizeInstance) {
    throw new Error('You must provide either a dbConfig or a sequelizeInstance')
  }

  if (
    dbConfig &&
    typeof dbConfig.use_env_variable !== 'undefined' &&
    dbConfig.use_env_variable &&
    !sequelizeInstance
  ) {
    sequelizeInstance = new Sequelize()
  } else if (!sequelizeInstance) {
    const connexion =
      process.env.NODE_ENV &&
      typeof dbConfig[process.env.NODE_ENV] !== 'undefined'
        ? dbConfig[process.env.NODE_ENV]
        : dbConfig
    sequelizeInstance = new Sequelize(connexion)
  }

  for (const defineModel of MODELS) {
    const model = defineModel(sequelizeInstance, DataTypes)
    db[model.name] = model
  }

  Object.keys(db).forEach(function (modelName) {
    if (db[modelName].associate) {
      db[modelName].associate(db)
    }
  })

  db.sequelize = sequelizeInstance
  db.Sequelize = Sequelize
}

export default function getModels({
  dbConfig,
  sequelizeInstance,
}: {
  dbConfig?: any
  sequelizeInstance?: any
}) {
  if (!db) {
    initDb({ dbConfig, sequelizeInstance })
  }
  return db
}
