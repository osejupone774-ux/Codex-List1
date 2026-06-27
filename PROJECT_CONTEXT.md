# 项目重点说明

本文档用于帮助后续 Codex 和程序员快速理解当前工程，减少再次修改时的上下文成本。

## 项目定位

这是一个基于 React + TypeScript + Vite 的本地 Todo List / 计划管理前端应用。

当前应用的核心目标是：

- 新增、修改、删除个人计划。
- 为每个计划记录开始时间、预计完成长度和截止时间。
- 区分待办与已完成计划。
- 自动标记逾期计划。
- 按日期查询当天相关计划。
- 统计当月完成率、高频计划，以及最近 6 或 12 个月的完成率趋势。

应用目前是纯前端实现，没有后端服务、登录系统、数据库或远程同步。

## 技术栈

- 框架：React 19
- 语言：TypeScript
- 构建工具：Vite
- 图标：lucide-react
- 图表：recharts
- 代码检查：oxlint
- 数据存储：浏览器 `localStorage`

主要脚本在 `package.json`：

```bash
npm run dev
npm run build
npm run lint
npm run preview
```

## 目录结构

```text
.
├── index.html              # Vite HTML 入口
├── package.json            # 依赖和脚本
├── vite.config.ts          # Vite 配置
├── tsconfig*.json          # TypeScript 配置
├── .oxlintrc.json          # oxlint 配置
├── public/                 # 静态资源，会按原路径发布
├── src/
│   ├── main.tsx            # React 挂载入口
│   ├── App.tsx             # 应用主体、状态、业务逻辑、组件
│   ├── App.css             # 应用页面样式
│   ├── index.css           # 全局样式
│   └── assets/             # 当前模板资源，部分未被业务页面使用
└── dist/                   # 构建产物，通常不要手动修改
```

## 入口与主流程

`src/main.tsx` 使用 React `StrictMode` 将 `App` 挂载到 `#root`。

`src/App.tsx` 是当前最重要的文件，包含：

- 类型定义：`TaskStatus`、`DurationUnit`、`Task`、`TaskForm`、`FrequencyItem`
- 本地存储读写
- 表单状态
- 任务增删改查
- 完成状态切换
- 日期筛选
- 逾期判断
- 完成率统计
- 高频计划聚类
- 月度图表数据生成
- 页面组件

当前代码没有拆分模块，后续如果功能继续增加，可以优先考虑把统计函数、日期函数和组件拆出去；但在小改动时应保持现有集中式结构，避免为单次修改做过度抽象。

## 数据模型

核心数据类型是 `Task`：

```ts
type Task = {
  id: string
  title: string
  notes: string
  startAt: string
  durationMinutes: number
  dueAt: string
  completedAt: string | null
  status: 'todo' | 'completed'
  createdAt: string
  updatedAt: string
}
```

字段含义：

- `id`：使用 `crypto.randomUUID()` 生成。
- `title`：计划名称，必填。
- `notes`：备注，可为空。
- `startAt`：计划开始时间，保存为 ISO 字符串。
- `durationMinutes`：计划预计持续时间，统一换算成分钟保存。
- `dueAt`：截止时间，由 `startAt + durationMinutes` 计算得到。
- `completedAt`：完成时间，未完成时为 `null`。
- `status`：当前只有 `todo` 和 `completed` 两种状态。
- `createdAt` / `updatedAt`：创建和更新时间，保存为 ISO 字符串。

## 本地存储

任务数据保存在浏览器 `localStorage`：

```ts
const STORAGE_KEY = 'codex-todo-list-tasks'
```

读取逻辑：

- `loadTasks()` 从 `localStorage` 读取 JSON。
- 解析失败、不是数组或字段不符合 `isTask()` 时，会返回空数组或过滤掉非法项。

写入逻辑：

- `tasks` 状态变化后，`useEffect` 会把完整任务数组重新写入 `localStorage`。

注意：

- 数据只存在当前浏览器和当前域名下。
- 清浏览器数据、换设备或换浏览器都会导致数据不可见。
- 当前没有导入、导出、备份和同步能力。

## 页面功能

### 新增 / 修改计划

表单字段：

- 计划名称
- 备注
- 开始时间
- 完成长度
- 单位：分钟、小时、天

新增时：

- 开始时间默认是打开页面或重置表单时的当前时间。
- 完成长度默认 1 小时。
- 提交时会统一换算成分钟，并计算截止时间。

修改时：

- 会把原任务填回表单。
- `durationMinutes` 会以分钟形式回填，单位固定显示为分钟。
- 保存后只更新标题、备注、开始时间、持续时间、截止时间和 `updatedAt`。

### 待办和已完成列表

- 待办列表按 `dueAt` 从早到晚排序。
- 已完成列表按 `completedAt` 或 `updatedAt` 从晚到早排序。
- 点击勾选按钮可在 `todo` 和 `completed` 间切换。
- 从已完成切回待办时，`completedAt` 会被清空。

### 逾期判断

`isOverdue()` 的规则：

- 只有 `todo` 状态会显示逾期。
- 当前时间大于 `dueAt` 时视为逾期。
- 页面每分钟刷新一次 `now`，用于更新逾期状态和顶部时间。

### 按日期查询

`taskOverlapsDate()` 的规则：

- 查询某一天时，只要计划时间区间与当天有交集，就会显示。
- 也就是说，跨天任务会出现在所有被覆盖的日期中。

### 报表统计

当月完成率由 `completionRateForRange()` 计算：

- 统计范围基于任务的 `dueAt`。
- 分母是范围内所有应完成任务。
- 分子是范围内 `status === 'completed'` 的任务。
- 没有任务时完成率为 0。

高频计划由 `getHighFrequencyTasks()` 计算：

- 先按范围筛选任务。
- 对标题做归一化和停用词剔除。
- 英文或有空格文本按词切分。
- 中文或紧凑文本会生成 2 字符片段。
- 使用简单 Jaccard 相似度聚类，相似度阈值为 `0.45`。
- 每个范围最多展示前 5 个高频项。

月度趋势由 `buildMonthlyChart()` 生成：

- 支持最近 6 个月或 12 个月。
- 每个月单独计算完成率。
- 使用 recharts 的柱状图加折线展示。

## 样式与布局

主要样式在 `src/App.css`：

- 页面最大宽度约 1180px。
- 使用面板、两列任务区、报表卡片和图表区。
- 900px 以下改为单列布局。
- 520px 以下进一步压缩面板和按钮布局。

全局样式在 `src/index.css`：

- 设置字体、背景、基础盒模型、按钮和表单控件焦点样式。

后续修改 UI 时应优先复用现有类名和布局方式，避免引入新的设计体系。

## 静态资源

- `public/favicon.svg` 被 `index.html` 引用。
- `public/icons.svg` 当前在页面代码中没有直接引用。
- `src/assets/hero.png`、`src/assets/react.svg`、`src/assets/vite.svg` 当前也没有被 `App.tsx` 直接引用，可能是模板遗留资源。

除非明确要清理资源，否则不要顺手删除这些文件。

## 检查与验证

修改后建议至少执行：

```bash
npm run build
npm run lint
```

如果修改了交互或布局，还建议运行：

```bash
npm run dev
```

然后在浏览器里人工确认：

- 新增计划可以保存。
- 修改计划不会丢失状态。
- 勾选完成和取消完成正常。
- 删除计划正常。
- 逾期样式会出现。
- 日期查询能覆盖跨天计划。
- 报表和图表在有数据、无数据时都不崩溃。
- 移动端宽度下没有明显文字重叠。

## 后续修改注意事项

- 当前没有测试框架。涉及统计规则、日期边界或存储迁移时，应考虑补测试或至少用人工样例验证。
- 不要直接修改 `dist/`，它是构建产物。
- 不要把敏感信息写入代码、文档、日志或示例数据。
- 如果未来要支持后端同步，需要先设计数据迁移策略，避免破坏现有 `localStorage` 用户数据。
- 如果要增加任务状态，例如进行中、已取消、已延期，需要同步修改类型、列表筛选、完成率统计和状态徽标。
- 如果要调整完成率口径，要明确分母是按 `dueAt`、`startAt` 还是 `completedAt` 归属月份。
- 如果要优化高频计划算法，先保留现有阈值和展示行为，再用样例对比变化，避免统计结果突然大幅偏移。
- 如果要拆分文件，优先拆纯函数和展示组件，不要同时改业务规则和目录结构。

## 当前明显可改进点

- `README.md` 仍是 Vite 模板说明，尚未反映本项目业务。
- 业务逻辑、组件和统计函数都集中在 `App.tsx`，后续功能增多时可拆分。
- 没有自动化测试。
- 没有数据导入、导出或同步能力。
- 任务数据结构没有版本号，未来本地存储字段变更时需要谨慎迁移。
