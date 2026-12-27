// A phone only logs entries: the other pages are too dense for it. 1024px is the narrowest iPad on its side, and wider than any
// phone on its side. The width matches the redirect the other way in pages/index.vue and .phone-only in main.css.
export default defineNuxtRouteMiddleware((to) => {
  // the server cannot know the screen width
  if (import.meta.server || to.path === '/' || to.path === '/login') return
  if (matchMedia('(min-width: 1024px)').matches) return
  const nuxtApp = useNuxtApp()
  if (!nuxtApp.isHydrating) return navigateTo('/', { replace: true })
  // the server has already rendered this page: leave once it has hydrated, or the two do not match
  nuxtApp.hooks.hookOnce('app:suspense:resolve', async () => { await navigateTo('/', { replace: true }) })
})
