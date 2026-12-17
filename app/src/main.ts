import I18NextVue from 'i18next-vue'
import { registerSW } from 'virtual:pwa-register'
import { createApp } from 'vue'
import App from './App.vue'
import { openLocalDatabase } from './db/db'
import i18next from './i18n'
import { router } from './router'
import { startAccount } from './sync/account'
import { watchPresses } from './ui/formMotion'
import { growSettingsFromGear } from './ui/settingsTransition'
import { applyTheme } from './ui/theme'
import './styles.css'
import 'virtual:nuxt-icon-bundle/register'

registerSW({ immediate: true })
applyTheme()

// Ask the browser to keep our data even when storage runs low.
void navigator.storage?.persist?.()

// Open the grove data on this phone, then start: is there a sync server, and who is signed
// in? (The app shows a loading screen meanwhile.)
openLocalDatabase()
void startAccount()
growSettingsFromGear(router)
watchPresses()
createApp(App).use(router).use(I18NextVue, { i18next }).mount('#root')
