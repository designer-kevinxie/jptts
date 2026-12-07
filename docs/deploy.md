# 部署到 VPS（107.174.174.34 / jp.kevinx.cc）

每步标了在哪台机器上执行。注意第 1 步 ssh 上去后，要 `exit` 回本地跑第 2 步，再 ssh 上去继续 3~5。

## 前置条件（踩过的坑）

**Node 必须 ≥ 22。** `better-sqlite3` v13 要求 Node-API v10，Node 20 只到 v9，装得上但一
调用 `new Database()` 就段错误（`status=139`），且 npm 对 `engines` 默认只警告不报错，
现象非常隐蔽。VPS 已于 2026-08-08 从 Node 20 升到 22 LTS（NodeSource 源）。
Node 20 本身也已在 2026-04-30 EOL，不要退回去。

**deploy.sh 用 `~/.ssh/astro_deploy` 密钥。** 这台 VPS 不认默认的 `id_ed25519`，脚本里已
写死用哪个密钥。换机器或换密钥时改 `deploy/deploy.sh` 顶部的 `SSH_KEY`。

**Azure 区域是 `japanwest`，不是代码里的默认值 `japaneast`。** 区域必须和门户里 Speech
资源的「位置」完全一致，写错直接 401，所以 `.env.production` 里这行不能省。

**Azure 免费账户 30 天后要手动升级到「即用即付」**，否则订阅停用、TTS 会突然不能合成。
升级后只要用量不超 F0 档（每月 50 万字符）依然是 0 元。

| 步骤 | 位置 |
|---|---|
| 0. DNS | 浏览器 |
| 1. 建目录 | VPS |
| 2. 推代码构建 | 本地 Mac |
| 3. 环境变量 | VPS |
| 4. systemd | VPS |
| 5. Nginx + HTTPS | VPS |
| 6. 验证 | 浏览器 |

## 0.【浏览器】DNS（一次性）

在 kevinx.cc 的 DNS 面板加一条记录：

```
类型 A    主机 jp    值 107.174.174.34
```

## 1.【VPS】首次初始化（一次性）

```bash
ssh root@107.174.174.34
mkdir -p /opt/tts-jp
```

建完目录 `exit` 回到本地，下一步在 Mac 上跑。

## 2.【本地 Mac】推代码并构建

在项目根目录运行（脚本自己会 rsync 到 VPS 并在远端构建）：

```bash
./deploy/deploy.sh
```

（首次运行会因为还没配 .env.production / systemd 而在最后重启那步报错，属正常，代码已经推上去了，继续第 3 步。）

## 3.【VPS】配置环境变量（一次性）

口令不用自己想，下面这段会随机生成并在最后打印出来。
注意 heredoc 用的是不带引号的 `<<EOF`，`$TOKEN` 才会展开成真实值。

```bash
TOKEN=$(openssl rand -hex 24)
mkdir -p /var/lib/tts-jp
cat > /opt/tts-jp/.env.production <<EOF
API_TOKEN=$TOKEN
ELEVENLABS_API_KEY=你的key
ELEVENLABS_MODEL_ID=eleven_multilingual_v2
DATA_DIR=/var/lib/tts-jp
EOF
chmod 600 /opt/tts-jp/.env.production
echo "登录口令: $TOKEN"
```

把打印出来的口令存进密码管理器——网页登录和 iOS 捷径都用它。

`ELEVENLABS_API_KEY` 要手动改成真实 key（elevenlabs.io → Profile → API Keys）。
先留占位也能启动，只是合成会失败、卡片上显示错误；填好后 `systemctl restart tts-jp` 即可。

改完想确认内容：

```bash
cat /opt/tts-jp/.env.production
```

## 4.【VPS】systemd 服务（一次性）

```bash
cp /opt/tts-jp/deploy/tts-jp.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now tts-jp
systemctl status tts-jp
```

## 5.【VPS】Nginx + HTTPS（一次性）

```bash
cp /opt/tts-jp/deploy/nginx-jp.kevinx.cc.conf /etc/nginx/sites-available/jp.kevinx.cc
ln -s /etc/nginx/sites-available/jp.kevinx.cc /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx

# HTTPS（浏览器录音功能必须 HTTPS）
apt install -y certbot python3-certbot-nginx   # 如未装过
certbot --nginx -d jp.kevinx.cc
```

## 6.【浏览器】验证

- 打开 https://jp.kevinx.cc → 输入第 3 步生成的 API_TOKEN 登录
- 添加一句日语 → 听范读
- 手机上配好捷径（见 ios-shortcut.md）→ 测试保存

## 日常更新（只在本地 Mac）

改完代码后运行 `./deploy/deploy.sh` 即可，不用再 ssh。

## 怎么验证 deploy.sh 真的生效了

脚本开头是 `set -euo pipefail`，任何一步失败都会立刻中止。所以最简单的判据是：
**看到最后那行 `==> 完成: https://jp.kevinx.cc` 就说明四个阶段全过了**（免密 ssh →
rsync → npm ci + build → 重启）。

想进一步确认「推上去的确实是你刚改的代码」，比对同一个文件的校验和：

```bash
md5 -q deploy/deploy.sh && ssh -i ~/.ssh/astro_deploy root@107.174.174.34 'md5sum /opt/tts-jp/deploy/deploy.sh'
```

两个哈希一致 = rsync 确实送达。再加一条线上探活就完整了：

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://jp.kevinx.cc
```

## 备份

所有数据都在 `/var/lib/tts-jp`（SQLite + 音频），定期打包即可：

```bash
tar czf tts-jp-backup-$(date +%F).tgz -C /var/lib tts-jp
```
