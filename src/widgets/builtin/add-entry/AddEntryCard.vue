<script setup lang="ts">
import { Plus } from 'lucide-vue-next'
import type { GridSize } from '@shared/schema'

defineProps<{
  size?: GridSize
  variant?: 'tail' | 'widget'
}>()
</script>

<template>
  <div
    class="flex h-full w-full items-center justify-center transition duration-200"
    :class="
      variant === 'tail'
        ? 'border border-dashed border-white/35 bg-white/12 text-white/85 backdrop-blur-md group-hover:border-white/65 group-hover:bg-white/22 group-hover:text-white'
        : 'bg-gradient-to-br from-white/95 to-slate-100/95 text-indigo-600 shadow-inner'
    "
  >
    <div
      class="flex items-center justify-center rounded-full transition-transform duration-200 group-hover:scale-110"
      :class="
        variant === 'tail'
          ? 'h-9 w-9 bg-white/10'
          : 'h-9 w-9 bg-indigo-500 text-white shadow-[0_4px_14px_rgba(99,102,241,0.4)]'
      "
    >
      <Plus class="h-5 w-5 stroke-[2.5]" />
    </div>
  </div>
</template>
