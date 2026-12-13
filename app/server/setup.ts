import { Buffer } from 'node:buffer'
import { randomInt, timingSafeEqual } from 'node:crypto'
import { BlockList, isIP } from 'node:net'

/*
 * The one-time setup code. A new server has no accounts, so whoever opens it first could make
 * themselves administrator; the code, printed only in the server's log, proves it is the
 * person who installed it. It is kept until the administrator is created, so it stays the same
 * across restarts.
 */

/**
 * Letters and digits that cannot be mistaken for each other (no 0/O, 1/I/L, 5/S, 2/Z, 8/B).
 */
const CODE_LETTERS = 'ACDEFGHJKMNPQRTUVWXY34679'

/** A new code such as "7KQ-4MX-92P": 9 characters, about 42 bits. */
export function newSetupCode(): string {
  const characters = Array.from(
    { length: 9 },
    () => CODE_LETTERS[randomInt(CODE_LETTERS.length)],
  )

  return [0, 3, 6].map((start) => characters.slice(start, start + 3).join('')).join('-')
}

/** The code as typed, in capitals and without spaces or dashes, for comparing. */
export function plainSetupCode(typed: string): string {
  return typed.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function setupCodeMatches(typed: unknown, code: string): boolean {
  if (typeof typed !== 'string') {
    return false
  }
  const given = Buffer.from(plainSetupCode(typed))
  const expected = Buffer.from(plainSetupCode(code))

  return given.length === expected.length && timingSafeEqual(given, expected)
}

/**
 * The box printed in the server's log while it waits to be set up. Inside Docker the server
 * cannot see the computer's own address, so it shows the usual placeholder with the port it
 * is published on (MAZONO_PORT), or the address set in MAZONO_URL.
 */
export function setupBanner(input: { code: string; port: number; url?: string }): string {
  const address = input.url?.trim() || `http://<server-ip>:${input.port}`
  const lines = [
    'Mazono is ready to set up.',
    'Open it in a browser:',
    `  ${address}`,
    'From your own network (home or Tailscale) no code is needed.',
    `From the internet, the setup code:  ${input.code}`,
  ]
  const rule = '─'.repeat(Math.max(...lines.map((line) => line.length)) + 2)

  return [rule, ...lines.map((line) => ` ${line}`), rule, ''].join('\n')
}

/**
 * Addresses that only people on your own network can have (home network, Tailscale, this
 * computer).
 */
const OWN_ADDRESSES = new BlockList()
for (const [address, prefix] of [
  ['127.0.0.0', 8],
  ['10.0.0.0', 8],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
  ['169.254.0.0', 16],
  ['100.64.0.0', 10], // Tailscale
] as const) {
  OWN_ADDRESSES.addSubnet(address, prefix, 'ipv4')
}

for (const [address, prefix] of [
  ['::1', 128],
  ['fc00::', 7], // unique local, also Tailscale's
  ['fe80::', 10],
] as const) {
  OWN_ADDRESSES.addSubnet(address, prefix, 'ipv6')
}

function isOwnAddress(address: string): boolean {
  const plain = address.replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, '')
  const kind = isIP(plain)
  if (kind === 0) {
    return false
  }

  return OWN_ADDRESSES.check(plain, kind === 4 ? 'ipv4' : 'ipv6')
}

/** Names that only work inside a home network or a tailnet ("raspberrypi", "nas.local"). */
const OWN_NAME = /^(?:[a-z\d-]+|.+\.(?:local|lan|home|internal|home\.arpa|ts\.net))$/i

/**
 * Whether the setup page was opened from your own network, where no setup code is needed:
 * the visitor's address is a home-network, Tailscale or this computer's address, AND the
 * address typed in the browser is one too (an IP like 192.168.1.20, or a name such as
 * raspberrypi, nas.local or pi.tailnet.ts.net). From anywhere else, such as a public domain or
 * address, a stranger could get there first, so the code from the server's log is needed.
 */
export function isOwnNetwork(visitor: string, typedHost: string): boolean {
  if (!isOwnAddress(visitor)) {
    return false
  }
  const host = typedHost
    .trim()
    .replace(/^\[(.*)\](?::\d+)?$/, '$1')
    .replace(/^([^:]+):\d+$/, '$1')
  if (isIP(host)) {
    return isOwnAddress(host)
  }

  return OWN_NAME.test(host)
}
