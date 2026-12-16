import type { Plugin } from 'vite'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/*
 * The open-source software Mazono ships, for Settings → Σχετικά και άδειες. At build time it
 * lists the packages that end up in the app (every module in the bundle, plus the icons and the
 * offline worker added by plugins) and those the server runs (its dependencies and theirs),
 * then writes licenses.json for the page and third-party-licenses.txt with each package's own
 * licence and notice files. Made from what is really shipped, so it never goes out of date.
 */

export interface ShippedPackage {
  name: string
  version: string
  license: string
  url?: string
  /** Named in package.json (the rest come with these). */
  direct: boolean
}

export interface LicenseList {
  app: ShippedPackage[]
  server: ShippedPackage[]
  total: number
}

interface PackageJson {
  name: string
  version: string
  license?: string | { type?: string }
  licenses?: { type?: string }[]
  homepage?: string
  repository?: string | { url?: string }
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  optionalDependencies?: Record<string, string>
}

const MARKER = '/node_modules/'

/** The folder of the package a bundled module comes from, or undefined for our own code. */
export function packageDirOf(moduleId: string): string | undefined {
  const path = moduleId.replaceAll('\\', '/').replace(/^\0/, '').split('?')[0]
  const at = path.lastIndexOf(MARKER)
  if (at < 0) {
    return undefined
  }

  const rest = path.slice(at + MARKER.length).split('/')
  const nameParts = rest[0].startsWith('@') ? 2 : 1
  if (rest.length <= nameParts) {
    return undefined
  }

  return path.slice(0, at + MARKER.length) + rest.slice(0, nameParts).join('/')
}

/** The licence as one SPDX-like word, whatever shape the package.json gives it in. */
export function licenseOf(pkg: Pick<PackageJson, 'license' | 'licenses'>): string {
  if (typeof pkg.license === 'string') {
    return pkg.license
  }
  if (pkg.license?.type) {
    return pkg.license.type
  }
  const old = pkg.licenses
    ?.map((entry) => entry.type)
    .filter(Boolean)
    .join(' OR ')

  return old || 'UNKNOWN'
}

/** A web address for the package: its homepage, or its repository as a plain https link. */
export function urlOf(pkg: Pick<PackageJson, 'homepage' | 'repository'>): string | undefined {
  if (pkg.homepage) {
    return pkg.homepage
  }
  const repository = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url
  if (!repository) {
    return undefined
  }
  if (/^[\w.-]+\/[\w.-]+$/.test(repository)) {
    return `https://github.com/${repository}`
  }

  return repository
    .replace(/^git\+/, '')
    .replace(/^git:\/\//, 'https://')
    .replace(/^ssh:\/\/git@/, 'https://')
    .replace(/\.git$/, '')
}

function readPackage(dir: string): PackageJson | undefined {
  try {
    return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as PackageJson
  } catch {
    return undefined
  }
}

/** Where Node finds `name` when required from `fromDir`: nested first, then the top level. */
function resolvePackage(name: string, fromDir: string, root: string): string | undefined {
  const nested = join(fromDir, 'node_modules', name)
  if (existsSync(join(nested, 'package.json'))) {
    return nested
  }
  const top = join(root, 'node_modules', name)

  return existsSync(join(top, 'package.json')) ? top : undefined
}

/** A package and everything it needs to run, as folders. */
function withDependencies(dirs: Iterable<string>, root: string): Set<string> {
  const found = new Set<string>()
  const waiting = [...dirs]
  while (waiting.length) {
    const dir = waiting.pop()!
    if (found.has(dir)) {
      continue
    }
    found.add(dir)
    const pkg = readPackage(dir)
    for (const name of Object.keys({ ...pkg?.dependencies, ...pkg?.optionalDependencies })) {
      const next = resolvePackage(name, dir, root)
      if (next) {
        waiting.push(next)
      }
    }
  }

  return found
}

/** The package's own licence and notice files, as they are. */
function licenseTexts(dir: string): string[] {
  let files: string[] = []
  try {
    files = readdirSync(dir).filter((file) => /^(?:licen[cs]e|copying|notice)/i.test(file))
  } catch {
    // unreadable folder: listed without its texts
  }

  return files.sort().map((file) => readFileSync(join(dir, file), 'utf8').trim())
}

function describe(dirs: Iterable<string>, ourNames: Set<string>): ShippedPackage[] {
  const list: ShippedPackage[] = []
  for (const dir of dirs) {
    const pkg = readPackage(dir)
    if (!pkg) {
      continue
    }
    list.push({
      name: pkg.name,
      version: pkg.version,
      license: licenseOf(pkg),
      url: urlOf(pkg),
      direct: ourNames.has(pkg.name),
    })
  }

  return list.sort((left, right) => left.name.localeCompare(right.name))
}

const LOGO_FONT = [
  'Comfortaa (the font of the Mazono wordmark, drawn as outlines)',
  'Copyright The Comfortaa Project Authors',
  'Licensed under the SIL Open Font License 1.1: https://openfontlicense.org',
].join('\n')

/**
 * The Vite plugin. `alsoInApp` names packages that plugins put in the app outside the main
 * bundle (the icon set, the offline worker).
 */
export function openSourceLicenses(options: { root: string; alsoInApp: string[] }): Plugin {
  return {
    name: 'mazono-open-source-licenses',
    apply: 'build',
    generateBundle(_options, bundle) {
      const { root } = options
      const own = readPackage(root)!
      const ourNames = new Set(Object.keys({ ...own.dependencies, ...own.devDependencies }))

      // Only modules with code left in the app after tree-shaking.
      const appDirs = new Set<string>()
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk') {
          continue
        }

        for (const [id, rendered] of Object.entries(output.modules)) {
          const dir = rendered.renderedLength > 0 ? packageDirOf(id) : undefined
          if (dir) {
            appDirs.add(dir)
          }
        }
      }

      // Packages the app imports by name (vue only passes on @vue/runtime-dom, say) count too.
      const loadedDirs = new Set<string>()
      for (const id of this.getModuleIds()) {
        const dir = packageDirOf(id)
        if (dir) {
          loadedDirs.add(dir)
        }
      }

      for (const dir of loadedDirs) {
        const name = readPackage(dir)?.name
        if (name && own.dependencies?.[name]) {
          appDirs.add(dir)
        }
      }

      for (const name of options.alsoInApp) {
        const dir = resolvePackage(name, root, root)
        if (dir) {
          appDirs.add(dir)
        }
      }

      // The server runs the dependencies the app does not load, and what they need.
      const appNames = new Set(
        [...appDirs, ...loadedDirs].map((dir) => readPackage(dir)?.name),
      )
      const serverRoots = Object.keys(own.dependencies ?? {})
        .filter((name) => !appNames.has(name))
        .map((name) => resolvePackage(name, root, root))
        .filter((dir): dir is string => Boolean(dir))
      const serverDirs = [...withDependencies(serverRoots, root)].filter(
        (dir) => !appDirs.has(dir),
      )

      const app = describe(appDirs, ourNames)
      const server = describe(serverDirs, ourNames)
      const list: LicenseList = { app, server, total: app.length + server.length }
      this.emitFile({ type: 'asset', fileName: 'licenses.json', source: JSON.stringify(list) })

      const sections = [...appDirs, ...serverDirs].flatMap((dir) => {
        const pkg = readPackage(dir)
        if (!pkg) {
          return []
        }
        const texts = licenseTexts(dir)
        const heading = `${pkg.name} ${pkg.version} (${licenseOf(pkg)})${urlOf(pkg) ? `\n${urlOf(pkg)}` : ''}`

        return [
          `${heading}\n\n${texts.length ? texts.join('\n\n') : `Licence: ${licenseOf(pkg)}`}`,
        ]
      })
      const text = [
        'Open-source software in Mazono, with each package’s own licence and notices.',
        LOGO_FONT,
        ...sections.sort((left, right) => left.localeCompare(right)),
      ].join(`\n\n${'='.repeat(72)}\n\n`)
      this.emitFile({
        type: 'asset',
        fileName: 'third-party-licenses.txt',
        source: `${text}\n`,
      })
    },
  }
}
