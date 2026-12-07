#!/usr/bin/env node

import program from 'commander'
import path from 'path'
import migrate from './migrate'
import getModels from './models'

program
  .command('migrate <configPath>')
  .description(
    'Migrate the database with the last schema of graphql-web-hook. We advise to provide a separated schema.'
  )
  .action(async function (configPath) {
    let dbConfig
    try {
      // A relative path is read from the current folder.
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- a file of the host, read at run time
      dbConfig = require(path.resolve(process.cwd(), configPath))
    } catch (e: any) {
      throw new Error(`Could not load the given config: ${e.message}`, {
        cause: e,
      })
    }
    const models = getModels({ dbConfig })
    await migrate(models)
    await models.sequelize.close()
  })

program.command('help', 'Display the help')

program.parseAsync(process.argv).catch((error) => {
  console.error(error.message)
  process.exit(1)
})
