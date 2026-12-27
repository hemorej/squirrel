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
                { name: 'theme-color', content: '#E8F2DF' },
            ],
            link: [
                { rel: 'manifest', href: '/site.webmanifest?v=2' },
                { rel: 'icon', type: 'image/png', href: '/favicon.png?v=2' },
                { rel: 'apple-touch-icon', href: '/apple-touch-icon.png?v=2' },
                { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/fredoka-var.woff2', crossorigin: 'anonymous' },
                { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/nunito-var.woff2', crossorigin: 'anonymous' },
            ],
        },
    },

    routeRules: { '/history': { redirect: '/charts' }, '/buckets': { redirect: '/budgets' }, '/overview': { redirect: '/' } },

    // Icons are served from here, never from the Iconify API. The server bundle also tells the module which collections exist,
    // without which `i-heroicons-*` names do not resolve. .ts files are scanned too: status and type icons are named in shared/utils/status.ts and app/utils/display.ts
    icon: { fallbackToApi: false, serverBundle: { collections: ['heroicons', 'lucide'] }, clientBundle: { scan: { globInclude: ['app/**/*.{vue,ts}', 'shared/**/*.ts'] } } },
    sourcemap: { client: false, server: false },
    devtools: { enabled: false },
    typescript: { strict: true },
    build: { transpile: ['vue-router'] },
    nitro: {
        compressPublicAssets: { gzip: true, brotli: false },
        esbuild: { options: { target: 'es2022' } },
    },
})
