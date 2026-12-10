import { defineConfig } from "vitest/config";

// React 报表前端入口配置。
// SDK 在独立工作区构建和测试；vitest 只跑前端测试。
export default defineConfig({
    server: {
        port: 5288,
    },
    test: {
        environment: "jsdom",
        globals: true,
        include: ["src/__tests__/**/*.test.ts"],
        exclude: ["node_modules", "dist"],
    },
});
