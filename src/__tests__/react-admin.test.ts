import { afterEach, expect, it, vi } from 'vitest'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import AdminApp from '../AdminApp'
import { NAVIGATION_ITEMS, hashForPage } from '../types/navigation'
import { resetModuleMockScenario, setModuleMockScenario } from '../mocks/modules'
import { genSourceSearchWord } from '../mocks/reports'
import { tableCsv } from '../utils/csv'
import { getPresetRange } from '../utils/date'

let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined

function navigate(hash: string) {
  window.history.replaceState(null, '', hash)
  window.dispatchEvent(new Event('hashchange'))
}

async function start(hash: string) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  setModuleMockScenario({ delayMs: 1 })
  navigate(hash)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root?.render(createElement(AdminApp)))
  return host
}

afterEach(async () => {
  await act(async () => root?.unmount())
  host?.remove()
  root = undefined
  host = undefined
  resetModuleMockScenario()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

it('生产外壳保留全部报表 URL、标题和活动菜单', async () => {
  const app = await start('#/overview/index')
  for (const item of NAVIGATION_ITEMS) {
    await act(async () => navigate(hashForPage(item.key)))
    expect(app.querySelector('main h1')?.textContent).toBe(item.label)
    expect(app.querySelector('[data-testid="side-menu"] [aria-current="page"]')?.getAttribute('href')).toBe(hashForPage(item.key))
  }
})

it('旧哈希和未知哈希回退时同步面包屑，切页保留站点和日期预设', async () => {
  const app = await start('#/traffic')
  expect(app.querySelector('main h1')?.textContent).toBe('实时访客')
  await act(async () => {
    const site = app.querySelector<HTMLSelectElement>('[data-testid="site-select"]')!
    site.value = '5503017'
    site.dispatchEvent(new Event('change', { bubbles: true }))
    const preset = app.querySelector<HTMLSelectElement>('[data-testid="date-preset"]')!
    preset.value = 'last30'
    preset.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await act(async () => navigate('#/not-exist'))
  expect(app.querySelector('main h1')?.textContent).toBe('网站概况')
  expect(app.querySelector('[data-testid="breadcrumb"]')?.textContent).toContain('网站概况')
  expect(app.querySelector<HTMLSelectElement>('[data-testid="site-select"]')?.value).toBe('5503017')
  expect(app.querySelector('main [aria-label="时间"] button[aria-pressed="true"]')?.textContent).toBe('最近 30 天')
})

it('点击热区可查看强度，关闭后焦点返回触发按钮', async () => {
  const app = await start('#/custom/pageclick')
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)) })
  const trigger = app.querySelector<HTMLButtonElement>('.overview-heat button')
  expect(trigger).not.toBeNull()
  const proto = HTMLDialogElement.prototype
  Object.defineProperties(proto, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false } }
  })
  try {
    await act(async () => trigger?.click())
    const dialog = app.querySelector('main dialog[open]')
    expect(dialog?.textContent).toMatch(/点击强度[\d.]+%/)
    await act(async () => dialog?.querySelector('button')?.click())
    expect(app.querySelector('main dialog[open]')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  } finally {
    Reflect.deleteProperty(proto, 'showModal')
    Reflect.deleteProperty(proto, 'close')
  }
})

it('转化漏斗的比例条按首步归一化', async () => {
  const app = await start('#/trans/overview')
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)) })
  const widths = [...app.querySelectorAll<HTMLElement>('.overview-steps .funnel-bar')].map((bar) => parseFloat(bar.style.width))
  expect(widths).toHaveLength(4)
  expect(widths[0]).toBe(100)
  expect(widths[3]).toBeLessThan(widths[0])
})

it('搜索词副表导出使用已提交条件与完整 CSV', async () => {
  const app = await start('#/source/searchword')
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)) })
  expect(app.querySelector('main table[aria-label="搜索词明细"] tbody tr')).not.toBeNull()
  const tab = [...app.querySelectorAll<HTMLButtonElement>('.navigation-report__tabs button')].find((button) => button.textContent === '竞价搜索词')!
  await act(async () => tab.click())
  expect(app.querySelector('main table[aria-label="竞价搜索词明细"]')).not.toBeNull()
  const makeUrl = vi.fn<(blob: Blob) => string>(() => 'blob:test')
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = makeUrl
    static revokeObjectURL() {}
  })
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  try {
    await act(async () => app.querySelector<HTMLButtonElement>('.navigation-report__tools button')!.click())
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('source-searchword.csv')
    const csv = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = reject
      reader.readAsText(makeUrl.mock.calls[0][0])
    })
    const { secondary } = genSourceSearchWord({ siteId: '16847648', rangePreset: 'last7', ...getPresetRange('last7'), source: 'all', device: 'all', keyword: '' })
    expect(csv).toBe(tableCsv(secondary!).replace(/^﻿/, ''))
  } finally {
    click.mockRestore()
  }
})
