import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, vi } from 'vitest'
import AdminApp from '../AdminApp'
import { resetModuleMockScenario, setModuleMockScenario } from '../mocks/modules'

let host: HTMLDivElement | undefined
let root: ReturnType<typeof createRoot> | undefined

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  resetModuleMockScenario()
  setModuleMockScenario({ delayMs: 1 })
})

afterEach(async () => {
  await act(async () => root?.unmount())
  host?.remove()
  host = undefined
  root = undefined
  window.history.replaceState(null, '', '/')
  resetModuleMockScenario()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

export async function mountAdmin(hash = '') {
  window.history.replaceState(null, '', `/${hash}`)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root?.render(createElement(AdminApp)))
  return host
}

export async function navigate(hash: string) {
  await act(async () => {
    window.history.replaceState(null, '', `/${hash}`)
    window.dispatchEvent(new Event('hashchange'))
  })
}

export async function advance(ms = 1) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms) })
}

export function get<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector)
  if (!element) throw new Error(`找不到元素：${selector}`)
  return element
}

export async function click(element: HTMLElement) {
  await act(async () => element.click())
}

export async function submit(root: ParentNode) {
  await act(async () => { get(root, 'form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
}

export async function change(element: HTMLInputElement | HTMLSelectElement, value: string) {
  await act(async () => {
    if (element instanceof HTMLInputElement) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(element, value)
      element.dispatchEvent(new Event('input', { bubbles: true }))
    } else {
      element.value = value
      element.dispatchEvent(new Event('change', { bubbles: true }))
    }
  })
}

// jsdom 不实现原生模态方法；只补足测试需要的打开状态。
export function mockDialog() {
  const proto = HTMLDialogElement.prototype
  const show = Object.getOwnPropertyDescriptor(proto, 'showModal')
  const close = Object.getOwnPropertyDescriptor(proto, 'close')
  Object.defineProperties(proto, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')) } }
  })
  return () => {
    if (show) Object.defineProperty(proto, 'showModal', show)
    else Reflect.deleteProperty(proto, 'showModal')
    if (close) Object.defineProperty(proto, 'close', close)
    else Reflect.deleteProperty(proto, 'close')
  }
}
