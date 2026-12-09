// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
    compatibilityDate: '2026-07-29',
    future: { compatibilityVersion: 4 },

    modules: ['@nuxt/ui', 'nuxt-auth-utils'],

    // Passkeys (nuxt-auth-utils + SimpleWebAuthn)
    auth: { webAuthn: true },

    css: ['~/assets/css/main.css'],

    // Server-only values. In production they arrive as NUXT_* variables from the
    // .env the deploy renders; the build sees no secrets.
    runtimeConfig: {
        databaseUrl: process.env.DATABASE_URL,
        anthropicApiKey: process.env.ANTHROPIC_API_KEY,
        // Web push. NUXT_VAPID_PUBLIC_KEY / NUXT_VAPID_PRIVATE_KEY come from `pnpm vapid`; the subject is where push services can reach us.
        vapidPublicKey: '',
        vapidPrivateKey: '',
        vapidSubject: 'https://squirrel.jerome-arfouche.ca',
        session: {
            maxAge: 60 * 60 * 24 * 30,
            cookie: { sameSite: 'strict' },
            // sessions are sealed with a secret derived from NUXT_APP_SECRET
        } as any,
    },

    app: {
        head: {
            title: 'Squirrel',
            meta: [
                { name: 'apple-mobile-web-app-capable', content: 'yes' },
                { name: 'apple-mobile-web-app-title', content: 'Squirrel' },
            ],
            link: [{ rel: 'manifest', href: '/site.webmanifest' }],
        },
    },

    icon: { serverBundle: false, clientBundle: { scan: true } },
    sourcemap: { client: false, server: false },
    devtools: { enabled: false },
    typescript: { strict: true },
    build: { transpile: ['vue-router'] },
    nitro: {
        compressPublicAssets: { gzip: true, brotli: false },
        esbuild: { options: { target: 'es2022' } },
    },
})
