import dns from 'dns'
import net from 'net'

export type UrlOptions = {
  /** Only accept `https://` URLs. */
  requireHttps?: boolean
  /**
   * Refuse the private, loopback, link-local and metadata addresses, checked
   * when the webhook is saved and on every send, after DNS resolution.
   */
  blockPrivateAddresses?: boolean
}

/** An error the host can show as is: the URL of the webhook is refused. */
export class WebhookUrlError extends Error {
  code: string
  constructor(message: string, code: string) {
    super(message)
    this.name = 'WebhookUrlError'
    this.code = code
    // Keeps `instanceof` working when compiled to ES5.
    Object.setPrototypeOf(this, WebhookUrlError.prototype)
  }
}

const blockList = new net.BlockList()
// IPv4: "this network", private, loopback, link-local (and cloud metadata).
blockList.addSubnet('0.0.0.0', 8, 'ipv4')
blockList.addSubnet('10.0.0.0', 8, 'ipv4')
blockList.addSubnet('127.0.0.0', 8, 'ipv4')
blockList.addSubnet('169.254.0.0', 16, 'ipv4')
blockList.addSubnet('172.16.0.0', 12, 'ipv4')
blockList.addSubnet('192.168.0.0', 16, 'ipv4')
// IPv6: unspecified, loopback, unique local (includes fd00:ec2::254), link-local.
blockList.addAddress('::', 'ipv6')
blockList.addAddress('::1', 'ipv6')
blockList.addSubnet('fc00::', 7, 'ipv6')
blockList.addSubnet('fe80::', 10, 'ipv6')

/** The 8 groups of an IPv6 address, as numbers. */
function ipv6Groups(address: string): number[] | null {
  let text = address.toLowerCase().split('%')[0]
  // A trailing dotted IPv4 (::ffff:127.0.0.1) becomes two groups.
  const dotted = text.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (dotted) {
    const [a, b, c, d] = dotted.slice(1).map(Number)
    text =
      text.slice(0, -dotted[0].length) +
      ((a << 8) | b).toString(16) +
      ':' +
      ((c << 8) | d).toString(16)
  }
  const [head, tail] = text.split('::')
  const headGroups = head ? head.split(':') : []
  const tailGroups = tail !== undefined && tail ? tail.split(':') : []
  const missing =
    tail === undefined ? 0 : 8 - headGroups.length - tailGroups.length
  const groups = [
    ...headGroups,
    ...new Array(missing).fill('0'),
    ...tailGroups,
  ].map((group) => parseInt(group, 16))
  return groups.length === 8 && groups.every((g) => g >= 0 && g <= 0xffff)
    ? groups
    : null
}

/**
 * Whether a webhook may not reach this IP address. Anything that is not an IP
 * address is refused.
 */
export function isBlockedAddress(address: string): boolean {
  const family = net.isIP(address)
  if (family === 4) {
    return blockList.check(address, 'ipv4')
  }
  if (family === 6) {
    const groups = ipv6Groups(address)
    if (!groups) {
      return true
    }
    // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible (::a.b.c.d) addresses.
    if (
      groups.slice(0, 5).every((g) => g === 0) &&
      (groups[5] === 0xffff || (groups[5] === 0 && groups[6] !== 0))
    ) {
      const ipv4 = [
        groups[6] >> 8,
        groups[6] & 0xff,
        groups[7] >> 8,
        groups[7] & 0xff,
      ].join('.')
      return blockList.check(ipv4, 'ipv4')
    }
    return blockList.check(address.split('%')[0], 'ipv6')
  }
  return true
}

function blockedAddressError(hostname: string, address: string) {
  return new WebhookUrlError(
    `The URL of the webhook points to a private address (${hostname} is ${address}).`,
    'GWH_BLOCKED_ADDRESS'
  )
}

/** The host name of a URL, without the brackets of an IPv6 address. */
export function hostnameOf(url: URL) {
  return url.hostname.replace(/^\[(.*)\]$/, '$1')
}

/**
 * A `lookup` for http.request that refuses private addresses at connection
 * time: the address checked is the one the socket connects to, so a DNS
 * answer cannot change between the check and the connection.
 */
export function safeLookup(
  hostname: string,
  options: any,
  callback: (...args: any[]) => void
) {
  const lookupOptions = typeof options === 'object' && options ? options : {}
  dns.lookup(hostname, { ...lookupOptions, all: true }, (error, addresses) => {
    if (error) {
      callback(error)
      return
    }
    const list = addresses as unknown as dns.LookupAddress[]
    const blocked = list.find((entry) => isBlockedAddress(entry.address))
    if (blocked) {
      callback(blockedAddressError(hostname, blocked.address))
      return
    }
    if (list.length === 0) {
      callback(
        new WebhookUrlError(
          `The host of the webhook URL cannot be resolved (${hostname}).`,
          'GWH_UNRESOLVED_HOST'
        )
      )
      return
    }
    if (lookupOptions.all) {
      callback(null, list)
      return
    }
    callback(null, list[0].address, list[0].family)
  })
}

/**
 * Parses and checks a webhook URL against the options. Without options, the
 * URL is only parsed when it is sent (the behaviour of the versions before 4.2).
 * Resolves the host name when `blockPrivateAddresses` is on.
 */
export async function validateWebhookUrl(
  url: string,
  { requireHttps = false, blockPrivateAddresses = false }: UrlOptions = {}
): Promise<URL | null> {
  if (!requireHttps && !blockPrivateAddresses) {
    return null
  }
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new WebhookUrlError(
      'The URL of the webhook is not a valid URL.',
      'GWH_INVALID_URL'
    )
  }
  if (requireHttps && parsed.protocol !== 'https:') {
    throw new WebhookUrlError(
      'The URL of the webhook must start with https://.',
      'GWH_HTTPS_REQUIRED'
    )
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new WebhookUrlError(
      'The URL of the webhook must start with https:// or http://.',
      'GWH_INVALID_URL'
    )
  }
  if (blockPrivateAddresses) {
    const hostname = hostnameOf(parsed)
    if (net.isIP(hostname)) {
      if (isBlockedAddress(hostname)) {
        throw blockedAddressError(hostname, hostname)
      }
    } else {
      await new Promise<void>((resolve, reject) =>
        safeLookup(hostname, { all: true }, (error: any) => {
          if (error && !(error instanceof WebhookUrlError)) {
            reject(
              new WebhookUrlError(
                `The host of the webhook URL cannot be resolved (${hostname}).`,
                'GWH_UNRESOLVED_HOST'
              )
            )
            return
          }
          if (error) {
            reject(error)
          } else {
            resolve()
          }
        })
      )
    }
  }
  return parsed
}
