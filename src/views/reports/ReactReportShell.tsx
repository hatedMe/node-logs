import * as React from 'react'
import { DEVICE_OPTIONS } from '../../types/modules'
import type { StatCard, TableData } from '../../types/modules'
import { RANGE_PRESET_OPTIONS, SOURCE_OPTIONS } from '../../types/report'
import { tableCsv } from '../../utils/csv'
import { getPresetRange } from '../../utils/date'
import { downloadCsv } from '../../utils/export'
import type { useReportPage } from './useReportPage'
import './overview.scss'

function Options<T extends string>({ label, value, options, select }: {
  label: string; value: T; options: Array<{ value: T; label: string }>; select: (value: T) => void
}) {
  return <span className="overview-options" role="group" aria-label={label}>
    {label}：{options.map((option) => <button type="button" key={option.value}
      className={option.value === value ? 'is-selected' : undefined}
      aria-pressed={option.value === value} onClick={() => select(option.value)}>{option.label}</button>)}
  </span>
}

export function ReportMetrics({ cards, label = '核心指标' }: { cards: StatCard[]; label?: string }) {
  return <div className="navigation-report__metrics">
    <div className="metrics-label">{label}</div>
    {cards.map((card) => <article key={card.key}>
      <span>{card.label}</span><strong>{card.value}</strong><small>较上期 {card.change}</small>
    </article>)}
  </div>
}

export function ReactReportShell({ page, reportKey, title, description, filename, table, keywordPlaceholder, showSource = true, showKeyword = true, children }: {
  page: ReturnType<typeof useReportPage>; reportKey: string; title: string; description: string; filename: string;
  table?: TableData; keywordPlaceholder: string; showSource?: boolean; showKeyword?: boolean; children: React.ReactNode
}) {
  const { draft, update, loading, error, validation } = page
  const [exported, setExported] = React.useState<TableData>()
  const canExport = Boolean(table && (page.result?.data.cards.length || table.rows.length))

  function exportCsv() {
    if (!table || !canExport) return
    downloadCsv(tableCsv(table), filename)
    setExported(table)
  }

  return <section className="navigation-report overview-react" data-testid={`view-${reportKey}`}>
    <header className="navigation-report__header">
      <div>
        <span className="navigation-report__eyebrow">百度统计 / DEMO REPORT</span>
        <h1>{title}</h1><p>{description}</p>
      </div>
      <div className="navigation-report__tools"><button type="button" disabled={!canExport} onClick={exportCsv}>⇩ 下载</button></div>
    </header>
    <form className="navigation-report__filters" onSubmit={(event) => { event.preventDefault(); page.submit() }}>
      <Options label="时间" options={RANGE_PRESET_OPTIONS} value={draft.rangePreset} select={(preset) =>
        update(preset === 'custom' ? { rangePreset: preset } : { rangePreset: preset, ...getPresetRange(preset) })} />
      <span className="filter-date">
        <input type="date" aria-label="开始日期" value={draft.startDate} onChange={(event) => update({ startDate: event.target.value, rangePreset: 'custom' })} /> 至{' '}
        <input type="date" aria-label="结束日期" value={draft.endDate} onChange={(event) => update({ endDate: event.target.value, rangePreset: 'custom' })} />
      </span>
      <Options label="设备" options={DEVICE_OPTIONS} value={draft.device} select={(device) => update({ device })} />
      {showSource && <Options label="来源" options={SOURCE_OPTIONS} value={draft.source} select={(source) => update({ source })} />}
      {showKeyword && <label>关键词：<input aria-label="关键词过滤" placeholder={keywordPlaceholder} value={draft.keyword} onChange={(event) => update({ keyword: event.target.value })} /></label>}
      <span>
        <button type="submit" disabled={loading}>查询</button>
        <button type="button" disabled={loading} data-testid={reportKey === 'overview' ? 'overview-reset' : undefined} onClick={page.reset}>重置</button>
        <button type="button" disabled={!canExport} onClick={exportCsv}>导出</button>
      </span>
    </form>
    {validation && <p role="alert">{validation}</p>}
    <div className="navigation-report__notice">
      <strong>您在使用百度统计服务过程中看到搜索词或者关键词，仅能用于站长的SEO或SEM优化，不得用于其他商业用途或者不正当用途。</strong><br />
      数据存储时长默认为1年，如需延长数据保留年限，可发送您的公司名称、联系人姓名及电话号码与我们联系。
    </div>
    {error && <p role="alert">{error} <button type="button" data-testid="retry-btn" onClick={page.retry}>重试</button></p>}
    {loading && <p role="status">加载中…</p>}
    {!loading && exported && exported === table && <p role="status">已导出当前结果</p>}
    <div aria-busy={loading}>{children}</div>
  </section>
}
