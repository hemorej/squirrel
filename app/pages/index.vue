<script setup lang="ts">
// Home is two views of the same entries. Which one shows is up to .home-phone and .home-overview in main.css,
// and they share one composer, so text, cards and Undo survive turning an iPad.
const c = useEntryComposer()
</script>

<template>
  <div>
    <div class="home-phone"><HomePhone :c="c" /></div>
    <div class="home-overview"><NuxtLayout name="desktop"><HomeOverview :c="c" /></NuxtLayout></div>
  </div>
</template>
