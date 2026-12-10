# 字体资源

## harmonyos-sans-digits.woff

- **文件**：`harmonyos-sans-digits.woff`（2684 B，WOFF1）
- **来源**：取自 https://go.itab.link/webfont/HarmonyOS_Sans.woff
- **校验值**：`4f80d0985e16f9fea99dc59aeb84555e19db8d2c62fb62445a1a74c3d71fa18b`（SHA-256，与线上文件一致）
- **版权**：Copyright 2021 Huawei Device Co., Ltd. All Rights Reserved.；name 表标注设计方为 Hanyi Fonts
- **字体族**：HarmonyOS Sans（Subfamily: Regular，`usWeightClass = 400`）
- **子集范围**：仅 `U+0030–U+0039`（0-9）与 `U+003A`（冒号），共 11 个码位
- **用途**：时钟数字字体，经 `src/styles/main.css` 的 `@font-face` 声明为
  `"HarmonyOS Sans Digits"`，由 `CLOCK_FONTS` 中 id 为 `harmony` 的项引用

## 许可提示

HarmonyOS Sans 由华为发布，使用与再分发需遵守其字体许可（版权归 Huawei Device Co., Ltd.
与 Hanyi Fonts）。本文件仅记录来源与字节校验值，不代表已获得额外授权；如需对外分发
构建产物，请自行确认许可条款，或在无法满足时移除该文件并调整 `shared/presets.ts`
中 `CLOCK_FONTS` 的引用（回退字体栈已包含系统字体）。
