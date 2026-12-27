<script setup lang="ts">
const signOut = useSignOut()
const nav = [
  { to: '/', label: 'Overview', icon: 'i-heroicons-squares-2x2' },
  { to: '/entries', label: 'Entries', icon: 'i-heroicons-list-bullet' },
  { to: '/budgets', label: 'Budgets', icon: 'i-heroicons-archive-box' },
  { to: '/merchants', label: 'Merchants', icon: 'i-heroicons-bookmark' },
  { to: '/charts', label: 'Charts', icon: 'i-heroicons-chart-bar' },
]
</script>

<template>
  <div class="flex min-h-dvh flex-col md:flex-row">
    <!-- no room for the sidebar: just the way home -->
    <NuxtLink to="/" class="flex min-h-11 items-center gap-2 self-start px-4 pt-4 md:hidden">
      <img src="/acorn.png" alt="" class="size-8">
      <span class="font-display text-2xl">Squirrel</span>
    </NuxtLink>
    <aside class="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-2 border-r-2 border-pine bg-white p-4 md:flex">
      <NuxtLink to="/" class="mb-4 flex items-center gap-2 px-2 py-2">
        <img src="/acorn.png" alt="" class="size-8">
        <span class="font-display text-2xl">Squirrel</span>
      </NuxtLink>
      <nav aria-label="Main" class="flex flex-col gap-2">
        <NuxtLink
          v-for="n in nav" :key="n.to" :to="n.to"
          class="flex min-h-11 items-center gap-3 rounded-2xl border-[2.5px] border-transparent px-3 font-extrabold hover:bg-sage-deep"
          active-class="!border-pine !bg-honey-500 shadow-[0_4px_0_var(--color-pine)]"
        >
          <UIcon :name="n.icon" class="size-5" />{{ n.label }}
        </NuxtLink>
      </nav>
      <div class="mt-auto flex flex-col gap-3">
        <button type="button" class="flex min-h-11 items-center gap-2 px-2 font-extrabold underline" @click="signOut">
          <UIcon name="i-heroicons-arrow-right-start-on-rectangle" class="size-5" />Sign out
        </button>
      </div>
    </aside>
    <main class="mx-auto w-full max-w-[1200px] min-w-0 flex-1 p-4 md:p-8">
      <slot />
    </main>
  </div>
</template>
