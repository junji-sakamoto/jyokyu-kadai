<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router'
</script>

<template>
  <header class="app-header">
    <RouterLink to="/" class="app-title">読書記録 SNS</RouterLink>
  </header>
  <main class="app-main">
    <RouterView />
  </main>
</template>

<style scoped>
.app-header {
  border-bottom: 1px solid var(--color-border);
  padding: 12px 16px;
}

.app-title {
  color: var(--color-text);
  font-size: 1.25rem;
  font-weight: bold;
  text-decoration: none;
}

.app-main {
  margin: 0 auto;
  max-width: 640px;
  padding: 16px;
}
</style>
