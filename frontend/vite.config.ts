import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

// 报表前端入口配置（React 主入口，保留 Vue 组件与测试）。
// SDK 在独立工作区构建和测试；vitest 只跑前端测试。
export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['src/__tests__/**/*.test.ts'],
    exclude: ['node_modules', 'dist']
  }
})
