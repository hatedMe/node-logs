import * as React from 'react'
import type { FunnelStep } from '../../types/modules'

export function StepsPanel({ title, steps, flow = false }: { title: string; steps: FunnelStep[]; flow?: boolean }) {
  return <section className="el-card overview-panel-card" aria-label={title}>
    <h2 className="el-card__header">{title}</h2>
    <div className="el-card__body">{steps.length ? <ol className={flow ? 'flow-track' : 'overview-steps'}>
      {steps.map((step) => <li className={flow ? 'flow-node' : 'funnel-step'} key={step.label}>
        <b>{step.label}</b> <span>{step.display}{flow ? ' 人' : ''}</span> <small>{step.rate}</small>
      </li>)}
    </ol> : <p>暂无路径数据</p>}</div>
  </section>
}
