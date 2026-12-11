# itabs 通用小组件扩展开发指南

本目录提供与桌面网格、拖拽排序、右键菜单、云端持久化（D1/JSON）及添加商店深度解耦的通用小组件引擎。任何开发者只需实现一个组件定义并调用 `registerWidget`，即可零侵入接入全套桌面能力。

## 核心架构

- `types.ts`：`WidgetDefinition<TConfig>` 协议定义与 `defineWidget` 类型辅助函数
- `registry.ts`：响应式组件注册中心（`registerWidget` / `registerWidgets` / `unregisterWidget` / `listWidgets`）
- `WidgetHost.vue`：桌面卡片宿主（统一处理 5 档网格尺寸、右键尺寸切换、跨组移动、编辑抖动、未知组件降级兜底）
- `WidgetModalHost.vue`：点击组件后弹出的详情/配置弹窗宿主
- `builtin/`：内置组件实现（`weather`、`calendar`、`countdown`、`clock`、`todo`、`notes`、`world-clock`、`holiday`、`eat`、`add-entry`）

## 快速扩展一个新组件

```ts
// src/widgets/custom/my-note/index.ts
import { defineWidget, registerWidget } from '@/widgets'
import MyNoteCard from './MyNoteCard.vue'
import MyNoteModal from './MyNoteModal.vue'

interface MyNoteConfig extends Record<string, unknown> {
  text: string
}

export const myNoteWidget = defineWidget<MyNoteConfig>({
  id: 'my-note',
  name: '便签',
  description: '轻量桌面备忘录',
  category: 'efficiency',
  kind: 'widget', // 若为纯点击动作入口可设为 'action' 并实现 onClick
  supportedSizes: ['1x1', '2x1', '2x2', '4x2'],
  defaultSize: '2x2',
  createDefaultConfig: () => ({ text: '写点什么...' }),
  normalizeConfig: (raw) => ({
    text: typeof raw.text === 'string' ? raw.text : '',
  }),
  cardComponent: MyNoteCard,
  modalComponent: MyNoteModal, // 可选
  modalSize: 'md',
})

// 注册后将自动出现在「添加图标 -> 小组件」商店并支持多尺寸预览与持久化同步
registerWidget(myNoteWidget)
```

## 卡片与弹窗 Props 契约

- **`cardComponent`**：接收 `item`、`size`、`config`、`canEdit`、`preview`（商店/拖拽预览态为 `true`）、`cardHeight`、`cardRadius`。
  - 可选注入三个「卡内直接操作」能力，均由 `WidgetHost` 提供，商店预览态下可能为空，**调用前需做可选判断**：
    - `updateConfig(patch)`：与右键菜单、弹窗共用同一条写回链路（如待办勾选、便签快速新建、换一个推荐）
    - `notify(text, type?, duration?)`：卡内轻提示
    - `openModal()`：卡内按钮直接打开详情弹窗
  - 卡内需要阻止「点击卡片打开弹窗」时，在交互元素上使用 `@click.stop`。
- **`modalComponent`**：接收 `groupId`、`item`、`config`、`canEdit`、`updateConfig`、`updateTitle`、`setSize`、`addWidgetToGroup`、`close`。
- **动作型组件（`kind: 'action'`）**：无需提供 `modalComponent`，只需实现 `cardComponent` 与 `onClick(ctx)`（返回 `true` 消费点击即可），示例见 `builtin/add-entry/index.ts`。

> 弹窗内的 `SelectMenu` 不要对 `config` 直接用 `v-model`（`config` 是 props），请使用 `:model-value` + `@update:modelValue="updateConfig({ ... })"`；
> 长文本自动保存（如备忘录）请本地防抖后再 `updateConfig`，避免每次按键都写 localStorage。
