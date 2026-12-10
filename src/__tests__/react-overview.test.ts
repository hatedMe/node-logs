import { afterEach, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import App from '../App.vue'
import { resetAppContext, useAppContext as getAppContext } from '../composables/useAppContext'
import { resetHashRoute } from '../composables/useHashRoute'
import { resetModuleMockScenario, setModuleMockScenario } from '../mocks/modules'
import { genOverviewIndex } from '../mocks/reports'
import { tableCsv } from '../utils/csv'

let wrapper: ReturnType<typeof mount> | undefined
const appContext = getAppContext()
const ranking = 'table[aria-label="Top10 搜索词"]'
const context = { siteId: '16847648', rangePreset: 'custom', startDate: '2026-11-10', endDate: '2026-11-16', source: 'all', device: 'all', keyword: '' } as const

function changeInput(input: HTMLInputElement, value: string) {
  // React tracks assignments to the instance's setter; use the native setter like a real edit.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

function navigate(hash: string) {
  window.location.hash = hash
  window.dispatchEvent(new Event('hashchange'))
}

function start() {
  resetAppContext()
  resetHashRoute()
  appContext.setRange(context.startDate, context.endDate)
  setModuleMockScenario({ delayMs: 1 })
  navigate('#/overview/index')
  wrapper = mount(App, { global: { plugins: [ElementPlus] }, attachTo: document.body })
  return wrapper
}

async function ready(app: ReturnType<typeof start>) {
  await vi.waitFor(() => expect(app.find(`[data-testid="react-overview"] ${ranking} tbody tr`).exists()).toBe(true))
  return app.get('[data-testid="react-overview"]')
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  resetModuleMockScenario()
  resetAppContext()
  resetHashRoute()
  vi.restoreAllMocks()
})

it('在原路由挂载 React，切到其他报表时清理挂起查询', async () => {
  const app = start()
  const page = await ready(app)
  expect(page.get('h1').text()).toBe('网站概况')
  expect(page.text()).toContain('核心指标')
  expect(page.find(`${ranking} tbody tr`).exists()).toBe(true)
  expect(page.find('table[aria-label="Top10 受访页面"] tbody tr').exists()).toBe(true)
  setModuleMockScenario({ delayMs: 80 })
  await page.get('form').trigger('submit')
  await vi.waitFor(() => expect(page.find('[aria-busy="true"]').exists()).toBe(true))
  navigate('#/trend/time')
  await vi.waitFor(() => expect(app.find('[data-testid="view-traffic-time"] tbody tr').exists()).toBe(true))
  expect(page.element.childNodes).toHaveLength(0)
  expect(app.find('[data-testid="react-overview"]').exists()).toBe(false)
})

it('草稿不会改结果，提交无匹配词后清空旧搜索词，重置恢复数据', async () => {
  const page = await ready(start())
  const rows = () => page.find(`${ranking} tbody`).exists() ? page.get(`${ranking} tbody`).text() : ''
  const before = rows()
  changeInput(page.get<HTMLInputElement>('input[aria-label="关键词过滤"]').element, 'zzz-no-such-word')
  expect(rows()).toBe(before)
  await page.get('form').trigger('submit')
  await vi.waitFor(() => expect(page.get('section[aria-label="Top10 搜索词"]').text()).toContain('暂无明细数据'))
  expect(page.find('table[aria-label="Top10 受访页面"] tbody tr').exists()).toBe(true)
  await page.get('button[data-testid="overview-reset"]').trigger('click')
  await vi.waitFor(() => expect(rows()).toBe(before))
})

it('无效日期不会覆盖上次结果', async () => {
  const page = await ready(start())
  const before = page.get(`${ranking} tbody`).text()
  changeInput(page.get<HTMLInputElement>('input[aria-label="开始日期"]').element, '2026-11-20')
  await page.get('form').trigger('submit')
  await vi.waitFor(() => expect(page.get('[role="alert"]').text()).toContain('日期范围无效'))
  expect(page.get(`${ranking} tbody`).text()).toBe(before)
  appContext.setSite('5503017')
  const expected = genOverviewIndex({ ...context, siteId: '5503017' })
  await vi.waitFor(() => expect(page.get('.navigation-report__metrics article strong').text()).toBe(expected.cards[0].value))
  expect(page.get('table[aria-label="流量趋势数据"] tbody td').text()).toBe(context.startDate)
  expect(page.get<HTMLInputElement>('input[aria-label="开始日期"]').element.value).toBe('2026-11-20')
})

it('模拟失败后可重试，站点和日期连续切换只保留最新结果', async () => {
  const page = await ready(start())
  const before = page.get(`${ranking} tbody`).text()
  setModuleMockScenario({ mode: 'error' })
  await page.get('form').trigger('submit')
  await vi.waitFor(() => expect(page.find('[data-testid="retry-btn"]').exists()).toBe(true))
  setModuleMockScenario({ mode: 'ok', delayMs: 80 })
  await page.get('[data-testid="retry-btn"]').trigger('click')
  await vi.waitFor(() => expect(page.get(`${ranking} tbody`).text()).toBe(before))
  appContext.setSite('5503017')
  await vi.waitFor(() => expect(page.find('[aria-busy="true"]').exists()).toBe(true))
  setModuleMockScenario({ delayMs: 1 })
  appContext.setRange('2026-11-01', '2026-11-04')
  const expected = genOverviewIndex({ ...context, siteId: '5503017', startDate: '2026-11-01', endDate: '2026-11-04' })
  await vi.waitFor(() => expect(page.get('.navigation-report__metrics article strong').text()).toBe(expected.cards[0].value))
  // Wait past the superseded site's deadline, not just the first correct render.
  await new Promise((resolve) => setTimeout(resolve, 80))
  expect(page.get('.navigation-report__metrics article strong').text()).toBe(expected.cards[0].value)
  // jsdom does not implement the native dialog methods; Chrome covers modal behavior.
  const prototype = HTMLDialogElement.prototype
  Object.defineProperty(prototype, 'showModal', { configurable: true, value(this: HTMLDialogElement) { this.open = true } })
  Object.defineProperty(prototype, 'close', { configurable: true, value(this: HTMLDialogElement) { this.open = false } })
  try {
    await page.get(`${ranking} tbody button`).trigger('click')
    await vi.waitFor(() => expect(page.get('dialog[open]').text()).toContain('2026-11-01 至 2026-11-04'))
    await page.get('dialog button').trigger('click')
    await vi.waitFor(() => expect(page.find('dialog').exists()).toBe(false))
  } finally {
    Reflect.deleteProperty(prototype, 'showModal')
    Reflect.deleteProperty(prototype, 'close')
  }
})

it('CSV 下载使用最近成功结果而不是尚未提交的草稿', async () => {
  const page = await ready(start())
  const createUrl = vi.fn<(blob: Blob) => string>(() => 'blob:overview-test')
  const revokeUrl = vi.fn()
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = createUrl
    static revokeObjectURL = revokeUrl
  })
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  try {
    changeInput(page.get<HTMLInputElement>('input[aria-label="关键词过滤"]').element, 'zzz-no-such-word')
    await page.get('.navigation-report__tools button').trigger('click')
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('overview.csv')
    const csv = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = reject
      reader.readAsText(createUrl.mock.calls[0][0])
    })
    expect(csv).toBe(tableCsv(genOverviewIndex(context).table).replace(/^﻿/, ''))
    expect(revokeUrl).toHaveBeenCalledWith('blob:overview-test')
  } finally {
    vi.unstubAllGlobals()
  }
})
