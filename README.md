# WWW QQQ
个人资产管理平台。桌面管理、手机简洁展示。

初始版本采用 Cloudflare Workers + D1，默认使用平台 HTTPS，无需自购证书。真实资产及密钥禁止提交仓库。

## 部署
安装 Node.js 22，执行 `npm install`、`npx wrangler login`、`npx wrangler d1 create www-qqq`，将返回的数据库 ID 填入 wrangler.toml，然后执行 `npx wrangler d1 migrations apply www-qqq --remote`、`npx wrangler secret put ADMIN_TOKEN`（至少32位随机字符）、`npm run deploy`。

本版本为基础开发版，行情接口需实际联调，不保证免费报价实时。账户余额需要人工核对。