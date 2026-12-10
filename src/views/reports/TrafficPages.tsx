import * as React from 'react'
import { genTrafficLatest, genTrendTime } from '../../mocks/reports'
import type { MetricKey } from '../../types/report'
import { activeTableOf } from '../../types/reports'
import { OverviewRanking, OverviewSources, OverviewTrend } from './OverviewPanels'
import { ReactReportShell, ReportMetrics } from './ReactReportShell'
import { useReportPage } from './useReportPage'
import type { ReportScope } from './useReportPage'

const latestMetrics: MetricKey[] = ['pv', 'uv']
const timeMetrics: MetricKey[] = ['pv', 'uv', 'visits']

export function TrafficLatestPage(scope: ReportScope) {
  return <TrafficReport scope={scope} latest />
}

export function TrafficTimePage(scope: ReportScope) {
  return <TrafficReport scope={scope} latest={false} />
}

function TrafficReport({ scope, latest }: { scope: ReportScope; latest: boolean }) {
  const page = useReportPage(scope, latest ? genTrafficLatest : genTrendTime)
  const [tab, setTab] = React.useState<'main' | 'secondary'>('main')
  const data = page.result?.data
  const filters = page.result?.filters
  const table = data && activeTableOf(data, tab)
  const key = latest ? 'traffic-latest' : 'traffic-time'
  const title = latest ? '实时访客' : '趋势分析'
  const tabs = latest ? ['实时访客', '今日按小时'] : ['按天', '按小时']
  const tableTitle = latest ? (tab === 'main' ? '实时访客明细' : '今日按小时明细') : (tab === 'main' ? '按天趋势明细' : '按小时趋势明细')
  const trend = <OverviewTrend points={data?.trend ?? []} metrics={latest ? latestMetrics : timeMetrics} title={latest ? '近 7 日趋势' : '流量趋势'} />

  return <ReactReportShell page={page} reportKey={key} title={title}
    description={latest ? '实时查看当前正在访问网站的访客、来源与停留情况。' : '查看访问量随时间的变化趋势，按天/按小时下钻分析流量波动。'}
    filename={`${key}.csv`} table={table} keywordPlaceholder={latest ? '过滤访客' : '过滤日期'}>
    <ReportMetrics cards={data?.cards ?? []} label={latest ? '今日流量' : '核心指标'} />
    {(!page.loading || data) && <>
      {!latest && trend}
      <div className="navigation-report__tabs" role="group" aria-label="数据明细">
        <button type="button" className={tab === 'main' ? 'is-active' : undefined} aria-pressed={tab === 'main'} onClick={() => setTab('main')}>{tabs[0]}</button>
        <button type="button" className={tab === 'secondary' ? 'is-active' : undefined} aria-pressed={tab === 'secondary'} onClick={() => setTab('secondary')}>{tabs[1]}</button>
      </div>
      <OverviewRanking title={tableTitle} detailTitle={latest ? '访客明细' : '趋势明细'} table={table}
        subtitle={filters ? `${filters.startDate} 至 ${filters.endDate}` : ''} />
      {latest && <div className="navigation-report__grid">
        {trend}<OverviewSources title="当前在线页面分布" items={data?.rank ?? []} />
      </div>}
    </>}
  </ReactReportShell>
}
