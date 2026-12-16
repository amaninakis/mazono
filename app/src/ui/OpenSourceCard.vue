<script setup lang="ts">
import { onMounted, ref } from 'vue'

/*
 * Settings → Σχετικά και άδειες: the open-source software Mazono is built on. The lists come
 * from the build (build/licenses.ts): the packages named in package.json are shown, and the
 * link opens every package with its full licence text.
 */

interface ShippedPackage {
  name: string
  version: string
  license: string
  url?: string
  direct: boolean
}

interface LicenseList {
  app: ShippedPackage[]
  server: ShippedPackage[]
  total: number
}

const base = import.meta.env.BASE_URL
const list = ref<LicenseList>()
const failed = ref(false)

onMounted(async () => {
  try {
    const response = await fetch(`${base}licenses.json`)
    if (!response.ok) {
      throw new Error(String(response.status))
    }
    list.value = (await response.json()) as LicenseList
  } catch {
    failed.value = true
  }
})

function named(packages: ShippedPackage[]) {
  return packages.filter((item) => item.direct)
}
</script>

<template>
  <section class="card open-source">
    <h2>{{ $t('settings.openSourceTitle') }}</h2>
    <p class="plain-text">{{ $t('settings.openSourceHelp') }}</p>

    <template v-if="list">
      <span class="label">{{ $t('settings.openSourceApp') }}</span>
      <ul class="license-list">
        <li v-for="item in named(list.app)" :key="item.name">
          <a v-if="item.url" :href="item.url" target="_blank" rel="noopener">{{
            item.name
          }}</a>
          <span v-else>{{ item.name }}</span>
          <span class="muted">{{ item.license }}</span>
        </li>
      </ul>
      <template v-if="named(list.server).length">
        <span class="label">{{ $t('settings.openSourceServer') }}</span>
        <ul class="license-list">
          <li v-for="item in named(list.server)" :key="item.name">
            <a v-if="item.url" :href="item.url" target="_blank" rel="noopener">{{
              item.name
            }}</a>
            <span v-else>{{ item.name }}</span>
            <span class="muted">{{ item.license }}</span>
          </li>
        </ul>
      </template>
    </template>
    <p v-else-if="failed" class="hint">{{ $t('settings.openSourceOffline') }}</p>

    <span class="label">{{ $t('settings.openSourceLogo') }}</span>
    <ul class="license-list">
      <li>
        <a href="https://fonts.google.com/specimen/Comfortaa" target="_blank" rel="noopener">{{
          $t('settings.openSourceFont')
        }}</a>
        <span class="muted">OFL-1.1</span>
      </li>
    </ul>

    <div class="link-row">
      <a :href="`${base}third-party-licenses.txt`" target="_blank" rel="noopener">{{
        list
          ? $t('settings.openSourceAll', { number: list.total })
          : $t('settings.openSourceAllNoCount')
      }}</a>
    </div>
  </section>
</template>
