import type { SequelizeModels } from '@teamstarter/graphql-sequelize-generator/src/types/types';
/**
 * Runs the migrations of graphql-web-hook (the migrations/ folder of the
 * package) that are not applied yet. They are recorded in the
 * gnj_sequelize_meta table. Used by `gwh migrate`.
 */
declare const _default: (models: SequelizeModels) => Promise<void>;
export default _default;
