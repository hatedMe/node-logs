import * as React from 'react'
import { CLICKABLE_PAGES, FLOWABLE_PAGES, genEventTrack, genPageFlow, genVisitLandingPage, genVisitClient, genVisitDistrict, genVisitType, genPageClick, genSubDir, genVisitTopDomain, genVisitTopPage } from '../../mocks/reports'
import type { ModuleQueryContext } from '../../types/modules'
import { OverviewSources, OverviewTrend } from './OverviewPanels'
import { HeatPanel, PagePicker, RegionPanel, StepsPanel } from './SpecialReportPanels'
import { TabbedReport } from './TabbedReport'
import type { ReportScope } from './useReportPage'

export function VisitEventTrackPage(scope: ReportScope) {
  return <TabbedReport scope={scope} reportKey="visit-event-track" title="事件分析"
    description="查看自定义事件的触发次数与用户参与，衡量关键交互效果。" keyword="过滤事件"
    metricLabel="事件指标" fetchData={genEventTrack}
    tabs={["事件明细","事件按天"]} tableTitles={["事件明细","事件按天明细"]} detailTitle="事件明细">
    {(data) => <div className="navigation-report__grid">
      <OverviewTrend title="事件趋势" points={data?.trend ?? []} metrics={['pv', 'uv']} />
      <OverviewSources title="事件 TOP" items={data?.rank ?? []} showValue />
    </div>}
  </TabbedReport>
}

export function VisitFlowPage(scope: ReportScope) {
  const [selected, setSelected] = React.useState(FLOWABLE_PAGES[0])
  const fetchData = React.useCallback((context: ModuleQueryContext) => genPageFlow(context, selected), [selected])
  return <TabbedReport scope={scope} reportKey="visit-flow" title="页面上下游"
    description="分析页面的上游来源与下游去向，还原用户在站内的浏览流转路径。" keyword="过滤页面"
    metricLabel="流转指标" fetchData={fetchData} showSource={false}
    tabs={["上游页面","下游页面"]} tableTitles={["上游页面明细","下游页面明细"]} detailTitle="流转明细"
    tools={<PagePicker selected={selected} onChange={setSelected} options={FLOWABLE_PAGES} />}>
    {(data) => <StepsPanel title="页面流转路径" steps={data?.funnel ?? []} flow />}
  </TabbedReport>
}

export function VisitLandingPagePage(scope: ReportScope) {
  return <TabbedReport scope={scope} reportKey="visit-landingpage" title="入口页面"
    description="查看访客进入网站的第一个页面及其跳出情况，优化落地页。" keyword="过滤入口页面"
    metricLabel="入口指标" fetchData={genVisitLandingPage}
    tableTitles={["入口页面明细"]} detailTitle="入口页面明细">
    {(data) => <div className="navigation-report__grid">
      <OverviewTrend title="入口趋势" points={data?.trend ?? []} metrics={['pv', 'uv']} />
      <OverviewSources title="入口页面 TOP" items={data?.rank ?? []} showValue />
    </div>}
  </TabbedReport>
}

export function VisitorClientPage(scope: ReportScope) {
  return <TabbedReport scope={scope} reportKey="visitor-client" title="系统环境"
    description="查看访客使用的浏览器、操作系统与屏幕环境，指导兼容性与适配。" keyword="过滤浏览器"
    metricLabel="环境指标" fetchData={genVisitClient} showSource={false}
    tabs={["浏览器","操作系统"]} tableTitles={["浏览器明细","操作系统明细"]} detailTitle="系统环境明细">
    {(data) => <div className="navigation-report__grid">
      <OverviewTrend title="访客趋势" points={data?.trend ?? []} metrics={['uv', 'pv']} />
      <OverviewSources title="屏幕分辨率 TOP" items={data?.rank ?? []} showValue />
    </div>}
  </TabbedReport>
}

export function VisitorDistrictPage(scope: ReportScope) {
  return <TabbedReport scope={scope} reportKey="visitor-district" title="地域分布"
    description="查看访客的地域来源分布（按省/按国家），评估不同地区的流量质量与转化。" keyword="过滤地域"
    metricLabel="访客概况" fetchData={genVisitDistrict} showSource={false}
    tabs={["按省","按国家/地区"]} tableTitles={["地域明细","国家/地区明细"]} detailTitle="地域明细">
    {(data) => <div className="navigation-report__grid">
      <RegionPanel rows={data?.geo ?? []} />
      <OverviewSources title="地域 TOP" items={data?.rank ?? []} showValue />
    </div>}
  </TabbedReport>
}

export function VisitorTypePage(scope: ReportScope) {
  return <TabbedReport scope={scope} reportKey="visitor-type" title="新老访客"
    description="对比新访客与老访客的访问行为与转化表现，评估留存与拉新效果。" keyword="过滤来源"
    metricLabel="访客指标" fetchData={genVisitType} showSource={false}
    tabs={["新老访客对比","访客来源对比"]} tableTitles={["新老访客对比明细","访客来源对比明细"]} detailTitle="访客明细">
    {(data) => <div className="navigation-report__grid">
      <OverviewTrend title="访客趋势" points={data?.trend ?? []} metrics={['uv', 'pv']} />
      <OverviewSources title="新老访客构成" items={data?.rank ?? []} />
    </div>}
  </TabbedReport>
}

export function VisitPageClickPage(scope: ReportScope) {
  const [selected, setSelected] = React.useState(CLICKABLE_PAGES[0])
  const fetchData = React.useCallback((context: ModuleQueryContext) => genPageClick(context, selected), [selected])
  return <TabbedReport scope={scope} reportKey="visit-pageclick" title="页面点击图"
    description="查看页面元素的点击分布与热门点击区域，定位用户关注点与交互热点。" keyword="关键词过滤"
    metricLabel="点击概况" fetchData={fetchData} showSource={false}
    tabs={["点击元素明细","点击时段分布"]} tableTitles={["点击元素明细","点击时段分布"]} detailTitle="点击明细"
    tools={<PagePicker selected={selected} onChange={setSelected} options={CLICKABLE_PAGES} />}>
    {(data) => <div className="navigation-report__grid">
      <HeatPanel cells={data?.heat ?? []} />
      <OverviewSources title="热门点击元素" items={data?.rank ?? []} showValue />
    </div>}
  </TabbedReport>
}

export function VisitSubdirPage(scope: ReportScope) {
  return <TabbedReport scope={scope} reportKey="visit-subdir" title="子目录"
    description="按子目录查看访问数据，比较各内容板块的流量与转化。" keyword="过滤子目录"
    metricLabel="子目录指标" fetchData={genSubDir}
    tableTitles={["子目录明细"]} detailTitle="子目录明细">
    {(data) => <div className="navigation-report__grid">
      <OverviewTrend title="子目录趋势" points={data?.trend ?? []} metrics={['pv', 'uv']} />
      <OverviewSources title="子目录占比" items={data?.rank ?? []} />
    </div>}
  </TabbedReport>
}

export function VisitTopDomainPage(scope: ReportScope) {
  return <TabbedReport scope={scope} reportKey="visit-topdomain" title="受访域名"
    description="查看各受访域名的访问表现，比较不同域名的流量贡献。" keyword="过滤域名"
    metricLabel="域名指标" fetchData={genVisitTopDomain}
    tableTitles={["受访域名明细"]} detailTitle="域名明细">
    {(data) => <div className="navigation-report__grid">
      <OverviewTrend title="域名趋势" points={data?.trend ?? []} metrics={['pv', 'uv']} />
      <OverviewSources title="域名构成" items={data?.rank ?? []} />
    </div>}
  </TabbedReport>
}

export function VisitTopPagePage(scope: ReportScope) {
  return <TabbedReport scope={scope} reportKey="visit-toppage" title="受访页面"
    description="查看受访页面的浏览量、停留时长与退出情况，评估页面内容表现。" keyword="过滤页面 URL"
    metricLabel="受访指标" fetchData={genVisitTopPage}
    tabs={["受访页面","页面标题"]} tableTitles={["受访页面明细","页面标题明细"]} detailTitle="受访页面明细">
    {(data) => <div className="navigation-report__grid">
      <OverviewTrend title="受访趋势" points={data?.trend ?? []} metrics={['pv', 'uv']} />
      <OverviewSources title="受访页面 TOP" items={data?.rank ?? []} showValue />
    </div>}
  </TabbedReport>
}
