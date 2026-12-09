<script setup lang="ts">
import { computed } from 'vue'
import type { GridSize, WidgetItem } from '@shared/schema'
import { useAuthStore } from '@/stores/useAuthStore'
import { useUiStore } from '@/stores/useUiStore'
import { useWorkspaceStore } from '@/stores/useWorkspaceStore'
import { getWidget, resolveWidgetConfig } from './registry'

const auth = useAuthStore()
const ui = useUiStore()
const workspace = useWorkspaceStore()

const activeRef = computed(() => ui.activeWidgetModal)

const activeWidgetItem = computed<WidgetItem | null>(() => {
  const refObj = activeRef.value
  if (!refObj) return null
  const group = workspace.groups.find((g) => g.id === refObj.groupId)
  const found = group?.items.find((i): i is WidgetItem => i.id === refObj.itemId && i.type === 'widget')
  return found || null
})

const definition = computed(() => {
  if (!activeWidgetItem.value) return undefined
  return getWidget(activeWidgetItem.value.widgetId)
})

const resolvedConfig = computed<Record<string, unknown>>(() => {
  if (!activeWidgetItem.value || !definition.value) return {}
  return resolveWidgetConfig(definition.value, activeWidgetItem.value.config)
})

const modalWidthClass = computed(() => {
  const size = definition.value?.modalSize ?? 'lg'
  if (size === 'sm') return 'max-w-md'
  if (size === 'md') return 'max-w-2xl'
  if (size === 'xl') return 'max-w-5xl'
  return 'max-w-4xl'
})

function updateConfig(
  patch: Record<string, unknown> | ((prev: Record<string, unknown>) => Record<string, unknown>),
) {
  if (!activeRef.value || !activeWidgetItem.value) return
  const next = typeof patch === 'function' ? patch(resolvedConfig.value) : { ...resolvedConfig.value, ...patch }
  workspace.updateWidgetConfig(activeRef.value.groupId, activeWidgetItem.value.id, next)
}

function updateTitle(title: string) {
  if (!activeRef.value || !activeWidgetItem.value) return
  workspace.updateWidgetTitle(activeRef.value.groupId, activeWidgetItem.value.id, title)
}

function setSize(size: GridSize) {
  if (!activeRef.value || !activeWidgetItem.value) return
  workspace.setItemSize(activeRef.value.groupId, activeWidgetItem.value.id, size)
}

function addWidgetToGroup(
  widgetId: string,
  options?: { size?: GridSize; title?: string; config?: Record<string, unknown> },
) {
  if (!activeRef.value) return
  workspace.addWidget(activeRef.value.groupId, widgetId, options)
}

function close() {
  ui.closeWidgetModal()
}
</script>

<template>
  <Transition name="modal-fade">
    <div
      v-if="activeRef && activeWidgetItem && definition?.modalComponent"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-sm sm:p-6"
      @click.self="close"
    >
      <div
        class="relative flex max-h-[88vh] w-full flex-col overflow-hidden rounded-3xl shadow-2xl"
        :class="modalWidthClass"
      >
        <component
          :is="definition.modalComponent"
          :group-id="activeRef.groupId"
          :item="activeWidgetItem"
          :config="resolvedConfig"
          :can-edit="auth.canEdit"
          :update-config="updateConfig"
          :update-title="updateTitle"
          :set-size="setSize"
          :add-widget-to-group="addWidgetToGroup"
          :close="close"
        />
      </div>
    </div>
  </Transition>
</template>
