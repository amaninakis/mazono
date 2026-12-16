import { describe, expect, it } from 'vitest'
import { licenseOf, packageDirOf, urlOf } from './licenses'

describe('packageDirOf', () => {
  it('finds the package a bundled module comes from', () => {
    expect(packageDirOf('/app/node_modules/vue/dist/vue.runtime.esm-bundler.js')).toBe(
      '/app/node_modules/vue',
    )

    expect(packageDirOf('/app/node_modules/@vue/shared/dist/shared.js')).toBe(
      '/app/node_modules/@vue/shared',
    )
  })

  it('takes the innermost package of a nested one', () => {
    expect(packageDirOf('/app/node_modules/a/node_modules/b/index.js?commonjs')).toBe(
      '/app/node_modules/a/node_modules/b',
    )
  })

  it('leaves out our own code', () => {
    expect(packageDirOf('/app/src/main.ts')).toBeUndefined()
    expect(packageDirOf('\0vite/preload-helper.js')).toBeUndefined()
  })
})

describe('licenseOf', () => {
  it('reads every shape package.json uses', () => {
    expect(licenseOf({ license: 'MIT' })).toBe('MIT')
    expect(licenseOf({ license: { type: 'ISC' } })).toBe('ISC')
    expect(licenseOf({ licenses: [{ type: 'MIT' }, { type: 'Apache-2.0' }] })).toBe(
      'MIT OR Apache-2.0',
    )

    expect(licenseOf({})).toBe('UNKNOWN')
  })
})

describe('urlOf', () => {
  it('prefers the homepage', () => {
    expect(urlOf({ homepage: 'https://vuejs.org', repository: 'vuejs/core' })).toBe(
      'https://vuejs.org',
    )
  })

  it('turns a repository into a web link', () => {
    expect(urlOf({ repository: 'dexie/Dexie.js' })).toBe('https://github.com/dexie/Dexie.js')
    expect(urlOf({ repository: { url: 'git+https://github.com/fastify/fastify.git' } })).toBe(
      'https://github.com/fastify/fastify',
    )

    expect(urlOf({})).toBeUndefined()
  })
})
