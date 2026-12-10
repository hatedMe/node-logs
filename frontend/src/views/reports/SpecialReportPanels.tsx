import * as React from 'react'
import { formatCellValue } from '../../types/modules'
import type { FunnelStep, HeatCell } from '../../types/modules'
import type { GeoRow } from '../../types/report'

export function PagePicker({ selected, onChange, options }: { selected: string; onChange: (page: string) => void; options: string[] }) {
  return <label>受访页面：<select data-testid="page-picker" aria-label="受访页面" value={selected} onChange={(event) => onChange(event.target.value)}>
    {options.map((option) => <option key={option}>{option}</option>)}
  </select></label>
}

export function HeatPanel({ cells }: { cells: HeatCell[] }) {
  const [selection, setSelection] = React.useState<{ cell: HeatCell; trigger: HTMLButtonElement }>()
  const detail = selection && cells.includes(selection.cell) ? selection : undefined
  const dialog = React.useRef<HTMLDialogElement>(null)

  React.useLayoutEffect(() => {
    const element = dialog.current
    if (!element || !detail) return
    element.showModal()
    return () => { if (element.open) element.close() }
  }, [detail])

  function close() {
    dialog.current?.close()
    detail?.trigger.focus()
    setSelection(undefined)
  }

  return <section className="el-card overview-panel-card" aria-label="页面点击热区">
    <h2 className="el-card__header">页面点击热区</h2>
    {cells.length ? <ul className="overview-heat">{cells.map((cell) => <li key={cell.label}>
      <button type="button" style={{ backgroundColor: `rgba(26,110,255,${cell.intensity * 0.4})` }}
        onClick={(event) => setSelection({ cell, trigger: event.currentTarget })}>
        <span>{cell.label}</span> <b>{cell.display}</b>
      </button>
    </li>)}</ul> : <p>暂无点击数据</p>}
    {detail && <dialog ref={dialog} aria-label={`${detail.cell.label} 点击明细`} onCancel={(event) => { event.preventDefault(); close() }}>
      <h3>{detail.cell.label} 点击明细</h3>
      <dl><dt>区域</dt><dd>{detail.cell.label}</dd><dt>点击次数</dt><dd>{detail.cell.display}</dd>
        <dt>点击强度</dt><dd>{(detail.cell.intensity * 100).toFixed(1)}%</dd></dl>
      <button type="button" onClick={close}>关闭</button>
    </dialog>}
  </section>
}

export function RegionPanel({ rows }: { rows: GeoRow[] }) {
  const [code, setCode] = React.useState('')
  const row = rows.find((item) => item.code === code)
  const dialog = React.useRef<HTMLDialogElement>(null)
  const trigger = React.useRef<HTMLButtonElement>(null)
  React.useLayoutEffect(() => {
    const element = dialog.current
    if (!element || !row) return
    element.showModal()
    return () => { if (element.open) element.close() }
  }, [row])
  function close() {
    dialog.current?.close()
    trigger.current?.focus()
    setCode('')
  }
  const top = [...rows].sort((a, b) => b.values.pv - a.values.pv).slice(0, 8)
  const max = top[0]?.values.pv || 1
  return <section className="el-card overview-panel-card" aria-label="访客地域分布">
    <h2 className="el-card__header">访客地域分布</h2>
    <div className="el-card__body map-placeholder">
      <h3>地域分布地图（占位）</h3>
      <p>共 {rows.length} 个地域，PV 合计 {rows.reduce((sum, item) => sum + item.values.pv, 0)}</p>
      {top.length ? <>
        <svg viewBox="0 0 640 190" className="overview-region-map" role="img" aria-label="地域浏览量示意图">
          {top.map((item, i) => <g key={item.code}>
            <circle cx={65 + i * 72} cy={85} r={Math.sqrt(item.values.pv / max) * 42} fill="#a5caff" stroke="#285da8" />
            <text x={65 + i * 72} y={89} textAnchor="middle">{item.values.pv}</text>
            <text x={65 + i * 72} y={155} textAnchor="middle">{item.name}</text>
          </g>)}
        </svg>
        <div className="map-regions">{top.map((item) => <button type="button" key={item.code} onClick={(event) => {
          trigger.current = event.currentTarget
          setCode(item.code)
        }}>{item.name}</button>)}</div>
      </> : <p>暂无地域数据</p>}
      {row && <dialog ref={dialog} aria-label={`${row.name} 访客明细`} onCancel={(event) => { event.preventDefault(); close() }}>
        <h3>{row.name} 访客明细</h3>
        <dl>
          <dt>地域</dt><dd>{row.name}</dd>
          <dt>访客数(UV)</dt><dd>{row.values.uv}</dd>
          <dt>浏览量(PV)</dt><dd>{row.values.pv}</dd>
          <dt>跳出率</dt><dd>{formatCellValue('percent', row.values.bounceRate)}</dd>
          <dt>平均停留时长</dt><dd>{formatCellValue('duration', row.values.avgDuration)}</dd>
          <dt>转化率</dt><dd>{formatCellValue('percent', row.values.conversionRate)}</dd>
        </dl>
        <button type="button" onClick={close}>关闭</button>
      </dialog>}
    </div>
  </section>
}

export function StepsPanel({ title, steps, flow = false }: { title: string; steps: FunnelStep[]; flow?: boolean }) {
  return <section className="el-card overview-panel-card" aria-label={title}>
    <h2 className="el-card__header">{title}</h2>
    <div className="el-card__body">{steps.length ? <ol className={flow ? 'flow-track' : 'overview-steps'}>
      {steps.map((step) => <li className={flow ? 'flow-node' : 'funnel-step'} key={step.label}>
        <b>{step.label}</b> <span>{step.display}{flow ? ' 人' : ''}</span> <small>{step.rate}</small>
        {!flow && <div className="funnel-bar" aria-hidden="true" style={{ width: `${Math.min(100, step.value / (steps[0].value || 1) * 100)}%` }} />}
      </li>)}
    </ol> : <p>暂无路径数据</p>}</div>
  </section>
}
