const http = require('http')

/**
 * A local HTTP server that plays the receiver of the webhooks.
 * Paths: /ok (200), /unauthorized (401), /error (500), /slow (answers after
 * 2 s), /big (200 with a 5 KB body), /redirect (302 to /ok), /nul (200 with
 * a NUL character in the body).
 * Every request is recorded with its headers and raw body.
 */
async function startFakeReceiver() {
  const requests = []
  const server = http.createServer((req, res) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8')
      requests.push({ path: req.url, headers: req.headers, body })
      switch (req.url) {
        case '/ok':
          res.writeHead(200, { 'Content-Type': 'text/plain' })
          res.end('ok')
          return
        case '/unauthorized':
          res.writeHead(401)
          res.end('Bad token')
          return
        case '/error':
          res.writeHead(500)
          res.end('Internal error')
          return
        case '/slow':
          setTimeout(() => {
            res.writeHead(200)
            res.end('late')
          }, 2000)
          return
        case '/big':
          res.writeHead(200)
          res.end('x'.repeat(5000))
          return
        case '/nul':
          res.writeHead(200)
          res.end('a\u0000b')
          return
        case '/redirect':
          res.writeHead(302, { Location: '/ok' })
          res.end()
          return
        default:
          res.writeHead(404)
          res.end('Not found')
      }
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  return {
    url: (path) => `http://127.0.0.1:${port}${path}`,
    requests,
    reset: () => requests.splice(0, requests.length),
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections && server.closeAllConnections()
        server.close(() => resolve())
      }),
  }
}

module.exports = { startFakeReceiver }
