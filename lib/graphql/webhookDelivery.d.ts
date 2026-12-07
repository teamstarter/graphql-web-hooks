import type { InAndOutTypes, ModelDeclarationType, SequelizeModels } from '@teamstarter/graphql-sequelize-generator/src/types/types';
import { Scope } from './scope';
/**
 * The deliveries are read only: list and count, filtered by the scope of the
 * request like the webhooks. Filter them with `where` (webhookId, status,
 * eventType, isTest, createdAt...) and sort them with `order`.
 */
export default function WebhookDeliveryConfiguration(graphqlTypes: InAndOutTypes, models: SequelizeModels, scope: Scope, additionalMutations?: Record<string, any>): ModelDeclarationType<any>;
