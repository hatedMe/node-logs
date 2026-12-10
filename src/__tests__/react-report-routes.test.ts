import { afterEach, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import App from '../App.vue'
import { resetHashRoute } from '../composables/useHashRoute'
import { NAVIGATION_ITEMS, hashForPage } from '../types/navigation'

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
  wrapper?.unmount()
  resetHashRoute()
})

it.each(NAVIGATION_ITEMS.filter(({ key }) => /^(traffic|source|conversion)-/.test(key)))('$label 保持原路由并使用 React 渲染', ({ key, label }) => {
  window.location.hash = hashForPage(key)
  window.dispatchEvent(new Event('hashchange'))
  wrapper = mount(App, { global: { plugins: [ElementPlus] } })
  expect(wrapper.get(`[data-react-report="${key}"] h1`).text()).toBe(label)
})
