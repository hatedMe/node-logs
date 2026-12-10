import * as React from 'react'
import { genTransOverview, genConversionPath, genSourceAll, genSourceEngine, genSourceInner, genSourceLink, genSourceSearchWord } from '../../mocks/reports'
import { OverviewSources, OverviewTrend } from './OverviewPanels'
import { StepsPanel } from './SpecialReportPanels'
import { TabbedReport } from './TabbedReport'
import type { ReportScope } from './useReportPage'

export function ConversionOverviewPage(scope: ReportScope) {
  return <TabbedReport scope={scope} reportKey="conversion-overview" title="转化概况"
    description="查看网站目标的转化次数、转化率与收益，评估各转化目标的达成效果。" keyword="过滤转化目标"
    metricLabel="转化指标" fetchData={genTransOverview} showSource={false}
    tabs={["转化目标","转化来源"]} tableTitles={["转化目标明细","转化来源明细"]} detailTitle="转化明细">
    {(data) => <div className="navigation-report__grid">
      <StepsPanel title="转化漏斗" steps={data?.funnel ?? []} />
      <OverviewSources title="转化目标占比" items={data?.rank ?? []} />
    </div>}
  </TabbedReport>
}

export function ConversionPathPage(scope: ReportScope) {
  return <TabbedReport scope={scope} reportKey="conversion-path" title="转化路径"
    description="查看用户从访问到完成转化的路径与各步骤流失，定位转化瓶颈。" keyword="过滤路径"
    metricLabel="路径指标" fetchData={genConversionPath} showSource={false}
    tabs={["转化路径","步骤流失"]} tableTitles={["转化路径明细","步骤流失明细"]} detailTitle="路径明细">
    {(data) => <StepsPanel title="转化路径漏斗" steps={data?.funnel ?? []} />}
  </TabbedReport>
}

export function SourceAllPage(scope: ReportScope) {
  return <TabbedReport scope={scope} reportKey="source-all" title="全部来源"
    description="按来源类型/来源网站查看流量构成，评估各渠道的引流质量。" keyword="过滤来源"
    metricLabel="来源指标" fetchData={genSourceAll}
    tabs={["来源类型","来源网站"]} tableTitles={["来源类型明细","来源网站明细"]} detailTitle="来源明细">
    {(data) => <div className="navigation-report__grid">
      <OverviewTrend title="来源流量趋势" points={data?.trend ?? []} metrics={['pv', 'uv']} />
      <OverviewSources title="来源构成" items={data?.rank ?? []} />
    </div>}
  </TabbedReport>
}

export function SourceEnginePage(scope: ReportScope) {
  return <TabbedReport scope={scope} reportKey="source-engine" title="搜索引擎"
    description="查看各搜索引擎带来的流量与转化，比较搜索渠道效果。" keyword="过滤搜索引擎"
    metricLabel="搜索指标" fetchData={genSourceEngine}
    tabs={["搜索引擎","搜索词"]} tableTitles={["搜索引擎明细","搜索词明细"]} detailTitle="搜索引擎明细">
    {(data) => <div className="navigation-report__grid">
      <OverviewTrend title="搜索流量趋势" points={data?.trend ?? []} metrics={['pv', 'uv']} />
      <OverviewSources title="搜索引擎占比" items={data?.rank ?? []} />
    </div>}
  </TabbedReport>
}

export function SourceInnerPage(scope: ReportScope) {
  return <TabbedReport scope={scope} reportKey="source-inner" title="站内来源"
    description="查看站内页面之间的导入流转，分析页面间的相互引流。" keyword="过滤来源页面"
    metricLabel="站内指标" fetchData={genSourceInner}
    tabs={["来源页面","受访页面"]} tableTitles={["来源页面明细","受访页面明细"]} detailTitle="站内来源明细">
    {(data) => <div className="navigation-report__grid">
      <OverviewTrend title="站内来源趋势" points={data?.trend ?? []} metrics={['pv', 'uv']} />
      <OverviewSources title="站内来源 TOP" items={data?.rank ?? []} showValue />
    </div>}
  </TabbedReport>
}

export function SourceLinkPage(scope: ReportScope) {
  return <TabbedReport scope={scope} reportKey="source-link" title="外部链接"
    description="查看外部网站链接带来的访问与转化，评估外链引流效果。" keyword="过滤外部链接"
    metricLabel="外链指标" fetchData={genSourceLink}
    tabs={["外部链接","链接域名"]} tableTitles={["外部链接明细","链接域名明细"]} detailTitle="外链明细">
    {(data) => <div className="navigation-report__grid">
      <OverviewTrend title="外链流量趋势" points={data?.trend ?? []} metrics={['pv', 'uv']} />
      <OverviewSources title="外部链接 TOP" items={data?.rank ?? []} showValue />
    </div>}
  </TabbedReport>
}

export function SourceSearchWordPage(scope: ReportScope) {
  return <TabbedReport scope={scope} reportKey="source-searchword" title="搜索词"
    description="查看通过搜索引擎到达网站的搜索关键词，评估 SEO/SEM 引流效果与关键词转化。" keyword="过滤搜索词"
    metricLabel="核心指标" fetchData={genSourceSearchWord}
    tabs={["自然搜索词","竞价搜索词"]} tableTitles={["搜索词明细","竞价搜索词明细"]} detailTitle="搜索词明细">
    {(data) => <div className="navigation-report__grid">
      <OverviewTrend title="趋势图：搜索词流量⌄" points={data?.trend ?? []} metrics={['pv', 'uv']} />
      <OverviewSources title="TOP 搜索词" items={data?.rank ?? []} showValue />
    </div>}
  </TabbedReport>
}
