<script setup lang="ts">
import { computed } from 'vue'
import type { Component } from 'vue'
import type { ReportPageKey } from './types/navigation'
import { useHashRoute } from './composables/useHashRoute'
import AppLayout from './components/layout/AppLayout.vue'
import OverviewIndexView from './views/reports/OverviewIndexView.vue'
import { ConversionOverviewPage, ConversionPathPage, SourceAllPage, SourceEnginePage, SourceInnerPage, SourceLinkPage, SourceSearchWordPage } from './views/reports/SourceConversionPages'
import ReactReportHost from './views/reports/ReactReportHost.vue'
import { TrafficLatestPage, TrafficTimePage } from './views/reports/TrafficPages'
import VisitTopPageView from './views/reports/VisitTopPageView.vue'
import VisitLandingPageView from './views/reports/VisitLandingPageView.vue'
import VisitTopDomainView from './views/reports/VisitTopDomainView.vue'
import VisitPageClickView from './views/reports/VisitPageClickView.vue'
import VisitFlowView from './views/reports/VisitFlowView.vue'
import VisitEventTrackView from './views/reports/VisitEventTrackView.vue'
import VisitSubdirView from './views/reports/VisitSubdirView.vue'
import VisitorDistrictView from './views/reports/VisitorDistrictView.vue'
import VisitorClientView from './views/reports/VisitorClientView.vue'
import VisitorTypeView from './views/reports/VisitorTypeView.vue'

// 全同步 import：报表页首屏无懒加载延迟，保证测试的同步断言稳定。
const VIEW_MAP: Record<ReportPageKey, Component> = {
  overview: OverviewIndexView,
  'traffic-latest': ReactReportHost,
  'traffic-time': ReactReportHost,
  'source-all': ReactReportHost,
  'source-engine': ReactReportHost,
  'source-searchword': ReactReportHost,
  'source-link': ReactReportHost,
  'source-inner': ReactReportHost,
  'visit-toppage': VisitTopPageView,
  'visit-landingpage': VisitLandingPageView,
  'visit-topdomain': VisitTopDomainView,
  'visit-pageclick': VisitPageClickView,
  'visit-flow': VisitFlowView,
  'visit-event-track': VisitEventTrackView,
  'visit-subdir': VisitSubdirView,
  'conversion-overview': ReactReportHost,
  'conversion-path': ReactReportHost,
  'visitor-district': VisitorDistrictView,
  'visitor-client': VisitorClientView,
  'visitor-type': VisitorTypeView
}

const { route, navigate } = useHashRoute()
const activeView = computed(() => VIEW_MAP[route.value])
const reactPages: Partial<Record<ReportPageKey, typeof TrafficLatestPage>> = {
  'traffic-latest': TrafficLatestPage,
  'traffic-time': TrafficTimePage,
  "conversion-overview": ConversionOverviewPage,
  "conversion-path": ConversionPathPage,
  "source-all": SourceAllPage,
  "source-engine": SourceEnginePage,
  "source-inner": SourceInnerPage,
  "source-link": SourceLinkPage,
  "source-searchword": SourceSearchWordPage,
}
const reactPage = computed(() => reactPages[route.value])
</script>

<template>
  <AppLayout :active-key="route" @navigate="navigate">
    <ReactReportHost v-if="reactPage" :key="route" :page="reactPage" :report-key="route" />
    <component v-else :is="activeView" :key="route" />
  </AppLayout>
</template>
