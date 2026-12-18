import type { Language } from './core/types'
import { todayISO } from './core/dates'
import { demoGrove, type DemoNames } from './core/demo'
import { localDb } from './db/db'
import { currentFarmId, importFarm } from './db/repo'
import i18n from './i18n'

/**
 * The online demo (built with MAZONO_DEMO=1, see vite.config.ts): no server, and an empty
 * phone gets the example grove (core/demo.ts) in the app's language. In the demo bar
 * «Επαναφορά παραδείγματος» wipes what the visitor changed and loads it again, and «Σβήσιμο
 * παραδείγματος» wipes it for good, so the visitor sets up an empty grove of their own (until
 * they bring the example back). All of it stays in this browser.
 */
export const isDemo = IS_DEMO

/** Set while the visitor tries the app with their own grove instead of the example. */
const OWN_GROVE_KEY = 'mazono.demo.ownGrove'

function storage(): Storage | undefined {
  try {
    return localStorage
  } catch {
    return undefined // blocked: the demo then always opens on the example
  }
}

/** Whether the visitor cleared the example to try their own grove. */
export function triesOwnGrove(): boolean {
  return storage()?.getItem(OWN_GROVE_KEY) === '1'
}

function demoNames(): DemoNames {
  const text = i18n.t.bind(i18n)

  return {
    grove: text('demo.grove'),
    fields: [
      text('demo.field1'),
      text('demo.field2'),
      text('demo.field3'),
      text('demo.field4'),
    ],
    mills: [text('demo.mill1'), text('demo.mill2')],
    buyers: [text('demo.buyer1'), text('demo.buyer2')],
    sack: text('unitPreset.sack'),
    sacks: text('unitPresetPlural.sack'),
    halfSack: text('unitPreset.halfSack'),
    halfSacks: text('unitPresetPlural.halfSack'),
    sprayingTask: text('demo.sprayingTask'),
    fertilizer: text('demo.fertilizer'),
    fuelParty: text('demo.fuelParty'),
    suppliesParty: text('demo.suppliesParty'),
    labourParty: text('demo.labourParty'),
    subsidyParty: text('demo.subsidyParty'),
  }
}

/** Loads the example grove when this phone has none (the first visit, or after a reset). */
export async function loadDemoIfEmpty(): Promise<void> {
  if (triesOwnGrove() || (await currentFarmId())) {
    return
  }
  const grove = demoGrove({
    language: i18n.language as Language,
    today: todayISO(),
    names: demoNames(),
  })
  await importFarm(grove)
}

/** Back to the example grove as it was, in the language now chosen. */
export async function resetDemo(): Promise<void> {
  storage()?.removeItem(OWN_GROVE_KEY)
  await localDb().delete()
  location.replace(import.meta.env.BASE_URL)
}

/** Clear the example and start the setup of an empty grove of the visitor's own. */
export async function clearDemo(): Promise<void> {
  storage()?.setItem(OWN_GROVE_KEY, '1')
  await localDb().delete()
  location.replace(import.meta.env.BASE_URL)
}
