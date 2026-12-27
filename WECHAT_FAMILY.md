# 家庭记账与公众号接入（第一版）
新增家庭记账菜单，使用原 D1/SQLite，独立于资产交易；记账不会自动改变资产余额。金额按人民币分整数存储，周一至周日、自然月、自然年（北京时间）。预算周期重复，不自动跨期结转；总预算和分类预算分别展示，不相加。退款为手工记录，不自动关联原交易。仪表盘支持网页增记、撤销（保留历史）、查询及 CSV 下载（Excel 可打开）。

## 部署
先检查 PR、在测试环境安装依赖并运行 npm run build、npm test、数据库迁移，然后合并 main。原 update.sh 会备份数据库并执行迁移。勿把实际密钥或账本提交 GitHub。
在 VPS /root/www_m/.dev.vars 以权限 600 保存（示例仅占位，全部自行填写）：
```dotenv
WECHAT_TOKEN=REPLACE_WITH_RANDOM_32_ALPHANUMERIC
WECHAT_APP_ID=REPLACE_WITH_APP_ID
WECHAT_AES_KEY=REPLACE_WITH_43_CHARACTER_KEY
WECHAT_MEMBERS='{}'
FAMILY_AI_URL=https://api.deepseek.com/chat/completions
FAMILY_AI_MODEL=deepseek-flash
FAMILY_AI_KEY=REPLACE_WITH_API_KEY
```
Token 可通过 openssl rand -hex 16 生成。公众号页面点击随机生成 AESKey，并复制到服务器。AppID 复制自己的公众号 AppID。公众号填写 https://你的域名/api/wechat/callback，安全模式、XML。正式环境建议域名和有效 HTTPS 证书。如果暂时只有公网 IP，可先尝试 http://公网IP/api/wechat/callback（80 端口，仅开放此回调，必须安全模式 XML）；微信后台是否接受 IP 以实际验证为准。管理后台及报表请勿使用公开 HTTP。使用现有 HTTPS 反代，确保回调 GET/POST 不受网页登录或挑战页面拦截，其他管理路由保持登录保护。若使用 IP 限制，按官方接入要求配置。无需启用 AppSecret 即可测试被动回复。
将 .dev.vars 保存后重启 Wrangler，然后提交微信配置（GET 签名校验）。

## 绑定及使用
你和配偶分别关注公众号发送 “我的ID”，机器人只返回发送者自己的 OpenID，不返回任何家庭数据。通过 VPS 编辑 WECHAT_MEMBERS 为类似 `'{"你的OpenID":"阿苗","配偶OpenID":"家人"}'`，重启。默认空映射拒绝所有查询。不要把真实 OpenID 发至公开仓库或截图。
授权后发送“本周预算”、“本月预算”、“本年报表”直接查询，不消耗 AI 请求；配置 OpenAI 兼容 API 后，可用自然语言录入（例如“今天午饭花了30元”）。使用 DeepSeek 官方 API 时程序自动关闭思考模式以减小响应延迟，但不保证 5 秒内返回。模型只接收当前输入，不发送数据库、真实 OpenID、持仓或历史财务数据；第三方模型仍可以看到你主动输入的财务信息，请选择信任的数据处理方。模型结果严格校验，只允许固定操作；金额和预算都由数据库查询计算。消息重试通过 MsgId 事务去重。
微信要求在约5秒内被动回复，AI 请求设置约2.6秒超时；失败时不保存任何交易，请明确后重新发送。报表可在微信收到文本摘要；CSV 文件需登录现有网页下载。未认证公众号的客服/主动消息接口、语音、图片、微信内附件推送、对话修改或撤销及多轮对话暂未实现。网页可撤销记录。不要在公网HTTP上传金融数据或API密钥。实际微信交互仍需部署后验证。
