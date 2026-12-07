import type { InAndOutTypes, SequelizeModels } from '@teamstarter/graphql-sequelize-generator/src/types/types';
import { GraphQLInputObjectType, GraphQLList, GraphQLNonNull, GraphQLObjectType } from 'graphql';
import { UrlOptions } from '../url';
import { WebhookService } from '../webhookService';
import { Scope } from './scope';
/** At most this many deliveries are sent again by one webhookDeliveriesResend. */
export declare const MAX_BULK_RESEND = 100;
type MutationParams = {
    types: InAndOutTypes;
    models: SequelizeModels;
    scope: Scope;
    hooks: unknown;
    service: WebhookService;
    urlOptions: UrlOptions;
};
/** Mutations of the webhook model, for the settings page of the host. */
export declare function webhookMutations({ types, models, scope, hooks, service, urlOptions, }: MutationParams): {
    webhookSave: {
        type: GraphQLObjectType<any, any>;
        description: string;
        args: {
            webhook: {
                type: GraphQLNonNull<GraphQLInputObjectType>;
            };
        };
        resolve: (source: any, args: any, context: any, info: any) => Promise<{
            webhook: any;
            secret: null;
        }>;
    };
    webhookSendTest: {
        type: GraphQLObjectType<any, any>;
        description: string;
        args: {
            webhookId: {
                type: GraphQLNonNull<import("graphql").GraphQLScalarType<number, number>>;
            };
            eventType: {
                type: GraphQLNonNull<import("graphql").GraphQLScalarType<string, string>>;
            };
            data: {
                type: any;
            };
        };
        resolve: (source: any, args: any, context: any) => Promise<any>;
    };
    webhookSecretRotate: {
        type: GraphQLObjectType<any, any>;
        description: string;
        args: {
            id: {
                type: GraphQLNonNull<import("graphql").GraphQLScalarType<number, number>>;
            };
        };
        resolve: (source: any, args: any, context: any) => Promise<{
            webhook: any;
            secret: string;
        }>;
    };
    webhookPause: {
        type: GraphQLObjectType<any, any>;
        description: string;
        args: {
            id: {
                type: GraphQLNonNull<import("graphql").GraphQLScalarType<number, number>>;
            };
        };
        resolve: (source: any, args: any, context: any) => Promise<any>;
    };
    webhookResume: {
        type: GraphQLObjectType<any, any>;
        description: string;
        args: {
            id: {
                type: GraphQLNonNull<import("graphql").GraphQLScalarType<number, number>>;
            };
        };
        resolve: (source: any, args: any, context: any) => Promise<any>;
    };
};
/** Mutations of the webhookDelivery model. */
export declare function deliveryMutations({ types, models, scope, service, }: MutationParams): {
    webhookDeliveryResend: {
        type: GraphQLObjectType<any, any>;
        description: string;
        args: {
            id: {
                type: GraphQLNonNull<import("graphql").GraphQLScalarType<number, number>>;
            };
        };
        resolve: (source: any, args: any, context: any) => Promise<any>;
    };
    webhookDeliveriesResend: {
        type: GraphQLList<GraphQLObjectType<any, any>>;
        description: string;
        args: {
            where: {
                type: GraphQLNonNull<any>;
            };
            limit: {
                type: import("graphql").GraphQLScalarType<number, number>;
            };
        };
        resolve: (source: any, args: any, context: any) => Promise<any[]>;
    };
};
export {};
