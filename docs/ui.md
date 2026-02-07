# CCuriage UI 设计规范

> 本文档总结了 CCuriage 项目的 UI 设计系统和最佳实践，基于视频详情页面（ResultPage）的重构经验而来。

## 设计原则

### 1. 紧凑精致（Compact & Refined）
- **核心思想**：减少不必要的空白，提升空间利用率，同时保持视觉层次
- **实践**：每次重构时问自己——"这个间距/内边距能否更小？"
- **目标**：在一屏内展示更多内容，减少滚动

### 2. 层次分明（Clear Hierarchy）
- **视觉层级**：使用大小、颜色、阴影来区分主次内容
- **信息密度**：重要信息使用较大字号，次要信息使用较小字号
- **空间分组**：相关内容用卡片包裹，不相关内容用间距分离

### 3. 质感优先（Texture First）
- **卡片效果**：渐变背景 + 边框 + 阴影 + 毛玻璃效果
- **交互反馈**：悬停状态必须有视觉变化（阴影/边框/背景）
- **细节打磨**：圆角、透明度、过渡动画缺一不可

---

## 布局系统

### 间距规范（Spacing Scale）

```typescript
// 推荐使用 Tailwind CSS 间距单位
const spacing = {
  // 页面级别间距
  pageX: 'p-4 md:p-5',           // 页面水平内边距
  pageY: 'pt-4 pb-4',            // 页面垂直内边距
  
  // 模块间间距
  sectionGap: 'gap-5',           // 主要模块之间（如顶栏、视频、元数据）
  cardGap: 'gap-3',              // 卡片之间（如右侧面板的标题、文案、标签卡片）
  
  // 卡片内部间距
  cardPadding: {
    large: 'p-4',                // 大卡片（顶栏）
    medium: 'p-3',               // 中等卡片（视频容器、元数据）
    small: 'p-2.5',              // 小卡片内部元素
  },
  
  // 元素间间距
  elementGap: {
    large: 'gap-4',              // 元数据项之间
    medium: 'gap-3',             // 卡片内部区块
    small: 'gap-1.5',            // 图标与文字、标签之间
  }
}
```

### 圆角规范（Border Radius）

```typescript
const borderRadius = {
  card: 'rounded-xl',            // 主要卡片（12px）
  video: 'rounded-2xl',          // 视频容器（16px）
  element: 'rounded-lg',         // 按钮、标题按钮（8px）
  badge: 'rounded-full',         // 徽章、标签（完全圆角）
  icon: 'rounded-lg',            // 图标容器（8px）
}
```

### 阴影规范（Shadow Scale）

```typescript
const shadows = {
  // 基础阴影
  sm: 'shadow-sm',               // 元数据卡片、小元素
  md: 'shadow-md',               // 普通卡片、内容卡片
  lg: 'shadow-lg',               // 顶栏、重要卡片
  xl: 'shadow-xl',               // 视频容器
  
  // 悬停阴影（必须配合 transition）
  hoverMd: 'hover:shadow-lg transition-shadow',
  hoverLg: 'hover:shadow-xl transition-shadow',
  
  // 特殊效果
  glow: 'shadow-glow-primary',   // 主要操作按钮（下载）
}
```

---

## 卡片设计

### 标准卡片结构

```tsx
<div className="
  rounded-xl                              // 圆角
  border border-border/30                 // 边框（30% 透明度）
  bg-gradient-to-br from-card/60 to-card/40  // 渐变背景
  backdrop-blur-md                        // 毛玻璃效果
  shadow-md hover:shadow-lg               // 阴影 + 悬停效果
  transition-shadow                       // 平滑过渡
  p-3                                     // 内边距
">
  {/* 卡片内容 */}
</div>
```

### 卡片类型与样式

#### 1. 顶栏卡片（Header Card）
```tsx
className="
  rounded-xl 
  border border-border/40 
  bg-gradient-to-r from-card/80 via-card/60 to-card/80 
  backdrop-blur-md 
  shadow-lg hover:shadow-xl 
  transition-shadow 
  p-3 md:p-4
"
```

#### 2. 视频容器卡片（Video Container）
```tsx
className="
  rounded-2xl 
  bg-gradient-to-br from-card/40 via-card/30 to-card/40 
  border border-border/30 
  shadow-lg hover:shadow-xl hover:border-border/50 
  transition-all
"
```

#### 3. 元数据卡片（Metadata Card）
```tsx
className="
  rounded-xl 
  bg-gradient-to-r from-card/60 via-card/50 to-card/60 
  backdrop-blur-md 
  border border-border/30 
  shadow-md hover:shadow-lg 
  transition-shadow 
  p-3
"
```

#### 4. 内容卡片（Content Card - 右侧面板）
```tsx
className="
  rounded-xl 
  border border-border/30 
  bg-gradient-to-br from-card/60 to-card/40 
  backdrop-blur-md 
  shadow-md hover:shadow-lg 
  transition-shadow 
  p-3
"
```

#### 5. 面板头部卡片（Panel Header）
```tsx
className="
  rounded-xl 
  border border-border/40 
  bg-gradient-to-r from-primary/8 via-primary/5 to-accent/8 
  backdrop-blur-md 
  shadow-md hover:shadow-lg 
  transition-shadow 
  p-3
"
```

---

## 交互元素

### 按钮规范

#### 1. 主要操作按钮（Primary Action）
```tsx
<Button 
  size="sm" 
  className="
    gap-1.5 h-8 px-3 
    gradient-brand           // 渐变背景
    shadow-glow-primary      // 发光效果
  "
>
  <Download className="w-3.5 h-3.5" />
  下载
</Button>
```

#### 2. 次要操作按钮（Secondary Action）
```tsx
<Button 
  variant="outline" 
  size="sm" 
  className="
    gap-1.5 h-8 px-3 
    border-border/50 
    hover:border-primary/50
  "
>
  <RotateCcw className="w-3.5 h-3.5" />
  新建
</Button>
```

#### 3. 幽灵按钮（Ghost Button）
```tsx
<Button 
  variant="ghost" 
  size="sm" 
  className="
    gap-1.5 h-8 px-3 
    hover:bg-primary/10
  "
>
  <FileText className="w-3.5 h-3.5" />
  脚本
</Button>
```

### 可点击卡片（Clickable Card）

```tsx
<button
  className="
    w-full text-left 
    p-2.5 
    rounded-lg 
    bg-gradient-to-r from-muted/50 to-muted/30 
    hover:from-primary/15 hover:to-accent/10 
    border border-border/30 
    hover:border-primary/50 
    hover:shadow-md 
    transition-all 
    text-xs text-foreground
  "
  type="button"
>
  {/* 内容 */}
</button>
```

### 徽章规范（Badge）

#### 1. 标签徽章（Tag Badge）
```tsx
<Badge
  variant="secondary"
  className="
    cursor-pointer 
    hover:bg-primary 
    hover:text-primary-foreground 
    hover:shadow-md 
    transition-all 
    text-xs px-2 py-0.5
  "
  onClick={handleCopy}
>
  #标签
</Badge>
```

#### 2. 状态徽章（Status Badge）
```tsx
<Badge 
  variant="outline" 
  className="
    text-xs gap-1 
    cursor-pointer 
    hover:bg-primary/10 
    transition-colors
  "
>
  <Shield className="w-3 h-3" />
  内容合规已审核
</Badge>
```

---

## 图标系统

### 图标尺寸规范

```typescript
const iconSizes = {
  xxs: 'w-3 h-3',        // 12px - 徽章内图标
  xs: 'w-3.5 h-3.5',     // 14px - 按钮图标、小元素图标
  sm: 'w-4 h-4',         // 16px - 标题图标、元数据图标
  md: 'w-5 h-5',         // 20px - 顶栏大图标
  lg: 'w-6 h-6',         // 24px - 状态图标
}
```

### 图标容器

```tsx
// 小图标容器（右侧面板头部）
<div className="
  w-8 h-8 
  rounded-lg 
  bg-gradient-to-br from-primary to-accent 
  flex items-center justify-center
">
  <Sparkles className="w-4 h-4 text-white" />
</div>

// 大图标容器（顶栏）
<div className="
  w-9 h-9 
  rounded-lg 
  bg-gradient-to-br from-primary to-accent 
  flex items-center justify-center 
  shadow-sm
">
  <Check className="w-5 h-5 text-white" />
</div>
```

---

## 字体系统

### 字号规范

```typescript
const typography = {
  // 标题
  h1: 'text-2xl font-bold',      // 页面大标题（已废弃，改用 text-lg）
  h2: 'text-lg font-bold',       // 顶栏标题
  h3: 'text-sm font-semibold',   // 卡片标题、面板标题
  
  // 正文
  body: 'text-xs',               // 主要内容、按钮文字
  caption: 'text-xs text-muted-foreground',  // 说明文字
  
  // 特殊
  code: 'font-mono text-xs',     // 代码、比例
  badge: 'text-xs',              // 徽章文字
}
```

### 字重规范

```typescript
const fontWeights = {
  normal: 'font-normal',         // 400 - 普通文本
  medium: 'font-medium',         // 500 - 徽章、元数据值
  semibold: 'font-semibold',     // 600 - 卡片标题
  bold: 'font-bold',             // 700 - 页面标题
}
```

---

## 颜色系统

### 透明度规范

```typescript
const opacity = {
  // 背景透明度
  bg: {
    subtle: '/5',      // 5% - 轻微色彩提示（primary/5, accent/5）
    light: '/30',      // 30% - 轻量背景（card/30）
    medium: '/50',     // 50% - 中等背景（card/50, muted/50）
    strong: '/80',     // 80% - 强调背景（card/80）
  },
  
  // 边框透明度
  border: {
    subtle: '/10',     // 10% - 内部分割线
    light: '/20',      // 20% - 小元素边框
    medium: '/30',     // 30% - 标准卡片边框
    strong: '/40',     // 40% - 重要卡片边框
  }
}
```

### 渐变模板

```typescript
const gradients = {
  // 卡片渐变
  cardSubtle: 'bg-gradient-to-br from-card/60 to-card/40',
  cardHorizontal: 'bg-gradient-to-r from-card/60 via-card/50 to-card/60',
  cardDiagonal: 'bg-gradient-to-br from-card/40 via-card/30 to-card/40',
  
  // 色彩渐变
  primary: 'bg-gradient-to-r from-primary/8 via-primary/5 to-accent/8',
  brand: 'bg-gradient-to-br from-primary to-accent',
  
  // 按钮渐变
  buttonMuted: 'bg-gradient-to-r from-muted/50 to-muted/30',
  buttonHover: 'hover:from-primary/15 hover:to-accent/10',
}
```

---

## 动画与过渡

### 标准过渡

```typescript
const transitions = {
  // 基础过渡
  all: 'transition-all',               // 所有属性（谨慎使用）
  shadow: 'transition-shadow',         // 仅阴影
  colors: 'transition-colors',         // 仅颜色
  
  // 速度
  duration: {
    fast: 'duration-150',              // 150ms - 快速反馈
    normal: 'duration-200',            // 200ms - 默认（Tailwind 默认）
    slow: 'duration-300',              // 300ms - 复杂动画
  }
}
```

### 悬停效果模板

```tsx
// 卡片悬停
className="
  shadow-md hover:shadow-lg 
  transition-shadow
"

// 按钮悬停
className="
  hover:bg-primary/10 
  transition-colors
"

// 边框悬停
className="
  border border-border/30 
  hover:border-primary/50 
  transition-all
"

// 综合悬停（阴影 + 边框）
className="
  shadow-md hover:shadow-lg 
  border border-border/30 hover:border-border/50 
  transition-all
"
```

---

## 响应式设计

### 断点规范

```typescript
const breakpoints = {
  sm: '640px',   // 小屏幕（移动端竖屏）
  md: '768px',   // 中等屏幕（平板）
  lg: '1024px',  // 大屏幕（笔记本）
  xl: '1280px',  // 超大屏幕（桌面）
}
```

### 响应式间距

```tsx
// 页面内边距
className="p-4 md:p-5"           // 移动端 16px，桌面 20px

// 卡片内边距
className="p-3 md:p-4"           // 移动端 12px，桌面 16px

// 模块间距
className="gap-3 lg:gap-5"       // 移动端 12px，桌面 20px
```

---

## 实战案例

### 案例 1：视频详情页顶栏

**优化前**：
```tsx
<div className="mb-8 rounded-2xl border border-border/40 bg-gradient-to-r from-background/95 via-primary/5 to-accent/5 backdrop-blur-md shadow-lg p-4 md:p-6">
  <h2 className="text-2xl font-bold">生成完成</h2>
  <Button variant="ghost" size="sm">查看脚本</Button>
</div>
```

**优化后**：
```tsx
<div className="mb-5 rounded-xl border border-border/40 bg-gradient-to-r from-card/80 via-card/60 to-card/80 backdrop-blur-md shadow-lg hover:shadow-xl transition-shadow p-3 md:p-4">
  <h2 className="text-lg font-bold">生成完成</h2>
  <Button variant="ghost" size="sm" className="gap-1.5 h-8 px-3 hover:bg-primary/10">
    <FileText className="w-3.5 h-3.5" />
    脚本
  </Button>
</div>
```

**改进点**：
1. ✅ 间距优化：`mb-8 → mb-5`，`p-6 → p-4`（减少 25% 空间）
2. ✅ 圆角优化：`rounded-2xl → rounded-xl`（更紧凑）
3. ✅ 字号优化：`text-2xl → text-lg`（节省垂直空间）
4. ✅ 按钮优化：`size="sm"` + `h-8`（固定高度 32px）
5. ✅ 文字简化：`查看脚本 → 脚本`（配合图标）
6. ✅ 增强质感：添加 `hover:shadow-xl` + `transition-shadow`

---

### 案例 2：右侧文案面板

**优化前**：
```tsx
<div className="w-96 flex flex-col gap-5">
  <div className="rounded-2xl border border-border/40 bg-background/95 backdrop-blur-md shadow-md p-5">
    <h3 className="font-bold text-lg">标题（A/B/C）</h3>
    <button className="p-4 rounded-xl bg-muted/30 text-sm">
      {title}
    </button>
  </div>
</div>
```

**优化后**：
```tsx
<div className="w-80 flex flex-col gap-3">
  <div className="rounded-xl border border-border/30 bg-gradient-to-br from-card/60 to-card/40 backdrop-blur-md shadow-md hover:shadow-lg transition-shadow p-3">
    <h3 className="font-medium text-xs">标题推荐</h3>
    <button className="p-2.5 rounded-lg bg-gradient-to-r from-muted/50 to-muted/30 hover:from-primary/15 hover:to-accent/10 border border-border/30 hover:border-primary/50 hover:shadow-md transition-all text-xs">
      <span className="w-4 h-4 rounded-full bg-primary/20 flex items-center justify-center font-bold">A</span>
      {title}
    </button>
  </div>
</div>
```

**改进点**：
1. ✅ 宽度优化：`w-96 → w-80`（减少 64px）
2. ✅ 间距优化：`gap-5 → gap-3`，`p-5 → p-3`（减少 40%）
3. ✅ 字号优化：`text-lg → text-xs`（更紧凑）
4. ✅ 按钮优化：`p-4 → p-2.5`（减少 37.5%）
5. ✅ 增强质感：添加渐变悬停 + 边框悬停 + 阴影悬停
6. ✅ 增加标识：字母 badge（A/B/C）提升识别度

---

## 产品化层次增强（Productized Depth）

这部分来自首页重构的补充经验：在保持「卡片体系一致」的前提下，让页面更“产品化”（层次更明显、阴影/高光更清晰）。

### 1. 入口卡片：高光层 + 内描边 + 强阴影 + 轻上浮

- **核心组合**：
  - `shadow-lg`（默认）→ `hover:shadow-2xl`（更明显的层级提升）
  - `hover:-translate-y-1`（轻微上浮，配合阴影形成“浮起”）
  - Hover 时出现的**高光 overlay**（克制，不要大面积炫光）
  - `ring-1 ring-inset` 的**内描边**（默认很弱，hover 更亮）

示例（推荐模板）：

```tsx
<button
  className="
    group relative overflow-hidden text-left
    rounded-xl border border-border/50
    bg-gradient-to-br from-card/85 via-card/55 to-primary/10
    backdrop-blur-md
    shadow-lg hover:shadow-2xl
    transition-all duration-300
    p-5 hover:-translate-y-1
  "
>
  {/* hover 高光层 */}
  <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
    <div className="absolute inset-0 bg-gradient-to-br from-primary/20 via-transparent to-accent/15" />
  </div>

  {/* 内描边 */}
  <div className="absolute inset-0 rounded-xl ring-1 ring-inset ring-white/10 group-hover:ring-primary/30 transition-colors pointer-events-none" />

  <div className="relative z-10">...</div>
</button>
```

### 2. 顶部 Header：避免“整条卡片”突兀

- **经验结论**：顶部导航更适合“轻量导航条”（半透明 + blur + 底部细边框），而不是把整条 Header 做成卡片。
- **推荐做法**：
  - Header 用 `bg-background/50 backdrop-blur-xl border-b border-border/30`
  - 卡片效果集中在**页面主体**（入口卡、信息卡、面板），避免顶部“横贯屏幕的卡片块”抢戏。

示例：

```tsx
<header className="
  fixed top-0 left-0 right-0 z-50
  bg-background/50 backdrop-blur-xl
  border-b border-border/30
">
  <div className="container mx-auto px-4 md:px-5 py-3 flex items-center justify-between">
    <Logo size="sm" />
    <div className="flex items-center gap-3">
      {/* AI pill 可以保留为轻量强调 */}
      <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r from-primary/15 to-accent/15 border border-border/50 shadow-md">
        ...
      </div>
      <UserAvatar size="sm" />
    </div>
  </div>
</header>
```

## 性能优化建议

### 1. 避免过度动画
```tsx
// ❌ 不推荐：过度使用 transition-all
<div className="transition-all hover:scale-110 hover:rotate-3">

// ✅ 推荐：仅过渡必要属性
<div className="transition-shadow hover:shadow-lg">
```

### 2. 合理使用毛玻璃效果
```tsx
// ❌ 不推荐：所有元素都用 backdrop-blur
<div className="backdrop-blur-xl">
<div className="backdrop-blur-lg">

// ✅ 推荐：仅在需要透视效果的卡片使用
<div className="backdrop-blur-md">  {/* 适中的模糊度 */}
```

### 3. 渐变背景优化
```tsx
// ❌ 不推荐：复杂渐变 + 过多颜色
<div className="bg-gradient-to-br from-red-500 via-yellow-500 via-green-500 to-blue-500">

// ✅ 推荐：简单渐变 + 低透明度
<div className="bg-gradient-to-br from-card/60 to-card/40">
```

---

## 检查清单（Checklist）

在完成页面开发后，使用此清单检查：

### 布局检查
- [ ] 页面内边距统一为 `p-4 md:p-5`
- [ ] 模块间距统一为 `gap-5` 或 `gap-3`
- [ ] 卡片内边距统一为 `p-3` 或 `p-4`
- [ ] 响应式断点使用正确（`md:` 和 `lg:`）

### Header 检查
- [ ] Header 优先使用“轻量导航条”（半透明 + blur + 底部细边框），避免整条 Header 卡片化显得突兀

### 卡片检查
- [ ] 所有卡片有圆角（`rounded-xl` 或 `rounded-2xl`）
- [ ] 所有卡片有边框（`border border-border/30`）
- [ ] 所有卡片有背景渐变（`bg-gradient-to-*`）
- [ ] 所有卡片有阴影（`shadow-md` 或更高）
- [ ] 所有可交互卡片有悬停效果（`hover:shadow-lg`）
- [ ] 所有卡片有过渡动画（`transition-shadow` 或 `transition-all`）

### 按钮检查
- [ ] 主要按钮使用 `gradient-brand` + `shadow-glow-primary`
- [ ] 次要按钮使用 `variant="outline"` + 悬停边框变化
- [ ] 按钮高度统一为 `h-8`（32px）
- [ ] 按钮图标大小统一为 `w-3.5 h-3.5`（14px）
- [ ] 按钮文字简洁（配合图标时使用单字/双字）

### 字体检查
- [ ] 页面标题使用 `text-lg font-bold`
- [ ] 卡片标题使用 `text-sm font-semibold` 或 `text-xs font-medium`
- [ ] 正文使用 `text-xs`
- [ ] 说明文字使用 `text-xs text-muted-foreground`

### 交互检查
- [ ] 所有可点击元素有 `cursor-pointer`
- [ ] 所有可点击元素有 `hover:` 状态
- [ ] 所有过渡动画不超过 300ms
- [ ] 悬停效果流畅（使用 `transition-shadow` 而非 `transition-all`）

### 视觉检查
- [ ] 边框透明度为 `/20`、`/30` 或 `/40`
- [ ] 背景透明度为 `/30`、`/50` 或 `/80`
- [ ] 渐变使用 `from-*` + `to-*` 或 `from-*` + `via-*` + `to-*`
- [ ] 图标大小与文字匹配（图标略小于文字）

---

## 常见问题（FAQ）

### Q1: 什么时候使用 `rounded-xl` vs `rounded-2xl`？
**A**: 
- `rounded-xl`（12px）：标准卡片、按钮、输入框
- `rounded-2xl`（16px）：视频容器、大图片、突出的主要内容

### Q2: 什么时候使用 `shadow-md` vs `shadow-lg`？
**A**:
- `shadow-sm`：小元素、内部卡片
- `shadow-md`：标准卡片、内容区域
- `shadow-lg`：顶栏、重要卡片
- `shadow-xl`：视频容器、主要媒体内容

### Q3: 什么时候使用 `transition-all` vs `transition-shadow`？
**A**:
- `transition-shadow`：仅阴影变化（推荐，性能好）
- `transition-colors`：仅颜色变化
- `transition-all`：多属性同时变化（谨慎使用，可能影响性能）

### Q4: 如何选择透明度？
**A**:
- `/5` - `/10`：轻微色彩提示（背景色、分割线）
- `/20` - `/30`：标准元素（边框、轻量背景）
- `/40` - `/50`：中等强调（卡片背景）
- `/60` - `/80`：强调元素（顶栏、遮罩）

### Q5: 渐变背景会影响性能吗？
**A**: 
- 简单渐变（2-3 个颜色点）：影响极小
- 复杂渐变（多颜色点）：避免在大面积使用
- 配合 `backdrop-blur`：需谨慎（移动端性能敏感）

---

## 更新日志

### v1.0.1 (2026-02-04)
- ✨ 补充“产品化层次增强”经验：入口卡片高光 overlay + 内描边 ring + 强阴影 + 轻上浮
- 🧭 补充 Header 设计取舍：避免整条卡片化导致突兀

### v1.0.0 (2026-02-04)
- 🎨 基于 ResultPage 重构经验创建初版规范
- 📐 定义间距、圆角、阴影、字体系统
- 🎯 添加卡片设计标准和交互元素规范
- ✅ 提供实战案例和检查清单

---

## 参考资源

- [Tailwind CSS 官方文档](https://tailwindcss.com/docs)
- [Shadcn/ui 组件库](https://ui.shadcn.com/)
- [Material Design 3](https://m3.material.io/)
- [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/)

---

**维护者**: CCuriage 开发团队  
**最后更新**: 2026-02-04  
**版本**: v1.0.0
