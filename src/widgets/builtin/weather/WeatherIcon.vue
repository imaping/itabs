<script setup lang="ts">
import { computed } from 'vue'
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
} from 'lucide-vue-next'
import { describeWeatherCode } from './weatherStore'

const props = withDefaults(
  defineProps<{
    code: number
    isDay?: boolean
    sizeClass?: string
  }>(),
  {
    isDay: true,
    sizeClass: 'h-7 w-7',
  },
)

const info = computed(() => describeWeatherCode(props.code, props.isDay))
</script>

<template>
  <Sun
    v-if="info.icon === 'clear-day'"
    :class="[sizeClass, 'text-amber-300 drop-shadow-[0_2px_6px_rgba(251,191,36,0.45)]']"
  />
  <Moon
    v-else-if="info.icon === 'clear-night'"
    :class="[sizeClass, 'text-indigo-200 drop-shadow-[0_2px_6px_rgba(165,180,252,0.4)]']"
  />
  <CloudSun
    v-else-if="info.icon === 'partly-cloudy-day'"
    :class="[sizeClass, 'text-amber-200 drop-shadow-[0_2px_6px_rgba(251,191,36,0.35)]']"
  />
  <CloudMoon
    v-else-if="info.icon === 'partly-cloudy-night'"
    :class="[sizeClass, 'text-sky-200 drop-shadow-[0_2px_6px_rgba(125,211,252,0.35)]']"
  />
  <Cloud
    v-else-if="info.icon === 'cloudy'"
    :class="[sizeClass, 'text-slate-200']"
  />
  <CloudFog
    v-else-if="info.icon === 'fog'"
    :class="[sizeClass, 'text-slate-300']"
  />
  <CloudDrizzle
    v-else-if="info.icon === 'drizzle'"
    :class="[sizeClass, 'text-sky-300']"
  />
  <CloudRain
    v-else-if="info.icon === 'rain'"
    :class="[sizeClass, 'text-sky-300 drop-shadow-[0_2px_6px_rgba(56,189,248,0.4)]']"
  />
  <CloudSnow
    v-else-if="info.icon === 'snow'"
    :class="[sizeClass, 'text-cyan-100']"
  />
  <CloudLightning
    v-else
    :class="[sizeClass, 'text-amber-300 drop-shadow-[0_2px_6px_rgba(251,191,36,0.45)]']"
  />
</template>
