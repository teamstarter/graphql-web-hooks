import type { ModelDeclarationType, SequelizeModels } from '@teamstarter/graphql-sequelize-generator/src/types/types';
import { Scope } from './scope';
/**
 * Declaration of a model that belongs to a webhook through `webhookId`
 * (header, eventType). Every action only reaches the rows whose webhook is in
 * the scope of the request; a row out of the scope gives the error of an
 * unknown id.
 */
export default function webhookChildConfiguration({ modelName, models, scope, hooks, actions, subscriptions, hiddenFields, }: {
    modelName: 'header' | 'eventType';
    models: SequelizeModels;
    scope: Scope;
    hooks: unknown;
    actions: ModelDeclarationType<any>['actions'];
    subscriptions?: ModelDeclarationType<any>['subscriptions'];
    /** Fields that cannot be read, so cannot be used to filter or sort. */
    hiddenFields?: string[];
}): ModelDeclarationType<any>;
