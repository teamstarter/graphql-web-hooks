import type { InAndOutTypes, ModelDeclarationType, SequelizeModels } from '@teamstarter/graphql-sequelize-generator/src/types/types';
import { UrlOptions } from '../url';
import { Scope } from './scope';
export type WebhookDeclarationOptions = {
    urlOptions?: UrlOptions;
    maskHeaderValues?: boolean;
    additionalMutations?: Record<string, any>;
};
export default function WebhookConfiguration(graphqlTypes: InAndOutTypes, models: SequelizeModels, scope: Scope, hooks: unknown, { urlOptions, maskHeaderValues, additionalMutations, }?: WebhookDeclarationOptions): ModelDeclarationType<any>;
