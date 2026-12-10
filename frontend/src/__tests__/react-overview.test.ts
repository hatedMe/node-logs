import { expect, it, vi } from 'vitest'
import { setModuleMockScenario } from '../mocks/modules'
import { genOverviewIndex } from '../mocks/reports'
import { tableCsv } from '../utils/csv'
import { advance, change, click, get, mockDialog, mountAdmin, navigate, submit } from './admin-test-utils'

const ranking = 'table[aria-label="Top10 搜索词"]'
const context = { siteId: '16847648', rangePreset: 'custom', startDate: '2026-11-10', endDate: '2026-11-16', source: 'all', device: 'all', keyword: '' } as const

async function start() {
  const app = await mountAdmin('#/overview/index')
  const startDate = get<HTMLInputElement>(app, '.topbar-context input[aria-label="开始日期"]')
  const endDate = get<HTMLInputElement>(app, '.topbar-context input[aria-label="结束日期"]')
  await change(startDate, context.startDate)
  await change(endDate, context.endDate)
  await advance()
  return { app, page: get(app, 'main'), startDate, endDate }
}

it('切到其他报表后不会恢复已离开页面的挂起查询', async () => {
  const { app, page } = await start()
  expect(get(page, 'h1').textContent).toBe('网站概况')
  expect(page.textContent).toContain('核心指标')
  get(page, `${ranking} tbody tr`)
  get(page, 'table[aria-label="Top10 受访页面"] tbody tr')
  setModuleMockScenario({ delayMs: 80 })
  await submit(page)
  get(page, '[aria-busy="true"]')
  await navigate('#/trend/time')
  await advance(80)
  get(app, '[data-testid="view-traffic-time"] tbody tr')
  expect(app.querySelector('[data-testid="react-overview"]')).toBeNull()
})

it('草稿不改结果，提交无匹配词后清空旧搜索词，重置恢复数据', async () => {
  const { page } = await start()
  const rows = () => page.querySelector(`${ranking} tbody`)?.textContent
  const before = rows()
  await change(get<HTMLInputElement>(page, 'input[aria-label="关键词过滤"]'), 'zzz-no-such-word')
  expect(rows()).toBe(before)
  await submit(page)
  await advance()
  expect(get(page, 'section[aria-label="Top10 搜索词"]').textContent).toContain('暂无明细数据')
  get(page, 'table[aria-label="Top10 受访页面"] tbody tr')
  await click(get(page, '[data-testid="overview-reset"]'))
  await advance()
  expect(rows()).toBe(before)
})

it('无效日期不会覆盖上次结果，也不会随切站提交', async () => {
  const { app, page } = await start()
  const before = get(page, `${ranking} tbody`).textContent
  const input = get<HTMLInputElement>(page, 'input[aria-label="开始日期"]')
  await change(input, '2026-11-20')
  await submit(page)
  expect(get(page, '[role="alert"]').textContent).toContain('日期范围无效')
  expect(get(page, `${ranking} tbody`).textContent).toBe(before)
  await change(get<HTMLSelectElement>(app, '[data-testid="site-select"]'), '5503017')
  await advance()
  const expected = genOverviewIndex({ ...context, siteId: '5503017' })
  expect(get(page, '.navigation-report__metrics article strong').textContent).toBe(expected.cards[0].value)
  expect(get(page, 'table[aria-label="流量趋势数据"] tbody td').textContent).toBe(context.startDate)
  expect(input.value).toBe('2026-11-20')
})

it('失败后可重试，站点和日期连续切换只保留最新结果', async () => {
  const { app, page, startDate, endDate } = await start()
  const before = get(page, `${ranking} tbody`).textContent
  setModuleMockScenario({ mode: 'error' })
  await submit(page)
  await advance()
  await click(get(page, '[data-testid="retry-btn"]'))
  setModuleMockScenario({ mode: 'ok', delayMs: 80 })
  await advance()
  expect(get(page, `${ranking} tbody`).textContent).toBe(before)
  await change(get<HTMLSelectElement>(app, '[data-testid="site-select"]'), '5503017')
  get(page, '[aria-busy="true"]')
  setModuleMockScenario({ delayMs: 1 })
  await change(startDate, '2026-11-01')
  await change(endDate, '2026-11-04')
  const expected = genOverviewIndex({ ...context, siteId: '5503017', startDate: '2026-11-01', endDate: '2026-11-04' })
  await advance(80)
  expect(get(page, '.navigation-report__metrics article strong').textContent).toBe(expected.cards[0].value)
  const restore = mockDialog()
  try {
    await click(get(page, `${ranking} tbody button`))
    expect(get(page, 'dialog[open]').textContent).toContain('2026-11-01 至 2026-11-04')
    await click(get(page, 'dialog button'))
    expect(page.querySelector('dialog')).toBeNull()
  } finally { restore() }
})

it('CSV 下载使用最近成功结果而非未提交的草稿', async () => {
  const { page } = await start()
  const createUrl = vi.fn<(blob: Blob) => string>(() => 'blob:overview-test')
  const revokeUrl = vi.fn()
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = createUrl
    static revokeObjectURL = revokeUrl
  })
  const anchor = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  await change(get<HTMLInputElement>(page, 'input[aria-label="关键词过滤"]'), 'zzz-no-such-word')
  await click(get(page, '.navigation-report__tools button'))
  expect((anchor.mock.contexts[0] as HTMLAnchorElement).download).toBe('overview.csv')
  vi.useRealTimers()
  const csv = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsText(createUrl.mock.calls[0][0])
  })
  expect(csv).toBe(tableCsv(genOverviewIndex(context).table).replace(/^﻿/, ''))
  expect(revokeUrl).toHaveBeenCalledWith('blob:overview-test')
})
