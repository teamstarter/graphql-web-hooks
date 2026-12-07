exports.cleanupTestsEnv = () => {
  process.env.NO_ASYNC = true
}

/**
 * Runs a GraphQL operation on an Apollo server as the given user, without HTTP.
 * Returns { data, errors }.
 */
exports.executeAs = async (server, userId, query, variables = {}) => {
  const response = await server.executeOperation(
    { query, variables },
    {
      contextValue: {
        headers: userId === null ? {} : { userid: String(userId) },
      },
    }
  )
  return response.body.singleResult
}

exports.getMetadataFromContext = (context) => {
  return context.headers.userid
    ? { userId: parseInt(context.headers.userid, 10) }
    : null
}

function removeTimestampFromObject(obj, additionnalFieldsToRemove) {
  const { createdAt, updatedAt, deletedAt, ...rest } = obj.get
    ? obj.get({
        plain: true,
      })
    : obj

  if (additionnalFieldsToRemove) {
    for (const field of additionnalFieldsToRemove) {
      if (rest[field]) {
        rest[field] = 'redacted'
      }
    }
  }

  return {
    ...rest,
    createdAt: createdAt ? 'redacted' : createdAt,
    updatedAt: updatedAt ? 'redacted' : updatedAt,
    deletedAt: deletedAt ? 'redacted' : deletedAt,
  }
}

/**
 * Remove timestamps from given array/obj
 * @param {any[] | any]} objInArray An array of objects or an object
 * @param {*} additionnalFieldsToRemove
 * @returns anything, trimed from there timestamps
 */
exports.removeTimestamps = function (objInArray, additionnalFieldsToRemove) {
  if (objInArray.length) {
    return objInArray.map((obj) => {
      return removeTimestampFromObject(obj, additionnalFieldsToRemove)
    })
  }
  return removeTimestampFromObject(objInArray, additionnalFieldsToRemove)
}
