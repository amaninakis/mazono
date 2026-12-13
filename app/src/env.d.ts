/** App version, injected by Vite at build time. */
declare const APP_VERSION: string
/** The online demo build (vite.config.ts, src/demo.ts). */
declare const IS_DEMO: boolean

declare module '*.vue' {
  import type { DefineComponent } from 'vue'

  const component: DefineComponent
  export default component
}
