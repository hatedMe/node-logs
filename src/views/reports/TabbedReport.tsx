import * as React from 'react'
import type { ModuleQueryContext } from '../../types/modules'
import { activeTableOf } from '../../types/reports'
import type { ReportPageData } from '../../types/reports'
import { OverviewRanking } from './OverviewPanels'
import { ReactReportShell, ReportMetrics } from './ReactReportShell'
import { useReportPage } from './useReportPage'
import type { ReportScope } from './useReportPage'

export function TabbedReport({ scope, reportKey, title, description, keyword, metricLabel, fetchData, tabs, tableTitles, detailTitle, children, tools, showSource, showKeyword }: {
  scope: ReportScope; reportKey: string; title: string; description: string; keyword: string; metricLabel: string
  fetchData: (context: ModuleQueryContext) => ReportPageData; tabs?: [string, string]; tableTitles: [string, string?]
  detailTitle: string; children: (data: ReportPageData | undefined) => React.ReactNode; tools?: React.ReactNode
  showSource?: boolean; showKeyword?: boolean
}) {
  const page = useReportPage(scope, fetchData)
  const [tab, setTab] = React.useState<'main' | 'secondary'>('main')
  const { data, filters } = page.result ?? {}
  const table = data && activeTableOf(data, tab)
  return <ReactReportShell page={page} reportKey={reportKey} title={title} description={description}
    filename={`${reportKey}.csv`} table={table} keywordPlaceholder={keyword} showSource={showSource} showKeyword={showKeyword}>
    <ReportMetrics cards={data?.cards ?? []} label={metricLabel} />
    {tools}
    {(!page.loading || data) && <>
      {children(data)}
      {tabs && <div className="navigation-report__tabs" role="group" aria-label="数据明细">
        <button type="button" className={tab === 'main' ? 'is-active' : undefined} aria-pressed={tab === 'main'} onClick={() => setTab('main')}>{tabs[0]}</button>
        <button type="button" className={tab === 'secondary' ? 'is-active' : undefined} aria-pressed={tab === 'secondary'} onClick={() => setTab('secondary')}>{tabs[1]}</button>
      </div>}
      <OverviewRanking title={tab === 'secondary' ? tableTitles[1] ?? tableTitles[0] : tableTitles[0]}
        detailTitle={detailTitle} table={table} subtitle={filters ? `${filters.startDate} 至 ${filters.endDate}` : ''} />
    </>}
  </ReactReportShell>
}
