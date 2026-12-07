import type { InAndOutTypes, ModelDeclarationType, SequelizeModels } from '@teamstarter/graphql-sequelize-generator/src/types/types';
import { Scope } from './scope';
export default function HeaderConfiguration(graphqlTypes: InAndOutTypes, models: SequelizeModels, scope: Scope, hooks: unknown, { maskHeaderValues }?: {
    maskHeaderValues?: boolean;
}): ModelDeclarationType<any>;
