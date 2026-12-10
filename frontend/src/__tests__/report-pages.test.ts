import { describe, expect, it } from 'vitest'
import { NAVIGATION_ITEMS, PAGE_KEYS, hashForPage, pageMeta } from '../types/navigation'
import type { ModuleQueryContext } from '../types/modules'
import { genPageClick, genPageFlow, genReportPage } from '../mocks/reports'
import { resetModuleMockScenario, setModuleMockScenario } from '../mocks/modules'
import { advance, get, mountAdmin } from './admin-test-utils'

describe('20 个还原报表页逐一渲染', () => {
  it.each(PAGE_KEYS)('%s：菜单标题、指标条与明细表齐备', async (key) => {
    const app = await mountAdmin(hashForPage(key))
    await advance()
    const root = get(app, `main[data-react-report="${key}"] [data-testid="view-${key}"]`)
    expect(get(root, 'h1').textContent).toBe(pageMeta(key).label)
    get(root, '.navigation-report__metrics article')
    get(root, 'table:not([aria-label="流量趋势数据"]) tbody tr')
  })

  it('菜单 20 个链接全部可路由（key/path 一一映射）', () => {
    expect(PAGE_KEYS).toHaveLength(NAVIGATION_ITEMS.length)
    for (const item of NAVIGATION_ITEMS) {
      expect(hashForPage(item.key)).toBe(`#/${item.path}`)
    }
  })
})

function baseCtx(patch: Partial<ModuleQueryContext> = {}): ModuleQueryContext {
  return {
    siteId: '16847648',
    rangePreset: 'last7',
    startDate: '2026-11-10',
    endDate: '2026-11-16',
    source: 'all',
    device: 'all',
    keyword: '',
    ...patch
  }
}

describe('报表页 mock 形状与确定性', () => {
  it('20 个生成器都返回非空卡片与明细表', () => {
    for (const key of PAGE_KEYS) {
      const d = genReportPage(key, baseCtx())
      expect(d.cards.length, key).toBeGreaterThan(0)
      expect(d.table.columns.length, key).toBeGreaterThan(0)
      expect(d.table.rows.length, key).toBeGreaterThan(0)
      expect(d.trend.length, key).toBeGreaterThan(0)
    }
  })

  it('同条件稳定返回，站点/设备/日期变化时数据变化', () => {
    expect(genReportPage('source-all', baseCtx())).toEqual(genReportPage('source-all', baseCtx()))
    expect(genReportPage('source-all', baseCtx({ siteId: '5503017' }))).not.toEqual(genReportPage('source-all', baseCtx()))
    expect(genReportPage('source-all', baseCtx({ device: 'mobile' }))).not.toEqual(genReportPage('source-all', baseCtx()))
    expect(genReportPage('source-all', baseCtx({ endDate: '2026-11-17' }))).not.toEqual(genReportPage('source-all', baseCtx()))
  })

  it('关键词做真实子串过滤，无命中时返回空行', () => {
    expect(genReportPage('source-searchword', baseCtx({ keyword: '百度' })).table.rows.length).toBeGreaterThan(0)
    expect(genReportPage('source-searchword', baseCtx({ keyword: 'zzz-no-such-word' })).table.rows).toEqual([])
  })

  it('受访页面切换改变点击图与上下游数据', () => {
    expect(genPageClick(baseCtx(), '/index.html')).not.toEqual(genPageClick(baseCtx(), '/price'))
    expect(genPageFlow(baseCtx(), '/index.html')).not.toEqual(genPageFlow(baseCtx(), '/price'))
  })

  it('empty 模式清空卡片/排行/明细行，保留列头与页面选项', () => {
    setModuleMockScenario({ mode: 'empty' })
    const d = genReportPage('visit-pageclick', baseCtx())
    expect(d.cards).toEqual([])
    expect(d.trend).toEqual([])
    expect(d.heat ?? []).toEqual([])
    expect(d.table.rows).toEqual([])
    expect(d.table.columns.length).toBeGreaterThan(0)
    expect((d.pages ?? []).length).toBeGreaterThan(0)
    resetModuleMockScenario()
  })
})
