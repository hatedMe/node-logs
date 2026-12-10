import type { ComponentType } from 'react'
import type { ReportPageKey } from '../../types/navigation'
import OverviewIndexPage from './OverviewIndexPage'
import { ConversionOverviewPage, ConversionPathPage, SourceAllPage, SourceEnginePage, SourceInnerPage, SourceLinkPage, SourceSearchWordPage } from './SourceConversionPages'
import { TrafficLatestPage, TrafficTimePage } from './TrafficPages'
import { VisitEventTrackPage, VisitFlowPage, VisitLandingPagePage, VisitorClientPage, VisitorDistrictPage, VisitorTypePage, VisitPageClickPage, VisitSubdirPage, VisitTopDomainPage, VisitTopPagePage } from './VisitPages'
import type { ReportScope } from './useReportPage'

export const reportPages: Record<ReportPageKey, ComponentType<ReportScope>> = {
  overview: OverviewIndexPage,
  'traffic-latest': TrafficLatestPage,
  'traffic-time': TrafficTimePage,
  'source-all': SourceAllPage,
  'source-engine': SourceEnginePage,
  'source-searchword': SourceSearchWordPage,
  'source-link': SourceLinkPage,
  'source-inner': SourceInnerPage,
  'visit-toppage': VisitTopPagePage,
  'visit-landingpage': VisitLandingPagePage,
  'visit-topdomain': VisitTopDomainPage,
  'visit-pageclick': VisitPageClickPage,
  'visit-flow': VisitFlowPage,
  'visit-event-track': VisitEventTrackPage,
  'visit-subdir': VisitSubdirPage,
  'conversion-overview': ConversionOverviewPage,
  'conversion-path': ConversionPathPage,
  'visitor-district': VisitorDistrictPage,
  'visitor-client': VisitorClientPage,
  'visitor-type': VisitorTypePage
}
