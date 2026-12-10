<script setup lang="ts">
import AppLayout from './components/layout/AppLayout.vue'
import { useHashRoute } from './composables/useHashRoute'
import ReactReportHost from './views/reports/ReactReportHost.vue'
import { reportPages } from './views/reports/reportPages'

const { route, navigate } = useHashRoute()
</script>

<template>
  <AppLayout :active-key="route" @navigate="navigate">
    <ReactReportHost :key="route" :page="reportPages[route]" :report-key="route" />
  </AppLayout>
</template>
