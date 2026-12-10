import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it, vi } from 'vitest'
import { setModuleMockScenario } from '../mocks/modules'
import { advance, change, click, get, mockDialog, mountAdmin, submit } from './admin-test-utils'

const ranking = 'table[aria-label="Top10 搜索词"] tbody tr'

it('首次加载展示默认网站概况报表', async () => {
  const app = await mountAdmin()
  await advance()
  for (const label of ['网站概况', '核心指标', '来源构成', 'Top10 搜索词', 'Top10 受访页面']) {
    expect(get(app, 'main').textContent).toContain(label)
  }
  get(app, 'svg[aria-label="流量趋势图"]')
  get(app, ranking)
})

it('查询中显示 loading，完成后展示数据', async () => {
  setModuleMockScenario({ delayMs: 60 })
  const app = await mountAdmin()
  expect(get(app, 'main').textContent).toContain('加载中')
  await advance(60)
  get(app, ranking)
  expect(get(app, 'main').textContent).not.toContain('加载中')
})

it('空结果显示空状态且下载禁用', async () => {
  setModuleMockScenario({ mode: 'empty' })
  const app = await mountAdmin()
  await advance()
  for (const label of ['暂无趋势数据', '暂无构成数据', '暂无明细数据']) expect(get(app, 'main').textContent).toContain(label)
  expect(get<HTMLButtonElement>(app, '.navigation-report__tools button').disabled).toBe(true)
})

it('有数据时下载导出当前结果，无数据时禁用下载', async () => {
  const app = await mountAdmin()
  const page = get(app, 'main')
  await advance()
  const createObjectURL = vi.fn(() => 'blob:mock')
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = createObjectURL
    static revokeObjectURL = vi.fn()
  })
  const anchor = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  const download = get<HTMLButtonElement>(page, '.navigation-report__tools button')
  await click(download)
  expect(createObjectURL).toHaveBeenCalled()
  expect(anchor).toHaveBeenCalled()
  expect(page.textContent).toContain('已导出当前结果')
  setModuleMockScenario({ mode: 'empty' })
  await submit(page)
  await advance()
  expect(download.disabled).toBe(true)
})

it('搜索词切换标签后显示对应明细表', async () => {
  const app = await mountAdmin('#/source/searchword')
  await advance()
  get(app, 'table[aria-label="搜索词明细"]')
  await click(get(app, '.navigation-report__tabs button:nth-child(2)'))
  get(app, 'table[aria-label="竞价搜索词明细"]')
})

it('页面上下游切换受访页面后更新数据', async () => {
  const app = await mountAdmin('#/custom/flow')
  const page = get(app, 'main')
  await advance()
  expect(page.textContent).toContain('/index.html（当前页）')
  await change(get<HTMLSelectElement>(page, '[data-testid="page-picker"]'), '/product/list')
  await advance()
  expect(page.textContent).toContain('/product/list（当前页）')
  expect(page.textContent).not.toContain('/index.html（当前页）')
})

it('地域分布点击区域可打开和关闭访客明细', async () => {
  const app = await mountAdmin('#/visit/district')
  const page = get(app, 'main')
  await advance()
  const restore = mockDialog()
  try {
    const region = get(page, '.map-regions button')
    await click(region)
    const dialog = get(page, 'dialog[open]')
    expect(dialog.getAttribute('aria-label')).toContain(region.textContent)
    expect(dialog.textContent).toContain('访客数(UV)')
    await click(get(dialog, 'button'))
    expect(page.querySelector('dialog[open]')).toBeNull()
  } finally { restore() }
})

it('窄屏规则保留，视口变化后关键报表区域仍可使用', async () => {
  const layoutCss = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../styles/layout.css'), 'utf8')
  expect(layoutCss).toMatch(/@media \(max-width: 768px\).*\.navigation-report__grid[^}]+grid-template-columns: 1fr/s)
  const app = await mountAdmin()
  await advance()
  const width = window.innerWidth
  try {
    window.innerWidth = 375
    window.dispatchEvent(new Event('resize'))
    const grid = get(app, '.navigation-report__grid')
    get(grid, 'section[aria-label="流量趋势"]')
    get(grid, 'section[aria-label="来源构成"]')
    get(app, '.navigation-report__metrics')
    get(app, 'svg[aria-label="流量趋势图"]')
    get(app, ranking)
    expect(get(app, '.navigation-report__filters').textContent).toContain('查询')
    expect(get(app, '.navigation-report__filters').textContent).toContain('重置')
  } finally {
    window.innerWidth = width
    window.dispatchEvent(new Event('resize'))
  }
})
