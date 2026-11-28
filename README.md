# WWW QQQ
个人资产管理平台：Vue 3 + Vite 前端，Cloudflare Workers API，D1/SQLite 兼容数据库。

## 前端开发
- Node.js 20+
- `npm install`
- `npm run dev`
- `npm run build`

Vite 将 `frontend/` 编译到 `dist/`，Workers 静态资源从 `dist/` 提供。

## VPS 开发运行
当前 VPS 使用 Wrangler 本地开发运行模式，数据保存在本地 Wrangler D1 SQLite 目录。部署脚本位于 `update.sh`：
`bash /root/www_m/update.sh`

## 重要说明
- 前端密码页只负责交互；所有 API 仍由 Worker 使用 ADMIN_TOKEN 验证。
- 资产及行情数据仅作记录估值；免费行情源不保证实时。
- 交易流水、分红、成本批次、汇率历史重估、旧项目数据导入尚未完成。
- 公网 HTTP 不适合提交真实资产或敏感密钥；正式使用前需部署 HTTPS 并完成安全检查。
- 不要提交 .dev.vars、真实资产数据或数据库文件。
