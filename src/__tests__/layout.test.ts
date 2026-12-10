import { expect, it, vi } from 'vitest'
import { NAVIGATION_GROUPS, NAVIGATION_ITEMS } from '../types/navigation'
import { setModuleMockScenario } from '../mocks/modules'
import { advance, change, click, get, mockDialog, mountAdmin, navigate } from './admin-test-utils'

const active = '[data-testid="side-menu"] [aria-current="page"]'
const breadcrumb = '[data-testid="breadcrumb"]'

it('默认首屏是网站概况，侧栏包含所有报表及分组', async () => {
  const app = await mountAdmin()
  const menu = get(app, '[data-testid="side-menu"]')
  expect([...menu.querySelectorAll('a')].map((link) => link.textContent)).toEqual(NAVIGATION_ITEMS.map(({ label }) => label))
  expect(menu.querySelectorAll('summary')).toHaveLength(NAVIGATION_GROUPS.filter((group) => group.children.length > 1).length)
  expect(get(app, active).textContent).toBe('网站概况')
  expect(get(app, breadcrumb).textContent).toContain('网站概况')
  expect(get(app, 'main h1').textContent).toBe('网站概况')
  expect(get(app, 'main').textContent).toContain('核心指标')
})

it('侧边链接切页后同步哈希、面包屑和高亮', async () => {
  const app = await mountAdmin()
  await click(get(app, '[data-testid="side-menu"] a[href="#/source/searchword"]'))
  await advance(10)
  expect(window.location.hash).toBe('#/source/searchword')
  expect(get(app, breadcrumb).textContent).toContain('来源分析 / 搜索词')
  expect(get(app, active).textContent).toBe('搜索词')
  get(app, '[data-testid="view-source-searchword"]')
})

it('外部哈希变化同步菜单和报表，未知路由回退', async () => {
  const app = await mountAdmin()
  await navigate('#/visit/toppage')
  await advance()
  expect(get(app, active).textContent).toBe('受访页面')
  expect(get(app, breadcrumb).textContent).toContain('受访页面')
  get(app, 'table[aria-label="受访页面明细"]')
  await navigate('#/no-such-page')
  expect(get(app, active).textContent).toBe('网站概况')
  get(app, '[data-testid="view-overview"]')
})

it('移动菜单打开后可导航，选择链接会关闭抽屉', async () => {
  const app = await mountAdmin()
  const restore = mockDialog()
  try {
    expect(app.querySelector('dialog[open]')).toBeNull()
    const toggle = get(app, '[data-testid="menu-toggle"]')
    await click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const menu = get(app, 'dialog[open] [data-testid="drawer-menu"]')
    expect(menu.querySelectorAll('a')).toHaveLength(NAVIGATION_ITEMS.length)
    await click(get(menu, 'a[href="#/trans/overview"]'))
    await advance(10)
    await advance()
    expect(window.location.hash).toBe('#/trans/overview')
    expect(get(app, 'main').textContent).toContain('转化漏斗')
    expect(app.querySelector('dialog[open]')).toBeNull()
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
  } finally { restore() }
})

it('顶部切换站点自动重新查询概况', async () => {
  const app = await mountAdmin()
  await advance()
  const metric = () => get(app, '.navigation-report__metrics article strong').textContent
  const before = metric()
  const select = get<HTMLSelectElement>(app, '[data-testid="site-select"]')
  await change(select, '5503017')
  await advance()
  expect(select.value).toBe('5503017')
  expect(metric()).not.toBe(before)
  get(app, 'table[aria-label="Top10 搜索词"] tbody tr')
})

it('顶部日期预设同步到报表筛选', async () => {
  const app = await mountAdmin('#/source/searchword')
  await change(get<HTMLSelectElement>(app, '[data-testid="date-preset"]'), 'last30')
  await advance()
  expect(get(app, 'main [aria-label="时间"] button[aria-pressed="true"]').textContent).toBe('最近 30 天')
  get(app, 'table[aria-label="搜索词明细"]')
})

it('错误后重试可恢复明细', async () => {
  setModuleMockScenario({ mode: 'error' })
  const app = await mountAdmin()
  await advance()
  const page = get(app, 'main')
  expect(get(page, '[role="alert"]').textContent).toContain('模块数据加载失败')
  setModuleMockScenario({ mode: 'ok' })
  await click(get(page, '[data-testid="retry-btn"]'))
  await advance()
  expect(page.querySelector('[role="alert"]')).toBeNull()
  get(page, 'table[aria-label="Top10 搜索词"] tbody tr')
})

it('筛选栏导出按钮触发下载', async () => {
  const app = await mountAdmin()
  await advance()
  const createObjectURL = vi.fn(() => 'blob:mock')
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = createObjectURL
    static revokeObjectURL() {}
  })
  const anchor = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  const button = [...app.querySelectorAll<HTMLButtonElement>('form button')].find((item) => item.textContent === '导出')
  expect(button).toBeDefined()
  if (!button) return
  await click(button)
  expect(createObjectURL).toHaveBeenCalled()
  expect(anchor).toHaveBeenCalled()
  expect(get(app, 'main').textContent).toContain('已导出当前结果')
})
