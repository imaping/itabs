import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { isAddIconItem } from '@shared/builtinLinks'
import { buildOccupancy, computeGridPlacements, getItemSpan } from '@shared/grid'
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
// 悬停侧边栏分组标签的驻留时间：停稳即切换到该分组，松手直接落入该分组（仿 go.itab.link）
const GROUP_SWITCH_DELAY_MS = 140

export const useDragStore = defineStore('drag', () => {
  const session = ref<DragSession | null>(null)
  const mergeTargetId = ref<string | null>(null)
  const mergeTargetType = ref<'link' | 'folder' | null>(null)
  const exitingFolder = ref(false)
  // 侧边栏分组投放候选（拖拽悬停中的分组标签）
  const dropGroupId = ref<string | null>(null)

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
  let groupSwitchTimer: number | null = null
  // 本次拖拽是否已跨分组迁移（松手时统一落盘并提示）
  let movedAcrossGroup = false
  // 拖拽开始时的原分组，用于判断最终是否真的换了分组
  let originGroupId = ''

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

  function clearGroupDrop() {
    if (groupSwitchTimer !== null) {
      window.clearTimeout(groupSwitchTimer)
      groupSwitchTimer = null
    }
    dropGroupId.value = null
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
    movedAcrossGroup = false
    originGroupId = pending.groupId
    pending = null
    document.body.style.userSelect = 'none'
    document.body.style.cursor = 'grabbing'
    gridPaddingCache = new WeakMap()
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

  // 网格容器的内边距缓存（拖动期间只读一次 computedStyle，避免高频重排）
  let gridPaddingCache = new WeakMap<
    HTMLElement,
    { left: number; right: number; top: number }
  >()

  function getGridPadding(gridEl: HTMLElement) {
    const cached = gridPaddingCache.get(gridEl)
    if (cached) return cached
    const style = window.getComputedStyle(gridEl)
    const padding = {
      left: Number.parseFloat(style.paddingLeft) || 0,
      right: Number.parseFloat(style.paddingRight) || 0,
      top: Number.parseFloat(style.paddingTop) || 0,
    }
    gridPaddingCache.set(gridEl, padding)
    return padding
  }

  /**
   * 自由布局（sparse）：按拖拽残影左上角命中的网格轨道写入坐标
   * - 占位格与鼠标下方残影重合，不受抓取偏移影响
   * - 只允许落在空闲格（含自身原占位），目标被占用时保持原位置
   * - 与 go.itab.link 一致：图标贴合格线并可留出空格，不做自动让位
   */
  function applyFreePlacement() {
    const active = session.value
    if (!active) return
    const gridEl = document.querySelector<HTMLElement>(
      `[data-drag-grid="true"][data-drag-grid-group="${active.groupId}"]`,
    )
    if (!gridEl || gridEl.dataset.gridMode !== 'sparse') return

    const cellW = Number(gridEl.dataset.gridCellW || 0)
    const cellH = Number(gridEl.dataset.gridCellH || 0)
    const gapX = Number(gridEl.dataset.gridGapX || 0)
    const gapY = Number(gridEl.dataset.gridGapY || 0)
    const columns = Number(gridEl.dataset.gridColumns || 0)
    if (!cellW || !cellH || !columns) return

    const workspace = useWorkspaceStore()
    const group = workspace.groups.find((g) => g.id === active.groupId)
    if (!group) return

    const rect = gridEl.getBoundingClientRect()
    const padding = getGridPadding(gridEl)
    const strideX = cellW + gapX
    const strideY = cellH + gapY
    // 网格轨道实际起点：内容盒左边界 + justify-content: center 的居中偏移
    const innerWidth = Math.max(0, gridEl.clientWidth - padding.left - padding.right)
    const trackWidth = columns * cellW + Math.max(0, columns - 1) * gapX
    const contentLeft = rect.left + padding.left + Math.max(0, (innerWidth - trackWidth) / 2)
    const contentTop = rect.top + padding.top
    const span = getItemSpan(active.item.size)

    // 以拖拽残影左上角所在轨道为落点：占位格与残影重合，不受抓取偏移影响（跨格图标同理）
    const rawCol = Math.floor((active.ghostX - contentLeft) / strideX)
    const rawRow = Math.floor((active.ghostY - contentTop) / strideY)
    const col = Math.max(0, Math.min(rawCol, Math.max(0, columns - span.cols)))
    const row = Math.max(0, rawRow)

    const others = group.items.filter((item) => item.id !== active.item.id)
    const placements = computeGridPlacements(others, columns, 'sparse')
    const occupancy = buildOccupancy(others, placements, columns)
    if (!occupancy.isFree(col, row, span.cols, span.rows)) return

    if (workspace.setItemPosLive(active.groupId, active.item.id, col, row)) {
      dirty = true
    }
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
    // 自由布局下不做顺序让位，仅按指针所在网格轨道定位
    const freeLayout = workspace.gridLayoutMode === 'sparse'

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
      if (freeLayout) {
        clearReorderTimer()
        applyFreePlacement()
        return
      }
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

    // 拖动文件夹 / 小组件时不触发套娃合并，直接平滑让位（自由布局下直接自由落位）
    if (active.item.type !== 'link') {
      clearMergeTimers()
      clearReorderTimer()
      if (freeLayout) {
        applyFreePlacement()
      } else {
        performDesktopReorder(targetId)
      }
      return
    }

    // 宽容的图标本体合并区（网格轨道与图标等大，取居中合并区）
    const inMergeZone =
      targetType === 'folder' ||
      (targetType === 'link' && relX >= 0.16 && relX <= 0.84 && relY >= 0.14 && relY <= 0.86)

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

    // 自由布局：不合并则按空白格自由摆放，保持原坐标不变
    if (freeLayout) {
      clearMergeTimers()
      clearReorderTimer()
      applyFreePlacement()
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

    // 侧边栏分组优先：悬停停稳即切换分组，松手直接落入该分组
    if (handleSidebarHover(e.clientX, e.clientY)) return

    if (session.value.source === 'desktop') {
      handleDesktopMove(e.clientX, e.clientY)
    } else {
      handleFolderMove(e.clientX, e.clientY)
    }
  }

  /** 命中侧边栏分组标签（拖拽到其它分组的投放区） */
  function findSidebarGroupAt(clientX: number, clientY: number): string | null {
    const nodes = document.elementsFromPoint(clientX, clientY)
    for (const node of nodes) {
      if (!node.hasAttribute('data-group-drop-id')) continue
      const id = node.getAttribute('data-group-drop-id')
      if (id) return id
    }
    return null
  }

  /**
   * 仿 go.itab.link：将当前拖拽项静默迁移到目标分组，并同步切换活动分组，
   * 让指针下方的网格直接变成目标分组（松手即落位，落位后可继续在组内排序 / 合并文件夹）。
   */
  function performGroupSwitch(targetGroupId: string): boolean {
    const active = session.value
    if (!active) return false
    const workspace = useWorkspaceStore()
    const ui = useUiStore()

    // 从文件夹内直接拖到分组标签：先静默还原到桌面，再随分组一起迁移
    if (active.source === 'folder' && active.folderId) {
      const extracted = workspace.extractFromFolder(active.groupId, active.folderId, active.item.id, true)
      if (!extracted) return false
      active.source = 'desktop'
      active.folderId = undefined
      active.item = extracted
      ui.closeFolder()
    }

    const fromGroupId = active.groupId
    if (!workspace.moveItemToGroupLive(fromGroupId, active.item.id, targetGroupId)) return false

    dirty = true
    movedAcrossGroup = true
    // 重置让位节流，确保落组后第一帧即可在目标分组内平滑排序
    lastReorderAt = 0
    clearReorderTimer()
    clearMergeTimers()
    clearExitFolderTimer()
    clearGroupDrop()

    const fromIdx = workspace.groups.findIndex((g) => g.id === fromGroupId)
    const toIdx = workspace.groups.findIndex((g) => g.id === targetGroupId)
    active.groupId = targetGroupId
    ui.setActiveGroup(targetGroupId, toIdx >= fromIdx ? 'down' : 'up')
    return true
  }

  /** 拖拽悬停在侧边栏分组上：命中非当前分组时高亮并驻留切换，返回 true 表示本次移动已由侧边栏接管 */
  function handleSidebarHover(clientX: number, clientY: number): boolean {
    const active = session.value
    if (!active) return false

    const groupId = findSidebarGroupAt(clientX, clientY)
    if (!groupId) {
      clearGroupDrop()
      return false
    }

    // 指针已在侧边栏上：撤销网格内的合并 / 让位候选，避免松手时误合并到之前的图标
    clearMergeTimers()
    clearReorderTimer()

    if (groupId === active.groupId) {
      clearGroupDrop()
      // 当前分组标签：桌面拖拽时交给侧边栏吞掉，避免在网格边缘误触发让位排序；
      // 文件夹内拖拽则继续走「拖出弹窗即放回桌面」的既有逻辑
      return active.source === 'desktop'
    }

    if (dropGroupId.value !== groupId) {
      clearGroupDrop()
      dropGroupId.value = groupId
      groupSwitchTimer = window.setTimeout(() => {
        groupSwitchTimer = null
        performGroupSwitch(groupId)
      }, GROUP_SWITCH_DELAY_MS)
    }
    return true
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
    // 手速过快在驻留切换动画完成前就松手：直接落入该分组
    const pendingGroupId = dropGroupId.value
    clearReorderTimer()
    clearMergeTimers()
    clearExitFolderTimer()
    clearGroupDrop()

    document.body.style.userSelect = ''
    document.body.style.cursor = ''

    if (active) {
      suppressClickUntil = Date.now() + 220
      const workspace = useWorkspaceStore()

      if (pendingGroupId && pendingGroupId !== active.groupId) {
        performGroupSwitch(pendingGroupId)
      }

      let merged = false
      if (active.source === 'desktop' && targetToMerge && active.item.type === 'link') {
        merged = Boolean(workspace.mergeIntoFolder(active.groupId, active.item.id, targetToMerge))
      }

      if (!merged && (movedAcrossGroup || dirty)) {
        workspace.commitDragSync()
      }
      if (movedAcrossGroup && active.groupId !== originGroupId) {
        const groupName = workspace.groups.find((g) => g.id === active.groupId)?.name
        useUiStore().notify(groupName ? `已移动到「${groupName}」` : '已移动到其它分组', 'success', 1400)
      }
    }

    movedAcrossGroup = false
    originGroupId = ''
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
    dropGroupId,
    shouldSuppressClick,
    startPointerDown,
  }
})
