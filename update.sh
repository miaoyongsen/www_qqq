#!/usr/bin/env bash
set -Eeuo pipefail
cd /root/www_m
PORT=8080
HOST=0.0.0.0
CHECK_HOST=127.0.0.1
PIDFILE=.www.pid
LOG=www.log
exec 9>.update.lock
flock -n 9 || { echo "已有更新任务正在运行"; exit 1; }
echo "[1/5] 固定使用国内 GitHub 加速源"
git remote set-url origin https://ghfast.top/https://github.com/miaoyongsen/www_qqq.git
echo "[1/5] 拉取最新代码：$(git remote get-url origin)"
if ! GIT_TERMINAL_PROMPT=0 timeout 120 git -c http.version=HTTP/1.1 pull --ff-only origin main; then
  echo "国内加速源拉取失败或超时。请检查 ghfast.top 网络状态；旧服务不会因此被停止。"
  exit 1
fi
echo "[2/5] 安装依赖及编译检查"
npm install
if node -e 'process.exit(require("./package.json").scripts?.build ? 0 : 1)'; then
  npm run build
else
  node --check src/worker.js
  node --check src/market.js
  node --check public/app.js
  ./node_modules/.bin/wrangler deploy --dry-run --outdir .wrangler/build-check
fi
echo "[3/5] 停止旧服务"
if [[ -f "$PIDFILE" ]]; then
  read -r pid < "$PIDFILE"
  if [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null; then
    if [[ "$(readlink -f "/proc/$pid/cwd" || true)" == "$PWD" ]] && tr '\0' ' ' < "/proc/$pid/cmdline" | grep -q 'wrangler.*dev'; then
      kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid"
    fi
  fi
  rm -f "$PIDFILE"
fi
# 兼容之前手动 nohup 启动的进程，仅停止本目录的 wrangler dev。
while read -r pid; do
  [[ -n "$pid" ]] || continue
  if [[ "$(readlink -f "/proc/$pid/cwd" 2>/dev/null || true)" == "$PWD" ]]; then
    kill -TERM "$pid" 2>/dev/null || true
  fi
done < <(pgrep -f '(^|/| )wrangler(\.js)? dev( |$)' || true)
for i in {1..15}; do
  if ! ss -ltnH "sport = :$PORT" | grep -q .; then break; fi
  sleep 1
done
if ss -ltnH "sport = :$PORT" | grep -q .; then
  echo "端口仍被占用，拒绝误杀其他服务"; ss -ltnp "sport = :$PORT"; exit 1
fi
echo "[4/5] 备份本地 D1 数据并更新数据库结构"
if [[ -d ".wrangler/state" ]]; then
  mkdir -p backups
  backup="backups/pre-update-$(date +%Y%m%d-%H%M%S).tar.gz"
  tar -czf "$backup" .wrangler/state
  chmod 600 "$backup"
  echo "数据库状态备份：$PWD/$backup"
else
  echo "未发现本地 Wrangler 数据目录，跳过本地状态备份"
fi
./node_modules/.bin/wrangler d1 migrations apply www-qqq --local
if [[ ! -f .dev.vars ]]; then
  (umask 077; printf 'ADMIN_TOKEN=%s\n' "$(openssl rand -hex 24)" > .dev.vars)
  echo "已生成登录密钥，使用 cat .dev.vars 查看"
fi
if ! grep -q '^DAILY_CAPTURE_TOKEN=' .dev.vars; then
  (umask 077; printf '\nDAILY_CAPTURE_TOKEN=%s\n' "$(openssl rand -hex 32)" >> .dev.vars)
fi
chmod 600 .dev.vars
echo "[5/5] 后台启动"
nohup setsid ./node_modules/.bin/wrangler dev --ip "$HOST" --port "$PORT" >> "$LOG" 2>&1 < /dev/null 9>&- &
pid=$!
echo "$pid" > "$PIDFILE"
for i in {1..30}; do
  if curl -fsS --max-time 2 "http://$CHECK_HOST:$PORT/" >/dev/null 2>&1; then
    echo "启动成功：监听 $HOST:$PORT；本机检查 http://$CHECK_HOST:$PORT"
    echo "日志：$PWD/$LOG"
    if [[ $(id -u) -eq 0 && -d /etc/cron.d ]]; then
      (umask 022; printf 'SHELL=/bin/bash\nPATH=/usr/local/bin:/usr/bin:/bin\n* * * * * root /bin/bash /root/www_m/daily-capture.sh >> /root/www_m/daily-capture.log 2>&1\n' > /etc/cron.d/www-qqq-daily)
      chmod 644 /etc/cron.d/www-qqq-daily
      if command -v systemctl >/dev/null && (systemctl enable --now crond 2>/dev/null || systemctl enable --now cron 2>/dev/null); then
        echo "每日北京时间23:50自动快照任务已启用"
      else
        echo "警告：定时文件已写入，但未确认cron服务运行；请检查 crond/cron"
      fi
    else
      echo "警告：未安装自动快照定时任务，需要 root 和 /etc/cron.d"
    fi
    exit 0
  fi
  sleep 1
done
echo "启动检查失败，请查看日志"
tail -n 40 "$LOG"
exit 1
