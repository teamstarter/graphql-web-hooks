import http from 'http'
import https from 'https'
import net from 'net'
import {
  hostnameOf,
  isBlockedAddress,
  safeLookup,
  WebhookUrlError,
} from './url'

/** The response body is kept up to this size (2 KB). */
export const RESPONSE_BODY_LIMIT = 2048

export type SendResult = {
  /** HTTP status, when the receiver answered. */
  status: number | null
  /** The first 2 KB of the response body. */
  body: string | null
  durationMs: number
  /** Why there is no response (timeout, refused address, network error). */
  error: string | null
  /** A 2xx response. */
  succeeded: boolean
}

/**
 * A text the database can store: PostgreSQL refuses the NUL character in a
 * text column, and a receiver may answer with one.
 */
function storable(text: string | null) {
  return text === null ? null : text.split('\u0000').join('\ufffd')
}

/**
 * POSTs a body to a URL, with a deadline that covers the whole exchange.
 * Redirects are not followed: a 3xx response is a failure.
 * Never throws: every problem is reported in the result.
 */
export function sendRequest({
  url,
  body,
  headers,
  timeoutMs,
  blockPrivateAddresses = false,
}: {
  url: string
  body: string
  headers: Record<string, string>
  timeoutMs: number
  blockPrivateAddresses?: boolean
}): Promise<SendResult> {
  const startedAt = Date.now()
  const done = (
    result: Omit<SendResult, 'durationMs' | 'succeeded'>
  ): SendResult => ({
    ...result,
    body: storable(result.body),
    error: storable(result.error),
    durationMs: Date.now() - startedAt,
    succeeded:
      result.status !== null && result.status >= 200 && result.status < 300,
  })

  return new Promise((resolve) => {
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      resolve(done({ status: null, body: null, error: 'Invalid URL.' }))
      return
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      resolve(
        done({
          status: null,
          body: null,
          error: 'The URL must start with https:// or http://.',
        })
      )
      return
    }
    const hostname = hostnameOf(parsed)
    if (
      blockPrivateAddresses &&
      net.isIP(hostname) &&
      isBlockedAddress(hostname)
    ) {
      resolve(
        done({
          status: null,
          body: null,
          error: `The URL of the webhook points to a private address (${hostname}).`,
        })
      )
      return
    }

    let settled = false
    const finish = (result: Omit<SendResult, 'durationMs' | 'succeeded'>) => {
      if (!settled) {
        settled = true
        clearTimeout(timer)
        resolve(done(result))
      }
    }

    let request: http.ClientRequest
    const timer = setTimeout(() => {
      finish({
        status: null,
        body: null,
        error: `No response within ${timeoutMs} ms.`,
      })
      request?.destroy()
    }, timeoutMs)

    try {
      const transport = parsed.protocol === 'https:' ? https : http
      request = transport.request(parsed, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Length': String(Buffer.byteLength(body)),
        },
        // A new connection each time: sockets are never shared between checks.
        agent: false,
        lookup: blockPrivateAddresses ? (safeLookup as any) : undefined,
      })
    } catch (error: any) {
      // Invalid header name or value, for example.
      finish({ status: null, body: null, error: error.message })
      return
    }

    request.on('response', (response) => {
      const chunks: Buffer[] = []
      let size = 0
      const end = () =>
        finish({
          status: response.statusCode || null,
          body: Buffer.concat(chunks).toString('utf8'),
          error: null,
        })
      response.on('data', (chunk: Buffer) => {
        if (size < RESPONSE_BODY_LIMIT) {
          chunks.push(chunk.subarray(0, RESPONSE_BODY_LIMIT - size))
        }
        size += chunk.length
        if (size >= RESPONSE_BODY_LIMIT) {
          // Enough of the body: stop reading the rest.
          end()
          response.destroy()
        }
      })
      response.on('end', end)
      response.on('error', end)
    })
    request.on('error', (error: any) => {
      finish({
        status: null,
        body: null,
        error:
          error instanceof WebhookUrlError
            ? error.message
            : `${error.code ? error.code + ': ' : ''}${error.message}`,
      })
    })
    request.end(body)
  })
}
