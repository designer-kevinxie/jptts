#!/usr/bin/env bash
# 在本地 Mac 上运行：同步代码到 VPS 并构建重启
# 用法: ./deploy/deploy.sh
set -euo pipefail

HOST="root@107.174.174.34"
DIR="/opt/tts-jp"
# VPS 只认这个密钥（默认的 id_ed25519 没有被授权）
SSH_KEY="$HOME/.ssh/astro_deploy"
SSH="ssh -i $SSH_KEY -o BatchMode=yes"

cd "$(dirname "$0")/.."

echo "==> 检查免密 ssh"
$SSH -o ConnectTimeout=8 "$HOST" true

echo "==> rsync 代码到 $HOST:$DIR"
rsync -az --delete -e "$SSH" \
  --exclude node_modules \
  --exclude .next \
  --exclude data \
  --exclude .git \
  --exclude .env.local \
  --exclude .env.production \
  --exclude .claude \
  ./ "$HOST:$DIR/"

echo "==> VPS 上安装依赖并构建（2GB 内存机器限制堆大小）"
$SSH "$HOST" "cd $DIR && npm ci --no-audit --no-fund && NODE_OPTIONS=--max-old-space-size=1536 npm run build"

echo "==> 重启服务"
$SSH "$HOST" "systemctl restart tts-jp"

# 等就绪再宣告完成：Next 启动要一两秒，这期间 Nginx 会返回 502，
# 立刻访问会看到假故障
echo "==> 等待服务就绪"
$SSH "$HOST" '
for i in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w "%{http_code}" -m 5 http://127.0.0.1:3100 || true)
  if [ "$code" = "200" ]; then echo "   就绪（${i}s）"; exit 0; fi
  sleep 1
done
echo "   ✗ 30 秒内未就绪，最后状态码: $code"
systemctl --no-pager --lines=20 status tts-jp
exit 1
'

echo "==> 完成: https://jp.kevinx.cc"
