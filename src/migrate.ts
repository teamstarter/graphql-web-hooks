import type { SequelizeModels } from '@teamstarter/graphql-sequelize-generator/src/types/types'
import fs from 'fs'
import path from 'path'
import Umzug from 'umzug'

/**
 * Runs the migrations of graphql-web-hook (the migrations/ folder of the
 * package) that are not applied yet. They are recorded in the
 * gnj_sequelize_meta table. Used by `gwh migrate`.
 */
export default async (models: SequelizeModels) => {
  const sequelize = models.sequelize // sequelize is the instance of the db

  const umzugOptions = (path: string) => ({
    storage: 'sequelize',
    storageOptions: {
      sequelize,
      tableName: 'gnj_sequelize_meta',
    },
    migrations: {
      params: [
        sequelize.getQueryInterface(), // queryInterface
        sequelize.constructor, // DataTypes
        () => {
          throw new Error(
            'technical|Migration tried to use old style "done" callback. Please upgrade to "umzug" and return a promise instead.'
          )
        },
      ],
      path,
      pattern: /\.js$/,
    },
  })

  // The names of the migration files without their extension, oldest first.
  const migrationFiles = fs
    .readdirSync(path.join(__dirname, '/../migrations'))
    .sort()
    .map((f: any) => path.basename(f, '.js'))

  const umzug = new Umzug(umzugOptions(path.join(__dirname, '/../migrations')))

  await umzug.up({
    migrations: migrationFiles,
  })
}
