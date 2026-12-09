export default defineNuxtRouteMiddleware((to) => {
  const { loggedIn } = useUserSession()
  if (!loggedIn.value && to.path !== '/login') return navigateTo('/login')
  // a setup link must still work while signed in
  if (loggedIn.value && to.path === '/login' && !to.hash) return navigateTo('/')
})
