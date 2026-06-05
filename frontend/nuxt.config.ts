export default defineNuxtConfig({
  compatibilityDate: '2026-06-04',
  devtools: { enabled: false },
  telemetry: false,
  typescript: {
    strict: true,
    typeCheck: false
  },
  modules: [
    '@nuxt/test-utils/module'
  ]
})
