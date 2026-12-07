const { execFileSync } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { Sequelize } = require('sequelize')

const gwh = path.join(__dirname, '..', 'lib', 'gwh.js')

let folder = null

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'gwh-'))
  fs.writeFileSync(
    path.join(folder, 'database.js'),
    `module.exports = { dialect: 'sqlite', storage: ${JSON.stringify(
      path.join(folder, 'gwh.sqlite')
    )}, logging: false }\n`
  )
})

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true })
})

const run = (args) =>
  execFileSync(process.execPath, [gwh, ...args], {
    cwd: folder,
    encoding: 'utf8',
    stdio: 'pipe',
  })

describe('gwh migrate', () => {
  it('reads a config path relative to the current folder, and can run again', async () => {
    run(['migrate', './database.js'])
    run(['migrate', './database.js'])

    const sequelize = new Sequelize({
      dialect: 'sqlite',
      storage: path.join(folder, 'gwh.sqlite'),
      logging: false,
    })
    try {
      const tables = await sequelize.getQueryInterface().showAllTables()
      expect(tables).toEqual(
        expect.arrayContaining([
          'webhook',
          'header',
          'eventType',
          'webhookDelivery',
          'gnj_sequelize_meta',
        ])
      )
      const [applied] = await sequelize.query(
        'SELECT name FROM gnj_sequelize_meta'
      )
      expect(applied).toHaveLength(fs.readdirSync('./migrations').length)
    } finally {
      await sequelize.close()
    }
  })

  it('fails with a message when the config cannot be loaded', () => {
    let error = null
    try {
      run(['migrate', './missing.js'])
    } catch (e) {
      error = e
    }
    expect(error).not.toBeNull()
    expect(error.status).toBe(1)
    expect(error.stderr).toMatch(/Could not load the given config/)
  })
})
