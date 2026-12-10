# 旧 Node.js 服务

此目录保留迁移回滚和协议兼容用途。当前主服务位于 `backend/`，根目录启动命令使用 Go 服务。

旧服务不属于根 pnpm 工作区，需要单独安装依赖：

```sh
pnpm --dir legacy/node-server install --ignore-workspace
pnpm --dir legacy/node-server start
```

运行前需要准备本目录的 `conf/config.js`，并提供旧 MongoDB、Redis 环境。配置和日志不纳入版本管理；本次仅调整目录与依赖归属，不修复旧服务的历史问题。
