"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DELIVERY_STATUSES = void 0;
/** `pending`: waiting for its first send or a retry. `succeeded`: a 2xx
 * response. `failed`: no 2xx response after the last retry. */
exports.DELIVERY_STATUSES = ['pending', 'succeeded', 'failed'];
/**
 * One delivery of an event to a webhook. Its retries update the same row, so
 * the receiver gets the same delivery id on each attempt.
 */
function WebhookDelivery(sequelize, DataTypes) {
    const WebhookDelivery = sequelize.define('webhookDelivery', {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        webhookId: {
            type: DataTypes.INTEGER,
            allowNull: false,
        },
        eventType: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        payload: {
            type: DataTypes.JSON,
            allowNull: true,
        },
        status: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'pending',
            validate: { isIn: [exports.DELIVERY_STATUSES] },
        },
        // HTTP status of the last attempt, when there was a response.
        responseStatus: {
            type: DataTypes.INTEGER,
            allowNull: true,
        },
        // The first 2 KB of the response body of the last attempt.
        responseBody: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
        // Why the last attempt got no response (timeout, refused address...).
        error: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
        durationMs: {
            type: DataTypes.INTEGER,
            allowNull: true,
        },
        // Number of attempts made so far.
        attempt: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
        },
        nextAttemptAt: {
            type: DataTypes.DATE,
            allowNull: true,
        },
        // Every attempt, oldest first: { attempt, at, responseStatus,
        // durationMs, error }. A row sent before this column existed reads [].
        attempts: {
            type: DataTypes.JSON,
            allowNull: false,
            defaultValue: [],
            get() {
                const value = this.getDataValue('attempts');
                return Array.isArray(value) ? value : [];
            },
        },
        isTest: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false,
        },
    }, {
        freezeTableName: true,
        tableName: 'webhookDelivery',
    });
    return WebhookDelivery;
}
exports.default = WebhookDelivery;
