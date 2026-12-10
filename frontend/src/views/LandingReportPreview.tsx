import * as React from 'react'
import { genOverviewIndex } from '../mocks/reports'
import { OverviewTrend } from './reports/OverviewPanels'

const startDate = '2025-05-12'
const endDate = '2025-05-18'
const demo = genOverviewIndex({ siteId: '16847648', rangePreset: 'custom', startDate, endDate, source: 'all', device: 'all', keyword: '' })

export default function LandingReportPreview() {
  return <section className="landing__preview" aria-label="网站概况预览">
    <div className="landing__preview-top">
      <h2>网站概况</h2>
      <span className="landing__badge">演示数据</span>
    </div>
    <p className="landing__period">{startDate} — {endDate}</p>
    <dl className="landing__metrics">
      {demo.cards.filter(({ key }) => key === 'pv' || key === 'uv').map(({ key, label, value }) =>
        <div key={key}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <OverviewTrend points={demo.trend} metrics={['pv']} title="访问趋势" />
    <div className="landing__sources">
      <h3>主要来源</h3>
      <ul>{demo.rank?.slice(0, 3).map(({ name, share }) => <li key={name}>{name}<strong>{share}%</strong></li>)}</ul>
    </div>
  </section>
}
