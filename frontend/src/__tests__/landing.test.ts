import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../App'
import { genOverviewIndex } from '../mocks/reports'

let root: ReturnType<typeof createRoot> | undefined
let host: HTMLDivElement | undefined

function setHash(hash: string) {
  window.history.replaceState(null, '', `/${hash}`)
  window.dispatchEvent(new Event('hashchange'))
}

async function mount(hash = '') {
  setHash(hash)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root?.render(createElement(App)))
  return host
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
})

afterEach(async () => {
  await act(async () => root?.unmount())
  host?.remove()
  window.history.replaceState(null, '', '/')
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('根路径展示产品首页，区分演示数据与真实数据', async () => {
  const host = await mount()
  expect(host.querySelector('h1')?.textContent).toBe('看清每一次访问')
  expect(host.querySelector('main')?.textContent).toContain('演示数据')
  expect(host.querySelector('form')).toBeNull()
})

it('首屏展示同一演示查询的指标、趋势与主要来源', async () => {
  const preview = (await mount()).querySelector('[aria-label="网站概况预览"]')
  expect(preview).not.toBeNull()
  const data = genOverviewIndex({ siteId: '16847648', rangePreset: 'custom', startDate: '2025-05-12', endDate: '2025-05-18', source: 'all', device: 'all', keyword: '' })
  expect(preview?.textContent).toContain('演示数据')
  for (const card of data.cards.slice(0, 2)) expect(preview?.textContent).toContain(card.value)
  for (const source of data.rank?.slice(0, 3) ?? []) expect(preview?.textContent).toContain(`${source.share}%`)
  const details = preview?.querySelector('details')
  expect(details?.open).toBe(false)
  await act(async () => details?.querySelector('summary')?.click())
  expect(details?.open).toBe(true)
  const rows = details?.querySelectorAll('tbody tr')
  expect(rows).toHaveLength(7)
  expect(rows?.[0].textContent).toContain('2025-05-12')
  expect(rows?.[6].textContent).toContain('2025-05-18')
})

it.each([
  ['#/source/all', 'source-all'],
  ['#/visit/toppage', 'visit-toppage'],
  ['#/visit/client', 'visitor-client']
])('分析场景提供直达链接 %s', async (hash, page) => {
  const host = await mount()
  const link = host.querySelector<HTMLAnchorElement>(`#capabilities a[href="${hash}"]`)
  expect(link).not.toBeNull()
  await act(async () => setHash(link!.hash))
  expect(host.querySelector(`[data-react-report="${page}"]`)).not.toBeNull()
})

it.each(['capabilities', 'integration'])('首页区块 #%s 直达和切换均保留首页', async (id) => {
  const host = await mount(`#${id}`)
  expect(host.querySelector(`#${id}`)).not.toBeNull()
  await act(async () => setHash(id === 'capabilities' ? '#integration' : '#capabilities'))
  expect(host.querySelector('[data-react-report]')).toBeNull()
})

it('从首页进入概况后可返回首页', async () => {
  const host = await mount()
  const link = host.querySelector('main a[href="#/overview/index"]')
  expect(link?.textContent).toContain('体验演示')
  await act(async () => setHash(link!.getAttribute('href')!))
  expect(host.querySelector('[data-react-report="overview"]')).not.toBeNull()
  await act(async () => setHash(''))
  expect(host.querySelector('h1')?.textContent).toBe('看清每一次访问')
})

it('从接入区打开演示时从报表顶部开始', async () => {
  const host = await mount('#integration')
  vi.stubGlobal('scrollY', 74)
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const link = host.querySelector<HTMLAnchorElement>('#integration a[href="#/overview/index"]')!
  try {
    await act(async () => setHash(link.hash))
    expect(host.querySelector('[data-react-report="overview"]')).not.toBeNull()
    expect(scroll).toHaveBeenCalledWith(0, 0)
  } finally {
    scroll.mockRestore()
  }
})

it.each([
  ['#/visit/client', 'visitor-client'],
  ['#/source', 'source-all'],
  ['#/unknown', 'overview']
])('保留报表链接 %s', async (hash, page) => {
  const host = await mount(hash)
  expect(host.querySelector(`[data-react-report="${page}"]`)).not.toBeNull()
})
