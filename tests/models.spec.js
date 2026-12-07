/**
 * getModels caches the models of the process: each test loads its own copy of
 * the library.
 */
const sqlite = { dialect: 'sqlite', storage: ':memory:', logging: false }

const freshGetModels = () => {
  let getModels = null
  jest.isolateModules(() => {
    getModels = require('../lib/index').getModels
  })
  return getModels
}

describe('getModels', () => {
  it('can be called again after a failed configuration', async () => {
    const getModels = freshGetModels()
    expect(() => getModels({ dbConfig: {} })).toThrow(/dialect/i)

    const models = getModels({ dbConfig: sqlite })

    expect(Object.keys(models)).toEqual(
      expect.arrayContaining([
        'webhook',
        'header',
        'eventType',
        'webhookDelivery',
      ])
    )
    await models.sequelize.close()
  })

  it('reads the URL of the database from use_env_variable', async () => {
    process.env.GWH_MODELS_SPEC_URL = 'sqlite::memory:'
    const getModels = freshGetModels()

    const models = getModels({
      dbConfig: { use_env_variable: 'GWH_MODELS_SPEC_URL', logging: false },
    })

    expect(models.sequelize.getDialect()).toBe('sqlite')
    await models.sequelize.authenticate()
    await models.sequelize.close()
    delete process.env.GWH_MODELS_SPEC_URL
  })

  it('refuses an empty use_env_variable', () => {
    const getModels = freshGetModels()
    expect(() =>
      getModels({ dbConfig: { use_env_variable: 'GWH_MODELS_SPEC_MISSING' } })
    ).toThrow(/GWH_MODELS_SPEC_MISSING must hold the URL/)
  })
})
