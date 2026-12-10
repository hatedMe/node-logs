import * as React from 'react'
import { formatCellValue } from '../../types/modules'
import type { RankItem, TableData, TableRow } from '../../types/modules'
import { formatMetricValue, METRIC_LABELS } from '../../types/report'
import type { MetricKey, TrendPoint } from '../../types/report'

const TONES = [
  { color: '#285da8', dash: undefined },
  { color: '#a04014', dash: '8 4' },
  { color: '#10865a', dash: '2 4' }
]
const SERIES_KEYS: MetricKey[] = ['pv', 'uv', 'ip']

export function OverviewTrend({ points, metrics = ['pv', 'uv', 'ip'], title = '流量趋势' }: { points: TrendPoint[]; metrics?: MetricKey[]; title?: string }) {
  const SERIES = metrics.map((key, index) => ({ key, ...TONES[SERIES_KEYS.includes(key) ? SERIES_KEYS.indexOf(key) : index % TONES.length] }))
  const [hidden, setHidden] = React.useState<MetricKey[]>([])
  const [activeDate, setActiveDate] = React.useState('')
  const active = points.find((point) => point.date === activeDate)
  const visible = SERIES.filter(({ key }) => !hidden.includes(key))
  const x = (i: number) => points.length === 1 ? 320 : 46 + i * 570 / (points.length - 1)
  const labelStep = Math.max(1, Math.ceil(points.length / 6))

  return <section className="el-card overview-panel-card" aria-label={title}>
    <h2 className="el-card__header">{title}</h2>
    <div className="el-card__body">
      {points.length === 0 ? <p>暂无趋势数据</p> : <>
        <div className="overview-chart-legend">
          {SERIES.map(({ key, color, dash }) => <button type="button" key={key} aria-pressed={!hidden.includes(key)}
            onClick={() => setHidden((current) => current.includes(key) ? current.filter((metric) => metric !== key) : [...current, key])}>
            <svg viewBox="0 0 22 8" aria-hidden="true"><path d="M0 4H22" stroke={color} strokeWidth="2" strokeDasharray={dash} /></svg>
            {METRIC_LABELS[key]}
          </button>)}
        </div>
        <p>各指标按自身峰值归一化（%）</p>
        {visible.length > 0 ? <>
          <svg className="overview-trend" viewBox="0 0 640 228" aria-label="流量趋势图">
            {[0, 25, 50, 75, 100].map((pct) => <g key={pct}>
              <line x1="46" x2="616" y1={190 - 1.6 * pct} y2={190 - 1.6 * pct} />
              <text x="40" y={194 - 1.6 * pct} textAnchor="end">{pct}%</text>
            </g>)}
            {visible.map(({ key, color, dash }) => {
              const peak = Math.max(1, ...points.map((point) => point.values[key]))
              const y = (point: TrendPoint) => 190 - 160 * point.values[key] / peak
              return points.length === 1 ? <circle key={key} cx={x(0)} cy={y(points[0])} r="4" fill={color} /> :
                <polyline key={key} fill="none" stroke={color} strokeWidth="2" strokeDasharray={dash}
                  points={points.map((point, i) => `${x(i)},${y(point)}`).join(' ')} />
            })}
            {points.map((point, i) => i % labelStep === 0 &&
              <text key={point.date} x={x(i)} y="213" textAnchor="middle">{point.date.slice(5)}</text>)}
            {active && <line className="overview-crosshair" x1={x(points.indexOf(active))} x2={x(points.indexOf(active))} y1="30" y2="190" />}
            {points.map((point, i) => {
              const left = i === 0 ? 46 : (x(i - 1) + x(i)) / 2
              const right = i === points.length - 1 ? 616 : (x(i) + x(i + 1)) / 2
              return <rect key={point.date} x={left} width={right - left} y="24" height="170" fill="transparent" tabIndex={0}
                aria-label={point.date} onMouseEnter={() => setActiveDate(point.date)} onMouseLeave={() => setActiveDate('')}
                onFocus={() => setActiveDate(point.date)} onBlur={() => setActiveDate('')} />
            })}
          </svg>
          {active && <p role="status">{active.date}　{visible.map(({ key }) => `${METRIC_LABELS[key]}：${formatMetricValue(key, active.values[key])}`).join('　')}</p>}
        </> : <p>暂无选中的指标</p>}
        <details><summary>查看趋势数据</summary>
          <div className="overview-table-scroll"><table aria-label="流量趋势数据"><thead><tr><th>日期</th>
            {SERIES.map(({ key }) => <th key={key}>{METRIC_LABELS[key]}</th>)}</tr></thead>
            <tbody>{points.map((point) => <tr key={point.date}><td>{point.date}</td>
              {SERIES.map(({ key }) => <td key={key}>{formatMetricValue(key, point.values[key])}</td>)}</tr>)}</tbody></table></div>
        </details>
      </>}
    </div>
  </section>
}

export function OverviewSources({ items, title = '来源构成', showValue = false }: { items: RankItem[]; title?: string; showValue?: boolean }) {
  return <section className="el-card overview-panel-card" aria-label={title}>
    <h2 className="el-card__header">{title}</h2>
    <div className="el-card__body">
      {items.length === 0 ? <p>暂无构成数据</p> : <ul className="overview-sources">
        {items.map((item) => <li key={item.name}>
          <span>{item.name}</span><meter min={0} max={100} value={item.share} aria-label={`${item.name}占比`} /><b>{showValue ? item.display : `${item.share}%`}</b>
        </li>)}
      </ul>}
    </div>
  </section>
}

export function OverviewRanking({ title, detailTitle, table, subtitle }: {
  title: string; detailTitle: string; table?: TableData; subtitle: string
}) {
  const [sort, setSort] = React.useState<{ prop: string; direction: 1 | -1 }>()
  const [detail, setDetail] = React.useState<TableRow | null>(null)
  const dialog = React.useRef<HTMLDialogElement>(null)
  const detailTrigger = React.useRef<HTMLButtonElement | null>(null)

  function closeDetail() {
    dialog.current?.close()
    detailTrigger.current?.focus()
    setDetail(null)
  }

  React.useLayoutEffect(() => {
    const element = dialog.current
    if (!element || !detail) return
    element.showModal()
    return () => { if (element.open) element.close() }
  }, [detail])
  const [page, setPage] = React.useState(0)
  const [previousTable, setPreviousTable] = React.useState(table)
  if (table !== previousTable) {
    setPreviousTable(table)
    setPage(0)
    setDetail(null)
    if (sort && !table?.columns.some((column) => column.prop === sort.prop && column.sortable !== false)) setSort(undefined)
  }
  const columns = table?.columns ?? []
  const rows = table?.rows ?? []
  const sorted = sort ? [...rows].sort((a, b) => {
    const left = a[sort.prop]
    const right = b[sort.prop]
    return sort.direction * (typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right), 'zh'))
  }) : rows
  const main = columns[0]?.prop

  function changeSort(prop: string) {
    setSort((current) => current?.prop !== prop ? { prop, direction: 1 } :
      current.direction === 1 ? { prop, direction: -1 } : undefined)
    setPage(0)
  }

  return <section className="el-card overview-panel-card" aria-label={title}>
    <h2 className="el-card__header">{title}</h2>
    <div className="el-card__body">
      {rows.length === 0 ? <p>暂无明细数据</p> : <>
        <div className="overview-table-scroll"><table aria-label={title}><thead><tr>{columns.map((column) =>
          <th key={column.prop} scope="col" aria-sort={sort?.prop === column.prop ? (sort.direction === 1 ? 'ascending' : 'descending') : undefined}>
            {column.sortable === false ? column.label : <button type="button" onClick={() => changeSort(column.prop)}>{column.label} ↕</button>}
          </th>)}</tr></thead>
          <tbody>{sorted.slice(page * 10, (page + 1) * 10).map((row) => <tr key={row[main]} onClick={(event) => {
            detailTrigger.current = event.currentTarget.querySelector('button')
            setDetail(row)
          }}>
            {columns.map((column) => <td key={column.prop} style={{ textAlign: column.align }}>
              {column.prop === main ? <button type="button">{formatCellValue(column.format, row[column.prop])}</button> : formatCellValue(column.format, row[column.prop])}
            </td>)}
          </tr>)}</tbody></table></div>
        {rows.length > 10 && <div className="overview-pagination">
          <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>上一页</button>
          <span>{page + 1} / {Math.ceil(rows.length / 10)}</span>
          <button type="button" disabled={(page + 1) * 10 >= rows.length} onClick={() => setPage(page + 1)}>下一页</button>
        </div>}
      </>}
      {detail && <dialog ref={dialog} aria-label={detailTitle} onCancel={(event) => { event.preventDefault(); closeDetail() }}>
        <h3>{detail[main]} {detailTitle}</h3><p>{subtitle}</p>
        <dl>{columns.map((column) => <React.Fragment key={column.prop}>
          <dt>{column.label}</dt><dd>{formatCellValue(column.format, detail[column.prop])}</dd>
        </React.Fragment>)}</dl>
        <button type="button" onClick={closeDetail}>关闭</button>
      </dialog>}
    </div>
  </section>
}
