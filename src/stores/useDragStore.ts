import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { isAddIconItem } from '@shared/builtinLinks'
import type { FolderItem, GridItem, LinkItem, WidgetItem } from '@shared/schema'
import { useUiStore } from './useUiStore'
import { useWorkspaceStore } from './useWorkspaceStore'

export interface DragSession {
  source: 'desktop' | 'folder'
  groupId: string
  folderId?: string
  item: GridItem
  // 浮层显示坐标与尺寸
  ghostX: number
  ghostY: number
  offsetX: number
  offsetY: number
  width: number
  height: number
}

const DRAG_THRESHOLD_PX = 6
const REORDER_COOLDOWN_MS = 160
// 边缘/缝隙让位缓冲：鼠标仍在移动去目标中心时绝不提前挤跑邻居，仅停稳在边缘/缝隙后丝滑让位
const EDGE_REORDER_DELAY_MS = 160
const MERGE_HOVER_DELAY_MS = 120
const AUTO_OPEN_FOLDER_DELAY_MS = 900
const EXIT_FOLDER_DELAY_MS = 380

export const useDragStore = defineStore('drag', () => {
  const session = ref<DragSession | null>(null)
  const mergeTargetId = ref<string | null>(null)
  const mergeTargetType = ref<'link' | 'folder' | null>(null)
  const exitingFolder = ref(false)

  // 刚拖拽结束时短暂拦截 click，避免松手误触发打开网址
  let suppressClickUntil = 0
  let dirty = false
  let lastReorderAt = 0

  // 待激活态（按下但移动未满阈值）
  let pending: {
    pointerId: number
    startX: number
    startY: number
    offsetX: number
    offsetY: number
    width: number
    height: number
    source: 'desktop' | 'folder'
    groupId: string
    folderId?: string
    item: GridItem
  } | null = null

  let hoverCandidateId: string | null = null
  let pendingReorderTargetId: string | null = null
  let lastEdgeMoveX = 0
  let lastEdgeMoveY = 0
  let reorderTimer: number | null = null
  let mergeTimer: number | null = null
  let autoOpenTimer: number | null = null
  let exitFolderTimer: number | null = null

  const isDragging = computed(() => session.value !== null)
  const draggedItemId = computed(() => session.value?.item.id ?? null)

  function clearReorderTimer() {
    if (reorderTimer !== null) {
      window.clearTimeout(reorderTimer)
      reorderTimer = null
    }
    pendingReorderTargetId = null
  }

  function clearMergeTimers() {
    if (mergeTimer !== null) {
      window.clearTimeout(mergeTimer)
      mergeTimer = null
    }
    if (autoOpenTimer !== null) {
      window.clearTimeout(autoOpenTimer)
      autoOpenTimer = null
    }
    hoverCandidateId = null
    mergeTargetId.value = null
    mergeTargetType.value = null
  }

  function clearExitFolderTimer() {
    if (exitFolderTimer !== null) {
      window.clearTimeout(exitFolderTimer)
      exitFolderTimer = null
    }
    exitingFolder.value = false
  }

  function shouldSuppressClick(): boolean {
    return Date.now() < suppressClickUntil
  }

  function startPointerDown(
    e: PointerEvent,
    opts: {
      source: 'desktop' | 'folder'
      groupId: string
      folderId?: string
      item: GridItem
      anchorEl: HTMLElement
    },
  ) {
    if (e.button !== 0) return
    if (isAddIconItem(opts.item)) return

    const rect = opts.anchorEl.getBoundingClientRect()
    pending = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      source: opts.source,
      groupId: opts.groupId,
      folderId: opts.folderId,
      item: opts.item,
    }

    window.addEventListener('pointermove', onPointerMove, { passive: false })
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
  }

  function activateSession(e: PointerEvent) {
    if (!pending) return
    const ui = useUiStore()
    ui.closeContextMenu()

    session.value = {
      source: pending.source,
      groupId: pending.groupId,
      folderId: pending.folderId,
      item: pending.item,
      ghostX: e.clientX - pending.offsetX,
      ghostY: e.clientY - pending.offsetY,
      offsetX: pending.offsetX,
      offsetY: pending.offsetY,
      width: pending.width,
      height: pending.height,
    }
    dirty = false
    pending = null
    document.body.style.userSelect = 'none'
    document.body.style.cursor = 'grabbing'
  }

  function performDesktopReorder(targetId: string) {
    const active = session.value
    if (!active) return
    const now = Date.now()
    if (now - lastReorderAt < REORDER_COOLDOWN_MS) return
    const workspace = useWorkspaceStore()
    if (workspace.reorderItemsLive(active.groupId, active.item.id, targetId)) {
      lastReorderAt = now
      dirty = true
    }
  }

  /**
   * 当指针落在两个图标之间的缝隙（空白间隙）时，查找同排相邻目标直接做顺滑插入排序
   */
  function findGapReorderTarget(clientX: number, clientY: number, draggedId: string): string | null {
    const nodes = Array.from(
      document.querySelectorAll<HTMLElement>('[data-drag-scope="desktop"][data-drag-item-id]'),
    )
    let bestId: string | null = null
    let bestDist = 44 // 仅在间隙附近生效

    for (const el of nodes) {
      const id = el.getAttribute('data-drag-item-id')
      if (!id || id === draggedId || el.getAttribute('data-drag-locked') === 'true') continue
      const rect = el.getBoundingClientRect()
      if (clientY < rect.top - 10 || clientY > rect.bottom + 10) continue

      const distX =
        clientX < rect.left ? rect.left - clientX : clientX > rect.right ? clientX - rect.right : 0
      if (distX > 0 && distX < bestDist) {
        bestDist = distX
        bestId = id
      }
    }
    return bestId
  }

  function scheduleEdgeReorder(targetId: string, clientX: number, clientY: number) {
    const movedWhileInEdge = Math.hypot(clientX - lastEdgeMoveX, clientY - lastEdgeMoveY) > 4
    // 若更换了边缘目标，或鼠标仍在边缘/缝隙里明显滑行，重置防抖计时，避免路过时误挤跑目标
    if (pendingReorderTargetId !== targetId || movedWhileInEdge) {
      clearReorderTimer()
      pendingReorderTargetId = targetId
      lastEdgeMoveX = clientX
      lastEdgeMoveY = clientY
      reorderTimer = window.setTimeout(() => {
        performDesktopReorder(targetId)
        clearReorderTimer()
      }, EDGE_REORDER_DELAY_MS)
    }
  }

  function handleDesktopMove(clientX: number, clientY: number) {
    const active = session.value
    if (!active) return
    const workspace = useWorkspaceStore()
    const ui = useUiStore()

    const elements = document.elementsFromPoint(clientX, clientY)
    const targetEl = elements.find((el) => {
      const id = el.getAttribute('data-drag-item-id')
      const scope = el.getAttribute('data-drag-scope')
      return (
        scope === 'desktop' &&
        id &&
        id !== active.item.id &&
        el.getAttribute('data-drag-locked') !== 'true'
      )
    }) as HTMLElement | undefined

    // 落在图标之间的缝隙：停稳 160ms 触发顺滑排序让位，路过缝隙不误挤邻居
    if (!targetEl) {
      clearMergeTimers()
      const gapTarget = findGapReorderTarget(clientX, clientY, active.item.id)
      if (gapTarget) {
        scheduleEdgeReorder(gapTarget, clientX, clientY)
      } else {
        clearReorderTimer()
      }
      return
    }

    const targetId = targetEl.getAttribute('data-drag-item-id')!
    const targetType = targetEl.getAttribute('data-drag-item-type') as 'link' | 'folder' | 'widget' | null
    const rect = targetEl.getBoundingClientRect()
    const relX = (clientX - rect.left) / Math.max(1, rect.width)
    const relY = (clientY - rect.top) / Math.max(1, rect.height)

    // 拖动文件夹时不触发套娃合并，直接平滑让位
    if (active.item.type !== 'link') {
      clearMergeTimers()
      clearReorderTimer()
      performDesktopReorder(targetId)
      return
    }

    // 宽容的图标本体合并区（覆盖整个图标本体中心，避免真人拖动难对准）
    const inMergeZone =
      targetType === 'folder' ||
      (targetType === 'link' && relX >= 0.16 && relX <= 0.84 && relY >= 0.04 && relY <= 0.82)

    if (inMergeZone) {
      // 一旦滑入图标本体，立刻取消边缘让位计时，确保目标稳稳不动、绝不被挤跑！
      clearReorderTimer()

      if (hoverCandidateId !== targetId) {
        clearMergeTimers()
        hoverCandidateId = targetId

        // 第一段：悬停 120ms 后亮起高亮外框 + 「松手合并」提示
        mergeTimer = window.setTimeout(() => {
          mergeTargetId.value = targetId
          mergeTargetType.value = targetType === 'folder' ? 'folder' : 'link'

          // 第二段：若目标是已有文件夹且继续长停 900ms，自动弹开文件夹弹窗继续落位
          if (targetType === 'folder') {
            autoOpenTimer = window.setTimeout(() => {
              const cur = session.value
              if (!cur || cur.item.type !== 'link') return
              const mergedFolder = workspace.mergeIntoFolder(cur.groupId, cur.item.id, targetId, true)
              if (mergedFolder) {
                dirty = true
                ui.openFolder(cur.groupId, mergedFolder)
                cur.source = 'folder'
                cur.folderId = mergedFolder.id
                clearMergeTimers()
              }
            }, AUTO_OPEN_FOLDER_DELAY_MS)
          }
        }, MERGE_HOVER_DELAY_MS)
      }
      return
    }

    // 在最外侧薄边缘区：取消合并态，停稳 160ms 后丝滑让位
    clearMergeTimers()
    scheduleEdgeReorder(targetId, clientX, clientY)
  }

  function handleFolderMove(clientX: number, clientY: number) {
    const active = session.value
    if (!active || !active.folderId) return
    const workspace = useWorkspaceStore()
    const ui = useUiStore()

    const cardEl = document.querySelector('[data-folder-card="true"]') as HTMLElement | null
    if (cardEl) {
      const rect = cardEl.getBoundingClientRect()
      const outside =
        clientX < rect.left - 18 ||
        clientX > rect.right + 18 ||
        clientY < rect.top - 18 ||
        clientY > rect.bottom + 18

      if (outside) {
        if (exitFolderTimer === null) {
          exitingFolder.value = true
          exitFolderTimer = window.setTimeout(() => {
            const cur = session.value
            if (!cur || !cur.folderId) return
            const extracted = workspace.extractFromFolder(cur.groupId, cur.folderId, cur.item.id, true)
            if (extracted) {
              dirty = true
              cur.source = 'desktop'
              cur.folderId = undefined
              cur.item = extracted
              ui.closeFolder()
            }
            clearExitFolderTimer()
          }, EXIT_FOLDER_DELAY_MS)
        }
        return
      } else {
        clearExitFolderTimer()
      }
    }

    // 在文件夹内实时平滑重排
    const elements = document.elementsFromPoint(clientX, clientY)
    const targetEl = elements.find((el) => {
      const id = el.getAttribute('data-drag-item-id')
      const scope = el.getAttribute('data-drag-scope')
      return scope === 'folder' && id && id !== active.item.id
    }) as HTMLElement | undefined

    if (!targetEl) return
    const targetId = targetEl.getAttribute('data-drag-item-id')!
    const now = Date.now()
    if (now - lastReorderAt >= REORDER_COOLDOWN_MS) {
      if (workspace.reorderFolderChildrenLive(active.groupId, active.folderId, active.item.id, targetId)) {
        lastReorderAt = now
        dirty = true
      }
    }
  }

  function onPointerMove(e: PointerEvent) {
    if (pending) {
      const dist = Math.hypot(e.clientX - pending.startX, e.clientY - pending.startY)
      if (dist < DRAG_THRESHOLD_PX) return
      activateSession(e)
    }

    if (!session.value) return
    e.preventDefault()

    session.value.ghostX = e.clientX - session.value.offsetX
    session.value.ghostY = e.clientY - session.value.offsetY

    if (session.value.source === 'desktop') {
      handleDesktopMove(e.clientX, e.clientY)
    } else {
      handleFolderMove(e.clientX, e.clientY)
    }
  }

  function onPointerUp() {
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerUp)

    if (pending) {
      pending = null
      return
    }

    const active = session.value
    // 即使手速很快在 120ms 内停在合并区松手，如果已进入合并确认态即执行合并
    const targetToMerge = mergeTargetId.value
    clearReorderTimer()
    clearMergeTimers()
    clearExitFolderTimer()

    document.body.style.userSelect = ''
    document.body.style.cursor = ''

    if (active) {
      suppressClickUntil = Date.now() + 220
      const workspace = useWorkspaceStore()

      if (active.source === 'desktop' && targetToMerge && active.item.type === 'link') {
        workspace.mergeIntoFolder(active.groupId, active.item.id, targetToMerge)
      } else if (dirty) {
        workspace.commitDragSync()
      }
    }

    session.value = null
    dirty = false
  }

  const draggedLink = computed<LinkItem | null>(() =>
    session.value?.item.type === 'link' ? session.value.item : null,
  )
  const draggedFolder = computed<FolderItem | null>(() =>
    session.value?.item.type === 'folder' ? session.value.item : null,
  )
  const draggedWidget = computed<WidgetItem | null>(() =>
    session.value?.item.type === 'widget' ? session.value.item : null,
  )

  return {
    session,
    isDragging,
    draggedItemId,
    draggedLink,
    draggedFolder,
    draggedWidget,
    mergeTargetId,
    mergeTargetType,
    exitingFolder,
    shouldSuppressClick,
    startPointerDown,
  }
})
