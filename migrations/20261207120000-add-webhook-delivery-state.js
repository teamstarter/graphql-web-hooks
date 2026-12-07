'use strict'
const crypto = require('crypto')

// Same format as src/secret.ts: existing webhooks get a signing secret too.
const newSecret = () => `whsec_${crypto.randomBytes(32).toString('hex')}`

module.exports = {
  up: async function (queryInterface, Sequelize) {
    await queryInterface.addColumn('webhook', 'name', {
      type: Sequelize.STRING,
      allowNull: true,
    })
    await queryInterface.addColumn('webhook', 'state', {
      type: Sequelize.STRING,
      allowNull: false,
      defaultValue: 'active',
    })
    await queryInterface.addColumn('webhook', 'secret', {
      type: Sequelize.STRING,
      allowNull: true,
    })
    await queryInterface.addColumn('webhook', 'previousSecret', {
      type: Sequelize.STRING,
      allowNull: true,
    })
    await queryInterface.addColumn('webhook', 'previousSecretExpiresAt', {
      type: Sequelize.DATE,
      allowNull: true,
    })
    await queryInterface.addColumn('webhook', 'consecutiveFailures', {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 0,
    })
    await queryInterface.addColumn('webhook', 'pausedAt', {
      type: Sequelize.DATE,
      allowNull: true,
    })

    const [webhooks] = await queryInterface.sequelize.query(
      'SELECT id FROM ' +
        queryInterface.quoteIdentifier('webhook') +
        ' WHERE ' +
        queryInterface.quoteIdentifier('secret') +
        ' IS NULL'
    )
    for (const webhook of webhooks) {
      await queryInterface.bulkUpdate(
        'webhook',
        { secret: newSecret() },
        { id: webhook.id }
      )
    }
  },

  down: async function (queryInterface) {
    for (const column of [
      'pausedAt',
      'consecutiveFailures',
      'previousSecretExpiresAt',
      'previousSecret',
      'secret',
      'state',
      'name',
    ]) {
      await queryInterface.removeColumn('webhook', column)
    }
  },
}
