<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watchEffect } from 'vue'
import { createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { useAppContext } from '../../composables/useAppContext'
import OverviewIndexPage from './OverviewIndexPage'

const host = ref<HTMLDivElement | null>(null)
const app = useAppContext()
let stop: (() => void) | undefined
let root: ReturnType<typeof createRoot> | undefined

onMounted(() => {
  root = createRoot(host.value!)
  stop = watchEffect(() => {
    const page = createElement(OverviewIndexPage, {
      siteId: app.siteId.value,
      rangePreset: app.rangePreset.value,
      startDate: app.startDate.value,
      endDate: app.endDate.value
    })
    flushSync(() => root?.render(page))
  })
})

onBeforeUnmount(() => {
  stop?.()
  root?.unmount()
})
</script>

<template>
  <div ref="host" data-testid="react-overview"></div>
</template>
