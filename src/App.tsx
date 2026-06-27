import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  BarChart3,
  CalendarDays,
  Check,
  ClipboardPlus,
  Clock,
  Edit3,
  ListChecks,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import './App.css'

type TaskStatus = 'todo' | 'completed'
type DurationUnit = 'minutes' | 'hours' | 'days'
type Task = {
  id: string
  title: string
  notes: string
  startAt: string
  durationMinutes: number
  dueAt: string
  completedAt: string | null
  status: TaskStatus
  createdAt: string
  updatedAt: string
}

type TaskForm = {
  title: string
  notes: string
  startAt: string
  durationValue: number
  durationUnit: DurationUnit
}

type FrequencyItem = {
  label: string
  count: number
  examples: string[]
}

type ActiveModule = 'create' | 'tasks' | 'date' | 'reports'

type ModuleItem = {
  id: ActiveModule
  label: string
  description: string
  icon: LucideIcon
}

const STORAGE_KEY = 'codex-todo-list-tasks'
const STOP_WORDS = [
  '的',
  '了',
  '和',
  '与',
  '及',
  '要',
  '把',
  '去',
  '做',
  '完成',
  '计划',
  '任务',
  '一下',
  '今天',
  '明天',
  '本周',
  '本月',
  '需要',
  '处理',
  'todo',
  'task',
  'plan',
  'finish',
  'complete',
]

const durationUnits: Array<{ label: string; value: DurationUnit }> = [
  { label: '分钟', value: 'minutes' },
  { label: '小时', value: 'hours' },
  { label: '天', value: 'days' },
]

const modules: ModuleItem[] = [
  {
    id: 'create',
    label: '新增计划',
    description: '记录新的待办安排',
    icon: ClipboardPlus,
  },
  {
    id: 'tasks',
    label: '任务列表',
    description: '查看待办与已完成',
    icon: ListChecks,
  },
  {
    id: 'date',
    label: '日期查询',
    description: '按日期筛选计划',
    icon: CalendarDays,
  },
  {
    id: 'reports',
    label: '报表总结',
    description: '查看完成率趋势',
    icon: BarChart3,
  },
]

const emptyForm = (): TaskForm => ({
  title: '',
  notes: '',
  startAt: toDateTimeInputValue(new Date()),
  durationValue: 1,
  durationUnit: 'hours',
})

function App() {
  const [tasks, setTasks] = useState<Task[]>(() => loadTasks())
  const [form, setForm] = useState<TaskForm>(() => emptyForm())
  const [editingId, setEditingId] = useState<string | null>(null)
  const [selectedDate, setSelectedDate] = useState(() => toDateInputValue(new Date()))
  const [chartMonths, setChartMonths] = useState(6)
  const [activeModule, setActiveModule] = useState<ActiveModule>('create')
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks))
  }, [tasks])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60 * 1000)
    return () => window.clearInterval(timer)
  }, [])

  const todoTasks = useMemo(
    () =>
      tasks
        .filter((task) => task.status === 'todo')
        .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()),
    [tasks],
  )

  const completedTasks = useMemo(
    () =>
      tasks
        .filter((task) => task.status === 'completed')
        .sort(
          (a, b) =>
            new Date(b.completedAt ?? b.updatedAt).getTime() -
            new Date(a.completedAt ?? a.updatedAt).getTime(),
        ),
    [tasks],
  )

  const selectedDateTasks = useMemo(
    () =>
      tasks
        .filter((task) => taskOverlapsDate(task, selectedDate))
        .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()),
    [selectedDate, tasks],
  )

  const currentMonthRate = useMemo(() => completionRateForRange(tasks, getMonthRange(now)), [tasks, now])
  const highFrequency = useMemo(
    () => ({
      month: getHighFrequencyTasks(tasks, getMonthRange(now)),
      quarter: getHighFrequencyTasks(tasks, getQuarterRange(now)),
      year: getHighFrequencyTasks(tasks, getYearRange(now)),
    }),
    [tasks, now],
  )
  const monthlyChart = useMemo(() => buildMonthlyChart(tasks, chartMonths), [tasks, chartMonths])

  const isEditing = editingId !== null
  const activeModuleTitle = modules.find((module) => module.id === activeModule)?.label

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = form.title.trim()
    if (!title) return

    const startAt = new Date(form.startAt)
    if (Number.isNaN(startAt.getTime())) return

    const durationMinutes = normalizeDuration(form.durationValue, form.durationUnit)
    const dueAt = addMinutes(startAt, durationMinutes)
    const timestamp = new Date().toISOString()
    const wasEditing = editingId !== null

    if (editingId) {
      setTasks((current) =>
        current.map((task) =>
          task.id === editingId
            ? {
                ...task,
                title,
                notes: form.notes.trim(),
                startAt: startAt.toISOString(),
                durationMinutes,
                dueAt: dueAt.toISOString(),
                updatedAt: timestamp,
              }
            : task,
        ),
      )
    } else {
      const task: Task = {
        id: crypto.randomUUID(),
        title,
        notes: form.notes.trim(),
        startAt: startAt.toISOString(),
        durationMinutes,
        dueAt: dueAt.toISOString(),
        completedAt: null,
        status: 'todo',
        createdAt: timestamp,
        updatedAt: timestamp,
      }
      setTasks((current) => [task, ...current])
    }

    setForm(emptyForm())
    setEditingId(null)
    if (wasEditing) setActiveModule('tasks')
  }

  function startEditing(task: Task) {
    setEditingId(task.id)
    setForm({
      title: task.title,
      notes: task.notes,
      startAt: toDateTimeInputValue(new Date(task.startAt)),
      durationValue: task.durationMinutes,
      durationUnit: 'minutes',
    })
    setActiveModule('create')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelEditing() {
    setEditingId(null)
    setForm(emptyForm())
    setActiveModule('tasks')
  }

  function deleteTask(id: string) {
    setTasks((current) => current.filter((task) => task.id !== id))
    if (editingId === id) cancelEditing()
  }

  function toggleComplete(task: Task) {
    const timestamp = new Date().toISOString()
    setTasks((current) =>
      current.map((item) =>
        item.id === task.id
          ? {
              ...item,
              status: item.status === 'completed' ? 'todo' : 'completed',
              completedAt: item.status === 'completed' ? null : timestamp,
              updatedAt: timestamp,
            }
          : item,
      ),
    )
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">本地计划管理</p>
          <h1>Todo List</h1>
          <p className="header-copy">把计划拆成清晰视图，专注记录、执行、查询和复盘。</p>
        </div>
        <div className="today-pill">
          <Clock size={18} aria-hidden="true" />
          {formatDateTime(now.toISOString())}
        </div>
      </header>

      <nav className="module-nav" aria-label="功能模块">
        {modules.map((module) => {
          const Icon = module.icon
          const active = activeModule === module.id
          return (
            <button
              key={module.id}
              type="button"
              data-module={module.id}
              className={active ? 'module-tab active' : 'module-tab'}
              onClick={() => setActiveModule(module.id)}
              aria-pressed={active}
            >
              <span className="module-icon">
                <Icon size={18} aria-hidden="true" />
              </span>
              <span>
                <strong>{module.label}</strong>
                <small>{module.description}</small>
              </span>
            </button>
          )
        })}
      </nav>

      <div className="module-stage" aria-label={activeModuleTitle}>
        {activeModule === 'create' ? (
          <section className="panel task-form-panel" aria-labelledby="task-form-title">
            <div className="section-heading">
              <div>
                <h2 id="task-form-title">{isEditing ? '修改计划' : '新增计划'}</h2>
                <p>开始时间默认使用当前真实时间，可设置计划完成长度。</p>
              </div>
              {isEditing ? (
                <button className="icon-button ghost" type="button" onClick={cancelEditing} aria-label="取消修改">
                  <X size={18} aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <form className="task-form" onSubmit={handleSubmit}>
              <label>
                计划名称
                <input
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  placeholder="例如：整理项目周报"
                  required
                />
              </label>
              <label>
                备注
                <textarea
                  value={form.notes}
                  onChange={(event) => setForm({ ...form, notes: event.target.value })}
                  placeholder="可填写地点、资料或补充说明"
                  rows={3}
                />
              </label>
              <div className="form-grid">
                <label>
                  开始时间
                  <input
                    type="datetime-local"
                    value={form.startAt}
                    onChange={(event) => setForm({ ...form, startAt: event.target.value })}
                    required
                  />
                </label>
                <label>
                  完成长度
                  <input
                    type="number"
                    min="1"
                    value={form.durationValue}
                    onChange={(event) =>
                      setForm({ ...form, durationValue: Math.max(1, Number(event.target.value)) })
                    }
                    required
                  />
                </label>
                <label>
                  单位
                  <select
                    value={form.durationUnit}
                    onChange={(event) =>
                      setForm({ ...form, durationUnit: event.target.value as DurationUnit })
                    }
                  >
                    {durationUnits.map((unit) => (
                      <option key={unit.value} value={unit.value}>
                        {unit.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="form-actions">
                <button className="primary-button" type="submit">
                  {isEditing ? <Check size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
                  {isEditing ? '保存修改' : '添加计划'}
                </button>
                {isEditing ? (
                  <button className="secondary-button" type="button" onClick={cancelEditing}>
                    取消
                  </button>
                ) : null}
              </div>
            </form>
          </section>
        ) : null}

        {activeModule === 'tasks' ? (
          <section className="dashboard-grid" aria-label="任务列表">
            <TaskColumn
              title="待办列表"
              description="未完成计划会按截止时间排序，逾期任务会突出显示。"
              emptyText="暂无待办计划"
              tasks={todoTasks}
              now={now}
              onEdit={startEditing}
              onDelete={deleteTask}
              onToggle={toggleComplete}
            />
            <TaskColumn
              title="已完成列表"
              description="勾选完成后会记录完成时间，并归入这里。"
              emptyText="暂无已完成计划"
              tasks={completedTasks}
              now={now}
              onEdit={startEditing}
              onDelete={deleteTask}
              onToggle={toggleComplete}
            />
          </section>
        ) : null}

        {activeModule === 'date' ? (
          <section className="panel" aria-labelledby="date-query-title">
            <div className="section-heading inline-heading">
              <div>
                <h2 id="date-query-title">按日期查询</h2>
                <p>查询某一天所有相关计划，包括完成情况。</p>
              </div>
              <label className="date-filter">
                <Search size={18} aria-hidden="true" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(event) => setSelectedDate(event.target.value)}
                />
              </label>
            </div>
            <div className="query-list">
              {selectedDateTasks.length > 0 ? (
                selectedDateTasks.map((task) => <CompactTaskRow key={task.id} task={task} now={now} />)
              ) : (
                <p className="empty-state">这一天没有相关计划。</p>
              )}
            </div>
          </section>
        ) : null}

        {activeModule === 'reports' ? (
          <section className="panel reports-panel" aria-labelledby="reports-title">
            <div className="section-heading">
              <div>
                <h2 id="reports-title">报表总结</h2>
                <p>统计高频计划、当月完成率，并对比最近月份的完成情况。</p>
              </div>
              <div className="segmented-control" aria-label="跨月图表范围">
                {[6, 12].map((count) => (
                  <button
                    key={count}
                    type="button"
                    className={chartMonths === count ? 'active' : ''}
                    onClick={() => setChartMonths(count)}
                  >
                    {count}个月
                  </button>
                ))}
              </div>
            </div>

            <div className="report-summary">
              <div className="metric-card">
                <span>当月完成率</span>
                <strong>{currentMonthRate.rate}%</strong>
                <p>
                  已完成 {currentMonthRate.completed} / 应完成 {currentMonthRate.total}
                </p>
              </div>
              <FrequencyCard title="本月高频计划" items={highFrequency.month} />
              <FrequencyCard title="本季高频计划" items={highFrequency.quarter} />
              <FrequencyCard title="本年高频计划" items={highFrequency.year} />
            </div>

            <div className="chart-card">
              <h3>跨月计划完成率对比</h3>
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={monthlyChart} margin={{ top: 16, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" />
                    <YAxis domain={[0, 100]} tickFormatter={(value) => `${value}%`} />
                    <Tooltip formatter={(value) => [`${value}%`, '完成率']} />
                    <Bar dataKey="rate" fill="#2563eb" radius={[6, 6, 0, 0]} />
                    <Line type="monotone" dataKey="rate" stroke="#f97316" strokeWidth={2} dot={{ r: 4 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>
        ) : null}
      </div>
    </main>
  )
}

type TaskColumnProps = {
  title: string
  description: string
  emptyText: string
  tasks: Task[]
  now: Date
  onEdit: (task: Task) => void
  onDelete: (id: string) => void
  onToggle: (task: Task) => void
}

function TaskColumn({ title, description, emptyText, tasks, now, onEdit, onDelete, onToggle }: TaskColumnProps) {
  return (
    <section className="panel task-column" aria-labelledby={`${title}-title`}>
      <div className="section-heading">
        <div>
          <h2 id={`${title}-title`}>{title}</h2>
          <p>{description}</p>
        </div>
        <span className="count-badge">{tasks.length}</span>
      </div>
      <div className="task-list">
        {tasks.length > 0 ? (
          tasks.map((task) => (
            <TaskItem
              key={task.id}
              task={task}
              now={now}
              onEdit={onEdit}
              onDelete={onDelete}
              onToggle={onToggle}
            />
          ))
        ) : (
          <p className="empty-state">{emptyText}</p>
        )}
      </div>
    </section>
  )
}

type TaskItemProps = {
  task: Task
  now: Date
  onEdit: (task: Task) => void
  onDelete: (id: string) => void
  onToggle: (task: Task) => void
}

function TaskItem({ task, now, onEdit, onDelete, onToggle }: TaskItemProps) {
  const overdue = isOverdue(task, now)

  return (
    <article className={`task-item ${overdue ? 'overdue' : ''} ${task.status === 'completed' ? 'done' : ''}`}>
      <div className="task-topline">
        <button
          className={`check-button ${task.status === 'completed' ? 'checked' : ''}`}
          type="button"
          onClick={() => onToggle(task)}
          aria-label={task.status === 'completed' ? '标记为未完成' : '标记为已完成'}
        >
          {task.status === 'completed' ? <Check size={16} aria-hidden="true" /> : null}
        </button>
        <div>
          <h3>{task.title}</h3>
          {task.notes ? <p>{task.notes}</p> : null}
        </div>
      </div>
      <div className="task-meta">
        <span>开始：{formatDateTime(task.startAt)}</span>
        <span>截止：{formatDateTime(task.dueAt)}</span>
        {task.completedAt ? <span>完成：{formatDateTime(task.completedAt)}</span> : null}
      </div>
      <div className="task-footer">
        <StatusBadge task={task} now={now} />
        <div className="item-actions">
          <button className="icon-button" type="button" onClick={() => onEdit(task)} aria-label="修改计划">
            <Edit3 size={16} aria-hidden="true" />
          </button>
          <button className="icon-button danger" type="button" onClick={() => onDelete(task.id)} aria-label="删除计划">
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  )
}

function CompactTaskRow({ task, now }: { task: Task; now: Date }) {
  return (
    <div className="compact-row">
      <div>
        <strong>{task.title}</strong>
        <span>
          {formatDateTime(task.startAt)} 至 {formatDateTime(task.dueAt)}
        </span>
      </div>
      <StatusBadge task={task} now={now} />
    </div>
  )
}

function StatusBadge({ task, now }: { task: Task; now: Date }) {
  if (task.status === 'completed') {
    return <span className="status-badge completed">已完成</span>
  }
  if (isOverdue(task, now)) {
    return <span className="status-badge overdue">已逾期</span>
  }
  return <span className="status-badge todo">待完成</span>
}

function FrequencyCard({ title, items }: { title: string; items: FrequencyItem[] }) {
  return (
    <div className="frequency-card">
      <h3>{title}</h3>
      {items.length > 0 ? (
        <ol>
          {items.map((item) => (
            <li key={`${title}-${item.label}`}>
              <span>
                <strong>{item.label}</strong>
                <small>{item.examples.slice(0, 2).join('、')}</small>
              </span>
              <b>{item.count}</b>
            </li>
          ))}
        </ol>
      ) : (
        <p className="empty-state">暂无数据</p>
      )}
    </div>
  )
}

function loadTasks(): Task[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isTask)
  } catch {
    return []
  }
}

function isTask(value: unknown): value is Task {
  if (!value || typeof value !== 'object') return false
  const task = value as Task
  return (
    typeof task.id === 'string' &&
    typeof task.title === 'string' &&
    typeof task.startAt === 'string' &&
    typeof task.dueAt === 'string' &&
    typeof task.durationMinutes === 'number' &&
    (task.status === 'todo' || task.status === 'completed')
  )
}

function normalizeDuration(value: number, unit: DurationUnit) {
  const safeValue = Math.max(1, Math.floor(value || 1))
  if (unit === 'days') return safeValue * 24 * 60
  if (unit === 'hours') return safeValue * 60
  return safeValue
}

function addMinutes(date: Date, minutes: number) {
  return new Date(date.getTime() + minutes * 60 * 1000)
}

function isOverdue(task: Task, now: Date) {
  return task.status === 'todo' && new Date(task.dueAt).getTime() < now.getTime()
}

function taskOverlapsDate(task: Task, dateValue: string) {
  const start = new Date(task.startAt).getTime()
  const due = new Date(task.dueAt).getTime()
  const dayStart = new Date(`${dateValue}T00:00:00`).getTime()
  const dayEnd = new Date(`${dateValue}T23:59:59.999`).getTime()
  return start <= dayEnd && due >= dayStart
}

function completionRateForRange(tasks: Task[], range: { start: Date; end: Date }) {
  const rangeTasks = tasks.filter((task) => new Date(task.dueAt) >= range.start && new Date(task.dueAt) <= range.end)
  const completed = rangeTasks.filter((task) => task.status === 'completed').length
  const total = rangeTasks.length
  return {
    completed,
    total,
    rate: total === 0 ? 0 : Math.round((completed / total) * 100),
  }
}

function getHighFrequencyTasks(tasks: Task[], range: { start: Date; end: Date }): FrequencyItem[] {
  const rangeTasks = tasks.filter((task) => new Date(task.dueAt) >= range.start && new Date(task.dueAt) <= range.end)
  const clusters: Array<{ label: string; tokens: Set<string>; titles: string[] }> = []

  rangeTasks.forEach((task) => {
    const tokens = getTitleTokens(task.title)
    if (tokens.size === 0) return
    const match = clusters.find((cluster) => titleSimilarity(cluster.tokens, tokens) >= 0.45)

    if (match) {
      match.titles.push(task.title)
      match.tokens = new Set([...match.tokens, ...tokens])
      return
    }

    clusters.push({ label: task.title, tokens, titles: [task.title] })
  })

  return clusters
    .map((cluster) => ({
      label: cluster.label,
      count: cluster.titles.length,
      examples: Array.from(new Set(cluster.titles)),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
}

function getTitleTokens(title: string) {
  let normalized = title.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ')
  STOP_WORDS.forEach((word) => {
    normalized = normalized.replaceAll(word, ' ')
  })
  normalized = normalized.replace(/\s+/g, ' ').trim()

  const wordTokens = normalized.split(' ').filter((part) => part.length > 1)
  if (wordTokens.length > 1) return new Set(wordTokens)

  const compact = normalized.replace(/\s/g, '')
  if (compact.length <= 2) return new Set(compact ? [compact] : [])

  const grams: string[] = []
  for (let index = 0; index < compact.length - 1; index += 1) {
    grams.push(compact.slice(index, index + 2))
  }
  return new Set(grams)
}

function titleSimilarity(left: Set<string>, right: Set<string>) {
  const union = new Set([...left, ...right])
  let intersection = 0
  left.forEach((token) => {
    if (right.has(token)) intersection += 1
  })
  return union.size === 0 ? 0 : intersection / union.size
}

function buildMonthlyChart(tasks: Task[], count: number) {
  const today = new Date()
  const months = Array.from({ length: count }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth() - (count - 1 - index), 1)
    const range = getMonthRange(date)
    const rate = completionRateForRange(tasks, range)
    return {
      month: `${date.getMonth() + 1}月`,
      rate: rate.rate,
      completed: rate.completed,
      total: rate.total,
    }
  })
  return months
}

function getMonthRange(date: Date) {
  return {
    start: new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0),
    end: new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999),
  }
}

function getQuarterRange(date: Date) {
  const quarterStartMonth = Math.floor(date.getMonth() / 3) * 3
  return {
    start: new Date(date.getFullYear(), quarterStartMonth, 1, 0, 0, 0, 0),
    end: new Date(date.getFullYear(), quarterStartMonth + 3, 0, 23, 59, 59, 999),
  }
}

function getYearRange(date: Date) {
  return {
    start: new Date(date.getFullYear(), 0, 1, 0, 0, 0, 0),
    end: new Date(date.getFullYear(), 11, 31, 23, 59, 59, 999),
  }
}

function formatDateTime(value: string) {
  const date = new Date(value)
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function toDateInputValue(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function toDateTimeInputValue(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day}T${hours}:${minutes}`
}

export default App
