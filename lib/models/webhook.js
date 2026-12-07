"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WEBHOOK_STATES = void 0;
const secret_1 = require("../secret");
/** `active`: deliveries succeed. `failing`: the last delivery failed after
 * its retries. `paused`: the webhook receives nothing until it is resumed. */
exports.WEBHOOK_STATES = ['active', 'failing', 'paused'];
function Webhook(sequelize, DataTypes) {
    const Webhook = sequelize.define('webhook', {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true,
        },
        name: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        url: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        securityMetadata: {
            type: DataTypes.JSON,
            allowNull: false,
        },
        state: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'active',
            validate: { isIn: [exports.WEBHOOK_STATES] },
        },
        // Signing secret. Never exposed by the GraphQL type: it is only returned
        // by webhookSave (creation) and webhookSecretRotate.
        secret: {
            type: DataTypes.STRING,
            allowNull: true,
            defaultValue: secret_1.generateSecret,
        },
        previousSecret: {
            type: DataTypes.STRING,
            allowNull: true,
        },
        previousSecretExpiresAt: {
            type: DataTypes.DATE,
            allowNull: true,
        },
        consecutiveFailures: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0,
        },
        pausedAt: {
            type: DataTypes.DATE,
            allowNull: true,
        },
    }, {
        freezeTableName: true,
        tableName: 'webhook',
        paranoid: true,
    });
    Webhook.associate = function (models) {
        models.webhook.hasMany(models.header, {
            as: 'headers',
            foreignKey: 'webhookId',
            sourceKey: 'id',
        });
        models.webhook.hasMany(models.eventType, {
            as: 'eventTypes',
            foreignKey: 'webhookId',
            sourceKey: 'id',
        });
        models.webhook.hasMany(models.webhookDelivery, {
            as: 'deliveries',
            foreignKey: 'webhookId',
            sourceKey: 'id',
        });
    };
    return Webhook;
}
exports.default = Webhook;
