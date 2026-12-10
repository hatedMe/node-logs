import * as React from 'react'
import { genOverviewIndex } from '../../mocks/reports'
import { OverviewRanking, OverviewSources, OverviewTrend } from './OverviewPanels'
import { ReactReportShell, ReportMetrics } from './ReactReportShell'
import { useReportPage } from './useReportPage'
import type { ReportScope } from './useReportPage'

export default function OverviewIndexPage(scope: ReportScope) {
  const page = useReportPage(scope, genOverviewIndex)
  const data = page.result?.data
  const filters = page.result?.filters
  const subtitle = filters ? `${filters.startDate} 至 ${filters.endDate}` : ''
  return <ReactReportShell page={page} reportKey="overview" title="网站概况"
    description="汇总网站整体流量、来源构成与 TOP 榜单，快速把握运营概况。"
    filename="overview.csv" table={data?.table} keywordPlaceholder="过滤搜索词">
    <ReportMetrics cards={data?.cards ?? []} />
    {(!page.loading || data) && <>
      <div className="navigation-report__grid">
        <OverviewTrend points={data?.trend ?? []} />
        <OverviewSources items={data?.rank ?? []} />
      </div>
      <div className="navigation-report__grid">
        <OverviewRanking title="Top10 搜索词" detailTitle="搜索词明细" table={data?.table} subtitle={subtitle} />
        <OverviewRanking title="Top10 受访页面" detailTitle="受访页面明细" table={data?.secondary} subtitle={subtitle} />
      </div>
    </>}
  </ReactReportShell>
}
