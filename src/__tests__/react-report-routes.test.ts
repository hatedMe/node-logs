import { expect, it } from 'vitest'
import { NAVIGATION_ITEMS, hashForPage } from '../types/navigation'
import { get, mountAdmin } from './admin-test-utils'

it.each(NAVIGATION_ITEMS.filter(({ key }) => key !== 'overview'))('$label 保持原路由并使用 React 渲染', async ({ key, label }) => {
  const app = await mountAdmin(hashForPage(key))
  expect(get(app, `main[data-react-report="${key}"] h1`).textContent).toBe(label)
})
