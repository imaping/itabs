<script setup lang="ts">
import { computed } from 'vue'
import { describeWeatherScene } from './weatherStore'

/** mini = 1x1 图标位；card = 桌面卡片；modal = 展开弹窗（尺寸更大、层次更丰富） */
type SceneVariant = 'mini' | 'card' | 'modal'

const props = withDefaults(
  defineProps<{
    code: number
    isDay?: boolean
    variant?: SceneVariant
  }>(),
  {
    isDay: true,
    variant: 'card',
  },
)

const scene = computed(() => describeWeatherScene(props.code, props.isDay))

const COUNTS: Record<SceneVariant, { rain: number; snow: number; star: number }> = {
  mini: { rain: 5, snow: 4, star: 6 },
  card: { rain: 9, snow: 7, star: 10 },
  modal: { rain: 20, snow: 16, star: 22 },
}

const counts = computed(() => COUNTS[props.variant])

const rainOpacity = computed(() => [0, 0.45, 0.68, 0.86][scene.value.rain] ?? 0.68)
const snowOpacity = computed(() => (scene.value.snow >= 2 ? 1 : 0.82))

/** 稳定伪随机：避免重渲染时粒子位置跳动 */
function seeded(index: number, salt: number): number {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453
  return value - Math.floor(value)
}

const rainDrops = computed(() => {
  if (scene.value.rain === 0) return []
  return Array.from({ length: counts.value.rain }, (_, index) => ({
    id: index,
    style: {
      left: `${(seeded(index, 21) * 100).toFixed(2)}%`,
      opacity: (0.3 + seeded(index, 22) * 0.6).toFixed(2),
      animationDuration: `${(0.55 + seeded(index, 23) * 0.8).toFixed(2)}s`,
      animationDelay: `${(-seeded(index, 24) * 1.4).toFixed(2)}s`,
      '--drop-length': `${(9 + seeded(index, 25) * 11).toFixed(1)}%`,
    } as Record<string, string>,
  }))
})

const snowFlakes = computed(() => {
  if (scene.value.snow === 0) return []
  return Array.from({ length: counts.value.snow }, (_, index) => ({
    id: index,
    style: {
      left: `${(seeded(index, 31) * 100).toFixed(2)}%`,
      opacity: (0.42 + seeded(index, 32) * 0.58).toFixed(2),
      animationDuration: `${(6 + seeded(index, 33) * 5).toFixed(2)}s`,
      animationDelay: `${(-seeded(index, 34) * 9).toFixed(2)}s`,
      '--flake-size': `${(1.6 + seeded(index, 35) * 2.2).toFixed(1)}px`,
      '--flake-drift': `${(seeded(index, 36) * 16 - 8).toFixed(1)}%`,
      '--flake-sway': `${(2 + seeded(index, 37) * 4).toFixed(1)}px`,
    } as Record<string, string>,
  }))
})

const stars = computed(() => {
  return Array.from({ length: counts.value.star }, (_, index) => ({
    id: index,
    style: {
      left: `${(seeded(index, 7) * 96).toFixed(2)}%`,
      top: `${(seeded(index, 8) * 76).toFixed(2)}%`,
      width: `${(1 + seeded(index, 12) * 1.6).toFixed(1)}px`,
      height: `${(1 + seeded(index, 12) * 1.6).toFixed(1)}px`,
      opacity: (0.3 + seeded(index, 9) * 0.6).toFixed(2),
      animationDelay: `${(-seeded(index, 10) * 5).toFixed(2)}s`,
      animationDuration: `${(3.4 + seeded(index, 11) * 3.4).toFixed(2)}s`,
    } as Record<string, string>,
  }))
})
</script>

<template>
  <Transition name="ws-fade">
    <div
      :key="scene.key"
      class="weather-scene"
      :data-scene="scene.key"
      :data-kind="scene.kind"
      :data-variant="variant"
      :style="{
        backgroundImage: scene.gradient,
        '--cloud-strength': String(scene.cloud),
        '--fog-strength': String(scene.fog),
      }"
      aria-hidden="true"
    >
      <!-- 天体：白天日光 / 夜晚月光与星空 -->
      <div v-if="scene.isDay" class="scene-celestial scene-sun" />
      <template v-else>
        <div class="scene-celestial scene-moon" />
        <span v-for="star in stars" :key="`star-${star.id}`" class="scene-star" :style="star.style" />
      </template>

      <!-- 云层：晴天一层薄絮，阴雨雪雷层层堆叠 -->
      <div v-if="scene.cloud > 0" class="scene-clouds">
        <div class="scene-cloud scene-cloud--a" />
        <div class="scene-cloud scene-cloud--b" />
        <div class="scene-cloud scene-cloud--c" />
      </div>

      <!-- 雾 / 霾：横向雾带缓慢飘移 -->
      <div v-if="scene.fog > 0" class="scene-fog">
        <div class="scene-fog-band scene-fog-band--a" />
        <div class="scene-fog-band scene-fog-band--b" />
        <div class="scene-fog-band scene-fog-band--c" />
      </div>

      <!-- 降雨：雨丝按雨量分档加密 -->
      <div
        v-if="scene.rain > 0"
        class="scene-precip scene-precip--rain"
        :style="{ opacity: rainOpacity }"
      >
        <span v-for="drop in rainDrops" :key="`drop-${drop.id}`" class="scene-drop" :style="drop.style" />
      </div>

      <!-- 降雪：雪花缓慢飘落并轻微横摆 -->
      <div
        v-if="scene.snow > 0"
        class="scene-precip scene-precip--snow"
        :style="{ opacity: snowOpacity }"
      >
        <span v-for="flake in snowFlakes" :key="`flake-${flake.id}`" class="scene-flake" :style="flake.style" />
      </div>

      <!-- 雷暴：周期性天光闪烁 -->
      <div v-if="scene.flash" class="scene-flash" />

      <!-- 光与暗角：提升文字可读性 -->
      <div class="scene-light" />
    </div>
  </Transition>
</template>

<style scoped>
.weather-scene {
  --scene-blur: 4px;
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  isolation: isolate;
  background-color: #0b1a2b;
  background-position: center;
  background-size: cover;
  background-repeat: no-repeat;
}

.weather-scene[data-variant='mini'] {
  --scene-blur: 3px;
}

.weather-scene[data-variant='modal'] {
  --scene-blur: 12px;
}

/* ---------- 天体 ---------- */
.scene-celestial {
  position: absolute;
  aspect-ratio: 1;
  border-radius: 50%;
  filter: blur(2px);
  animation: ws-breathe 12s ease-in-out infinite;
}

.scene-sun {
  top: -26%;
  right: -18%;
  width: 66%;
  background: radial-gradient(
    circle,
    #fffef4 0%,
    #ffeda6 14%,
    rgba(255, 224, 140, 0.55) 30%,
    rgba(255, 210, 110, 0.18) 48%,
    rgba(255, 200, 90, 0) 68%
  );
}

.scene-moon {
  top: -24%;
  right: -16%;
  width: 56%;
  background: radial-gradient(
    circle,
    rgba(255, 255, 255, 0.95) 0%,
    rgba(226, 233, 255, 0.6) 12%,
    rgba(186, 203, 255, 0.22) 32%,
    rgba(160, 180, 255, 0) 62%
  );
  animation-duration: 16s;
}

.scene-star {
  position: absolute;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 0 5px rgba(255, 255, 255, 0.85);
  animation: ws-twinkle 4.5s ease-in-out infinite;
}

/* ---------- 云层 ---------- */
.scene-clouds {
  position: absolute;
  inset: 0;
  opacity: var(--cloud-strength, 0.5);
}

.scene-cloud {
  position: absolute;
  border-radius: 50%;
  background:
    radial-gradient(closest-side at 26% 72%, rgba(255, 255, 255, 0.95), rgba(255, 255, 255, 0) 76%),
    radial-gradient(closest-side at 50% 42%, #ffffff, rgba(255, 255, 255, 0) 78%),
    radial-gradient(closest-side at 76% 70%, rgba(255, 255, 255, 0.9), rgba(255, 255, 255, 0) 76%);
  filter: blur(var(--scene-blur));
  will-change: transform;
}

.scene-cloud--a {
  top: -14%;
  left: -8%;
  width: 62%;
  height: 44%;
  animation: ws-cloud-a 58s ease-in-out infinite alternate;
}

.scene-cloud--b {
  top: 2%;
  right: -12%;
  width: 78%;
  height: 50%;
  opacity: 0.72;
  animation: ws-cloud-b 74s ease-in-out infinite alternate;
}

.scene-cloud--c {
  bottom: -20%;
  left: 8%;
  width: 86%;
  height: 46%;
  opacity: 0.5;
  animation: ws-cloud-a 92s ease-in-out infinite alternate-reverse;
}

/* ---------- 雾 / 霾 ---------- */
.scene-fog {
  position: absolute;
  inset: 0;
}

.scene-fog-band {
  position: absolute;
  left: -20%;
  width: 140%;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgba(255, 255, 255, 0.55), rgba(255, 255, 255, 0) 72%);
  filter: blur(calc(var(--scene-blur) * 1.6));
  opacity: calc(0.55 * var(--fog-strength, 0.6));
  will-change: transform;
}

.scene-fog-band--a {
  top: 4%;
  height: 34%;
  animation: ws-fog-a 34s ease-in-out infinite alternate;
}

.scene-fog-band--b {
  top: 36%;
  height: 42%;
  opacity: calc(0.42 * var(--fog-strength, 0.6));
  animation: ws-fog-b 48s ease-in-out infinite alternate-reverse;
}

.scene-fog-band--c {
  bottom: -8%;
  height: 38%;
  opacity: calc(0.3 * var(--fog-strength, 0.6));
  animation: ws-fog-a 62s ease-in-out infinite alternate;
}

/* ---------- 降水 ---------- */
.scene-precip {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

.scene-drop {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  animation-name: ws-drop-fall;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
  will-change: transform;
}

.scene-drop::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 1px;
  height: var(--drop-length, 14%);
  border-radius: 9999px;
  rotate: 6deg;
  transform-origin: top center;
  background: linear-gradient(to bottom, rgba(214, 236, 255, 0), rgba(226, 242, 255, 0.95));
}

.scene-flake {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  animation-name: ws-flake-fall;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
  will-change: transform;
}

.scene-flake::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: var(--flake-size, 3px);
  height: var(--flake-size, 3px);
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 0 6px rgba(255, 255, 255, 0.85);
  animation: ws-flake-sway 4.2s ease-in-out infinite alternate;
}

/* ---------- 雷电 ---------- */
.scene-flash {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(60% 46% at 74% 8%, rgba(233, 242, 255, 0.85), rgba(180, 205, 255, 0.15) 45%, transparent 70%),
    linear-gradient(180deg, rgba(226, 236, 255, 0.35), transparent 62%);
  opacity: 0;
  animation: ws-flash 8.6s steps(1, end) infinite;
}

/* ---------- 光与暗角 ---------- */
.scene-light {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(130% 90% at 82% -22%, rgba(255, 255, 255, 0.16), transparent 60%),
    linear-gradient(to top, rgba(3, 10, 25, 0.36) 0%, rgba(3, 10, 25, 0.12) 26%, transparent 54%);
}

.weather-scene[data-variant='modal'] .scene-light {
  background:
    radial-gradient(130% 90% at 82% -26%, rgba(255, 255, 255, 0.12), transparent 58%),
    linear-gradient(to bottom, rgba(3, 10, 25, 0.14), transparent 22%, transparent 70%, rgba(3, 10, 25, 0.26));
}

.weather-scene[data-variant='mini'] .scene-light {
  background: linear-gradient(to top, rgba(3, 10, 25, 0.3), transparent 52%);
}

/* 晴 / 霾 / 雪 / 雾的白天底色偏亮，追加压暗层保证白字与图标可读 */
.weather-scene[data-scene='sunny_d'] .scene-light,
.weather-scene[data-scene='haze_d'] .scene-light,
.weather-scene[data-scene='snow_d'] .scene-light,
.weather-scene[data-scene='foggy_d'] .scene-light {
  background:
    radial-gradient(120% 85% at 88% -8%, rgba(3, 10, 25, 0.28), transparent 62%),
    linear-gradient(
      to top,
      rgba(3, 10, 25, 0.46) 0%,
      rgba(3, 10, 25, 0.22) 30%,
      rgba(3, 10, 25, 0.04) 62%,
      transparent 80%
    );
}

/* ---------- 小尺寸裁剪 ---------- */
.weather-scene[data-variant='mini'] .scene-cloud--b,
.weather-scene[data-variant='mini'] .scene-cloud--c {
  display: none;
}

.weather-scene[data-variant='card'] .scene-cloud--c {
  display: none;
}

/* ---------- 动效 ---------- */
@keyframes ws-breathe {
  0%,
  100% {
    opacity: 0.9;
    transform: scale(1);
  }
  50% {
    opacity: 1;
    transform: scale(1.05);
  }
}

@keyframes ws-twinkle {
  0%,
  100% {
    opacity: 0.25;
  }
  50% {
    opacity: 0.95;
  }
}

@keyframes ws-cloud-a {
  from {
    transform: translate3d(-5%, 0, 0);
  }
  to {
    transform: translate3d(6%, 3%, 0);
  }
}

@keyframes ws-cloud-b {
  from {
    transform: translate3d(4%, 2%, 0);
  }
  to {
    transform: translate3d(-6%, -2%, 0);
  }
}

@keyframes ws-fog-a {
  from {
    transform: translate3d(-6%, 0, 0);
  }
  to {
    transform: translate3d(7%, 0, 0);
  }
}

@keyframes ws-fog-b {
  from {
    transform: translate3d(5%, 0, 0);
  }
  to {
    transform: translate3d(-7%, 0, 0);
  }
}

@keyframes ws-drop-fall {
  from {
    transform: translate3d(0, -30%, 0);
  }
  to {
    transform: translate3d(0, 100%, 0);
  }
}

@keyframes ws-flake-fall {
  from {
    transform: translate3d(0, -14%, 0);
  }
  to {
    transform: translate3d(var(--flake-drift, 4%), 100%, 0);
  }
}

@keyframes ws-flake-sway {
  from {
    transform: translateX(calc(var(--flake-sway, 3px) * -1));
  }
  to {
    transform: translateX(var(--flake-sway, 3px));
  }
}

@keyframes ws-flash {
  0%,
  88%,
  100% {
    opacity: 0;
  }
  88.6% {
    opacity: 0.55;
  }
  89.6% {
    opacity: 0.08;
  }
  90.8% {
    opacity: 0.42;
  }
  92% {
    opacity: 0;
  }
}

/* ---------- 场景切换过渡 ---------- */
.ws-fade-enter-active,
.ws-fade-leave-active {
  transition: opacity 620ms ease;
}

.ws-fade-enter-from,
.ws-fade-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .weather-scene *,
  .weather-scene *::before {
    animation: none !important;
  }
}
</style>
