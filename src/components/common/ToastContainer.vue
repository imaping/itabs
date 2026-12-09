<script setup lang="ts">
import { AlertCircle, CheckCircle2, Info } from 'lucide-vue-next'
import { useUiStore } from '@/stores/useUiStore'

const ui = useUiStore()
</script>

<template>
  <Teleport to="body">
    <div class="pointer-events-none fixed top-5 left-1/2 z-[120] flex -translate-x-1/2 flex-col items-center gap-2">
      <div
        v-for="toast in ui.toasts"
        :key="toast.id"
        class="glass-panel flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium shadow-xl"
      >
        <CheckCircle2 v-if="toast.type === 'success'" class="h-4 w-4 text-emerald-500 dark:text-emerald-400" />
        <AlertCircle v-else-if="toast.type === 'error'" class="h-4 w-4 text-rose-500 dark:text-rose-400" />
        <Info v-else class="h-4 w-4" style="color: var(--accent-color)" />
        <span>{{ toast.text }}</span>
      </div>
    </div>
  </Teleport>
</template>
