import * as React from 'react'
import { NAVIGATION_GROUPS, breadcrumbForPage, hashForPage, pageKeyFromHash } from './types/navigation'
import type { ReportPageKey } from './types/navigation'
import { RANGE_PRESET_OPTIONS } from './types/report'
import type { RangePreset } from './types/report'
import { getPresetRange, isValidRange } from './utils/date'
import { reportPages } from './views/reports/reportPages'
import './styles/admin.scss'

const sites = [{ id: '16847648', name: '演示站点A' }, { id: '5503017', name: '演示站点B' }]
function readRoute() { return pageKeyFromHash(window.location.hash) }
function subscribeRoute(sync: () => void) {
  window.addEventListener('hashchange', sync)
  return () => window.removeEventListener('hashchange', sync)
}

function ReportMenu({ route, mobile, onSelect }: { route: ReportPageKey; mobile?: boolean; onSelect?: () => void }) {
  return <nav className="side-menu" aria-label="报表导航" data-testid={mobile ? 'drawer-menu' : 'side-menu'}>
    {NAVIGATION_GROUPS.map((group) => {
      const links = group.children.map((item) => <a key={item.key} className="nav-link" href={hashForPage(item.key)}
        aria-current={route === item.key ? 'page' : undefined} onClick={onSelect}>{item.label}</a>)
      return group.children.length === 1 ? <div key={group.key}>{links}</div> :
        <details key={group.key} open><summary>{group.label}</summary>{links}</details>
    })}
  </nav>
}

export default function AdminApp() {
  const route = React.useSyncExternalStore(subscribeRoute, readRoute)
  const [siteId, setSiteId] = React.useState(sites[0].id)
  const [rangePreset, setRangePreset] = React.useState<RangePreset>('last7')
  const [dates, setDates] = React.useState(() => getPresetRange('last7'))
  const [draftDates, setDraftDates] = React.useState(dates)
  const menu = React.useRef<HTMLDialogElement>(null)
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [banner, setBanner] = React.useState(true)
  const Page = reportPages[route]

  function changePreset(preset: RangePreset) {
    setRangePreset(preset)
    if (preset === 'custom') return
    const next = getPresetRange(preset)
    setDates(next)
    setDraftDates(next)
  }

  function changeDate(patch: Partial<typeof dates>) {
    const next = { ...draftDates, ...patch }
    setDraftDates(next)
    if (!isValidRange(next.startDate, next.endDate)) return
    setRangePreset('custom')
    setDates(next)
  }

  function closeMenu() { menu.current?.close(); setMenuOpen(false) }

  return <div className="app-layout react-admin">
    {banner && <div className="demo-banner">当前展示的是demo站点数据，如果您想进一步了解分析功能，请查看“售前问题”文档 <button type="button" aria-label="关闭提示" onClick={() => setBanner(false)}>×</button></div>}
    <aside className="app-sidebar" aria-label="产品菜单">
      <div className="sidebar-brand"><span className="brand-mark" aria-hidden="true"><i />百度<span>统计</span></span><span className="brand-copy"><strong>免费版</strong><small>数据统计</small></span></div>
      <ReportMenu route={route} />
    </aside>
    <div className="app-main">
      <header className="app-topbar">
        <button type="button" className="menu-toggle" data-testid="menu-toggle" aria-label="打开菜单" aria-expanded={menuOpen}
          onClick={() => { menu.current?.showModal(); setMenuOpen(true) }}>☰</button>
        <nav className="global-nav" aria-label="全局导航">
          <a className={`global-nav__item${route === 'overview' ? ' is-active' : ''}`} href="#/overview/index">概况</a>
          <a className={`global-nav__item${route !== 'overview' ? ' is-active' : ''}`} href="#/trend/latest">分析</a>
          {['用户管理', '营销管理', '智能运营', '数据管理', '使用设置'].map((label) => <a className="global-nav__item" href="#/overview/index" key={label}>{label}</a>)}
        </nav>
        <nav className="app-crumbs" data-testid="breadcrumb" aria-label="面包屑">{breadcrumbForPage(route).join(' / ')}</nav>
        <div className="topbar-context">
          <select className="site-select" data-testid="site-select" aria-label="当前站点" value={siteId} onChange={(event) => setSiteId(event.target.value)}>
            {sites.map((site) => <option key={site.id} value={site.id}>{site.name}({site.id})</option>)}
          </select>
          <select className="preset-select" data-testid="date-preset" aria-label="日期预设" value={rangePreset} onChange={(event) => changePreset(event.target.value as RangePreset)}>
            {RANGE_PRESET_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <input className="topbar-date" type="date" aria-label="开始日期" value={draftDates.startDate} onChange={(event) => changeDate({ startDate: event.target.value })} />
          <span className="date-sep">至</span>
          <input className="topbar-date" type="date" aria-label="结束日期" value={draftDates.endDate} onChange={(event) => changeDate({ endDate: event.target.value })} />
          {!isValidRange(draftDates.startDate, draftDates.endDate) && <span role="alert">日期范围无效</span>}
          <span className="topbar-icon" title="帮助">?</span><span className="topbar-user">sky蜀朝阳⌄</span>
        </div>
      </header>
      <main className="app-content" data-react-report={route} data-testid={`react-${route}`}>
        <Page key={route} siteId={siteId} rangePreset={rangePreset} {...dates} />
      </main>
    </div>
    <dialog ref={menu} className="admin-menu-dialog" aria-label="产品菜单" onClose={() => setMenuOpen(false)}>
      <button type="button" onClick={closeMenu}>关闭菜单</button>
      <ReportMenu route={route} mobile onSelect={closeMenu} />
    </dialog>
  </div>
}
