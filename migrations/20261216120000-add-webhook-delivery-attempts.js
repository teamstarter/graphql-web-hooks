'use strict'
module.exports = {
  // The time, response status, duration and error of each attempt of a
  // delivery, oldest first. The rows sent before this migration get [].
  up: async function (queryInterface, Sequelize) {
    await queryInterface.addColumn('webhookDelivery', 'attempts', {
      type: Sequelize.JSON,
      allowNull: false,
      // A literal: the same SQL on SQLite and PostgreSQL.
      defaultValue: Sequelize.literal("'[]'"),
    })
  },
  down: async function (queryInterface) {
    await queryInterface.removeColumn('webhookDelivery', 'attempts')
  },
}
