import * as React from 'react'
import { getModuleMockDelay, getModuleMockMode, MODULE_MOCK_ERROR_MESSAGE } from '../../mocks/modules'
import { genOverviewIndex } from '../../mocks/reports'
import { DEVICE_OPTIONS } from '../../types/modules'
import type { ModuleFilters } from '../../types/modules'
import { RANGE_PRESET_OPTIONS, SOURCE_OPTIONS } from '../../types/report'
import type { ReportPageData } from '../../types/reports'
import { tableCsv } from '../../utils/csv'
import { getPresetRange, isValidRange } from '../../utils/date'
import { downloadCsv } from '../../utils/export'
import { OverviewRanking, OverviewSources, OverviewTrend } from './OverviewPanels'
import './overview.scss'

type OverviewProps = Pick<ModuleFilters, 'rangePreset' | 'startDate' | 'endDate'> & { siteId: string }

function defaults({ rangePreset, startDate, endDate }: OverviewProps): ModuleFilters {
  return { rangePreset, startDate, endDate, source: 'all', device: 'all', keyword: '' }
}

function Options<T extends string>({ label, value, options, select }: {
  label: string; value: T; options: Array<{ value: T; label: string }>; select: (value: T) => void
}) {
  return <span className="overview-options" role="group" aria-label={label}>
    {label}：{options.map((option) => <button type="button" key={option.value}
      className={option.value === value ? 'is-selected' : undefined}
      aria-pressed={option.value === value} onClick={() => select(option.value)}>{option.label}</button>)}
  </span>
}

export default function OverviewIndexPage(global: OverviewProps) {
  const { siteId, rangePreset, startDate, endDate } = global
  const [previousGlobal, setPreviousGlobal] = React.useState(global)
  const [draft, setDraft] = React.useState(() => defaults(global))
  const [request, setRequest] = React.useState(() => ({ filters: draft, siteId }))
  const [result, setResult] = React.useState<{ data: ReportPageData; filters: ModuleFilters; id: number } | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState('')
  const [validation, setValidation] = React.useState('')
  const [exported, setExported] = React.useState(false)

  function query(filters: ModuleFilters) {
    setRequest({ filters, siteId })
    setLoading(true)
    setError('')
    setExported(false)
  }

  const datesChanged = rangePreset !== previousGlobal.rangePreset || startDate !== previousGlobal.startDate || endDate !== previousGlobal.endDate
  if (datesChanged || siteId !== previousGlobal.siteId) {
    const dates = { rangePreset, startDate, endDate }
    const next = datesChanged ? { ...request.filters, ...dates } : request.filters
    setPreviousGlobal(global)
    if (datesChanged) {
      setDraft({ ...draft, ...dates })
      setValidation('')
    }
    query(next)
  }

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        if (getModuleMockMode() === 'error') throw new Error(MODULE_MOCK_ERROR_MESSAGE)
        const data = genOverviewIndex({ ...request.filters, siteId: request.siteId })
        setResult((previous) => ({ data, filters: request.filters, id: (previous?.id ?? 0) + 1 }))
      } catch (e) {
        setResult(null)
        setError(e instanceof Error ? e.message : MODULE_MOCK_ERROR_MESSAGE)
      } finally {
        setLoading(false)
      }
    }, getModuleMockDelay())
    return () => window.clearTimeout(timer)
  }, [request])

  function update(patch: Partial<ModuleFilters>) {
    setDraft((current) => ({ ...current, ...patch }))
    setValidation('')
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!isValidRange(draft.startDate, draft.endDate)) {
      setValidation('日期范围无效：结束日期不得早于开始日期')
      return
    }
    query(draft)
  }

  function reset() {
    const next = defaults(global)
    setDraft(next)
    setValidation('')
    query(next)
  }

  const data = result?.data
  const canExport = Boolean(data && (data.cards.length || data.table.rows.length))
  function exportCsv() {
    if (!data || !canExport) return
    downloadCsv(tableCsv(data.table), 'overview.csv')
    setExported(true)
  }

  const subtitle = result ? `${result.filters.startDate} 至 ${result.filters.endDate}` : ''
  return <section className="navigation-report overview-react" data-testid="view-overview">
    <header className="navigation-report__header">
      <div>
        <span className="navigation-report__eyebrow">百度统计 / DEMO REPORT</span>
        <h1>网站概况</h1>
        <p>汇总网站整体流量、来源构成与 TOP 榜单，快速把握运营概况。</p>
      </div>
      <div className="navigation-report__tools"><button type="button" disabled={!canExport} onClick={exportCsv}>⇩ 下载</button></div>
    </header>
    <form className="navigation-report__filters" onSubmit={submit}>
      <Options label="时间" options={RANGE_PRESET_OPTIONS} value={draft.rangePreset} select={(preset) =>
        update(preset === 'custom' ? { rangePreset: preset } : { rangePreset: preset, ...getPresetRange(preset) })} />
      <span className="filter-date">
        <input type="date" aria-label="开始日期" value={draft.startDate} onChange={(event) => update({ startDate: event.target.value, rangePreset: 'custom' })} /> 至{' '}
        <input type="date" aria-label="结束日期" value={draft.endDate} onChange={(event) => update({ endDate: event.target.value, rangePreset: 'custom' })} />
      </span>
      <Options label="设备" options={DEVICE_OPTIONS} value={draft.device} select={(device) => update({ device })} />
      <Options label="来源" options={SOURCE_OPTIONS} value={draft.source} select={(source) => update({ source })} />
      <label>关键词：<input aria-label="关键词过滤" placeholder="过滤搜索词" value={draft.keyword} onChange={(event) => update({ keyword: event.target.value })} /></label>
      <span>
        <button type="submit" disabled={loading}>查询</button>
        <button type="button" disabled={loading} data-testid="overview-reset" onClick={reset}>重置</button>
        <button type="button" disabled={!canExport} onClick={exportCsv}>导出</button>
      </span>
    </form>
    {validation && <p role="alert">{validation}</p>}
    <div className="navigation-report__notice">
      <strong>您在使用百度统计服务过程中看到搜索词或者关键词，仅能用于站长的SEO或SEM优化，不得用于其他商业用途或者不正当用途。</strong><br />
      数据存储时长默认为1年，如需延长数据保留年限，可发送您的公司名称、联系人姓名及电话号码与我们联系。
    </div>
    {error && <p role="alert">{error} <button type="button" data-testid="retry-btn" onClick={() => query(request.filters)}>重试</button></p>}
    {loading && <p role="status">加载中…</p>}
    {exported && <p role="status">已导出当前结果</p>}
    <div aria-busy={loading}>
      <div className="navigation-report__metrics">
        <div className="metrics-label">核心指标</div>
        {data?.cards.map((card) => <article key={card.key}>
          <span>{card.label}</span><strong>{card.value}</strong><small>较上期 {card.change}</small>
        </article>)}
      </div>
      {(!loading || data) && <>
        <div className="navigation-report__grid">
          <OverviewTrend points={data?.trend ?? []} />
          <OverviewSources items={data?.rank ?? []} />
        </div>
        <div className="navigation-report__grid" key={result?.id}>
          <OverviewRanking title="Top10 搜索词" detailTitle="搜索词明细" table={data?.table} subtitle={subtitle} />
          <OverviewRanking title="Top10 受访页面" detailTitle="受访页面明细" table={data?.secondary} subtitle={subtitle} />
        </div>
      </>}
    </div>
  </section>
}
