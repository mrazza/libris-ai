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
  ],
  app: {
    head: {
      title: 'LibrisAI Cataloger',
      meta: [
        { name: 'description', content: 'Hands-Free Book Scanner & Cataloging System' }
      ]
    }
  }
})
