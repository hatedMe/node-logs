import * as React from 'react'
import { hashForPage } from '../types/navigation'
import type { ReportPageKey } from '../types/navigation'
import LandingReportPreview from './LandingReportPreview'
import '../styles/landing.scss'

const demoHref = hashForPage('overview')

const capabilities: { title: string; detail: string; link: string; page: ReportPageKey; icon: string }[] = [
  { title: '流量从哪里来？', detail: '对比搜索引擎、直接访问和外部链接带来的流量，找出主要获客渠道。', link: '查看全部来源', page: 'source-all', icon: 'M3 5h6v4H3zM3 15h6v4H3zM15 10h6v4h-6zM9 7h3v10H9M12 12h3' },
  { title: '哪些页面最受关注？', detail: '按浏览量和独立访客查看页面排行，了解哪些内容获得了更多访问。', link: '查看受访页面', page: 'visit-toppage', icon: 'M5 3h14v18H5zM8 7h8M8 11h8M8 15h5' },
  { title: '访客用什么设备？', detail: '按浏览器、操作系统和设备类型查看访问分布，确定优先适配的环境。', link: '查看系统环境', page: 'visitor-client', icon: 'M3 5h13v10H3zM6 19h7M9.5 15v4M18 9h3v10h-3z' }
]

export default function LandingPage() {
  React.useEffect(() => {
    // On a direct link or remount from a report, the anchor was not in the DOM yet.
    const id = window.location.hash.slice(1)
    if (id) document.getElementById(id)?.scrollIntoView?.()
  }, [])

  return <div className="landing">
    <header className="landing__header landing__wrap">
      <a className="landing__brand" href="./"><span className="landing__mark" aria-hidden="true"><i /><i /><i /></span>Node Logs</a>
      <nav aria-label="首页导航">
        <a href="#capabilities">产品能力</a>
        <a href="#integration">接入方式</a>
      </nav>
      <a className="landing__button landing__button--outline" href={demoHref}>体验演示 <span aria-hidden="true">↗</span></a>
    </header>

    <main className="landing__wrap">
      <section className="landing__hero" aria-labelledby="landing-title">
        <div className="landing__intro">
          <p className="landing__kicker"><span aria-hidden="true" />网站与应用访问统计</p>
          <h1 id="landing-title"><span>看清</span><span>每一次访问</span></h1>
          <p className="landing__lead">查看网站和移动应用的浏览量、独立访客与流量来源，了解访客看了什么、从哪里来。</p>
          <div className="landing__actions">
            <a className="landing__button" href={demoHref}>体验演示 <span aria-hidden="true">↗</span></a>
            <a className="landing__text-link" href="#integration">了解接入方式</a>
          </div>
        </div>
        <LandingReportPreview />
      </section>

      <section id="capabilities" className="landing__section" aria-labelledby="capabilities-title">
        <h2 id="capabilities-title">产品能力</h2>
        <div className="landing__capabilities">
          {capabilities.map(({ title, detail, icon, link, page }) => <article key={title}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
            <h3>{title}</h3>
            <p>{detail}</p>
            <a className="landing__text-link" href={hashForPage(page)}>{link}</a>
          </article>)}
        </div>
      </section>

      <section id="integration" className="landing__integration" aria-labelledby="integration-title">
        <div>
          <h2 id="integration-title">接入你的应用</h2>
          <p>网站可以通过浏览器 SDK 采集访问事件，移动端可以通过 HTTP 上报。也可以先打开演示，查看使用模拟数据的报表，无需接入应用。</p>
        </div>
        <a className="landing__button" href={demoHref}>体验演示 <span aria-hidden="true">↗</span></a>
      </section>
    </main>

    <footer className="landing__footer landing__wrap"><strong>Node Logs</strong><span>网站与移动应用访问统计</span></footer>
  </div>
}
