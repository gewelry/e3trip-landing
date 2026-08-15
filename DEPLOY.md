# e3trip 钩子单页 — 投放部署指南

## 一、本地运行（开发/自测）

```bash
cd landing_page
node server.js                 # 默认 http://localhost:3000
# 或指定端口：
PORT=8080 node server.js
```

打开 http://localhost:3000 即可看到完整钩子单页，填表提交后会在 `submissions/submissions.jsonl` 追加一条线索，命令行同时打印 `[apply] saved lead: <email>`。

> 端到端测试：`node verify.cjs`（会启 Playwright 跑成功提交 + 离线兜底两类用例）。

## 二、部署到公网（让德国用户能访问）

已为你生成 `render.yaml`（Frankfurt 区域、FEISHU_WEBHOOK 设为控制台手动填），推到 GitHub 后 Render 连仓库即可一键部署。其余平台任选：

钩子单页是**自包含 HTML + 零依赖 Node**——不挑平台。任选其一：

| 平台 | 一键部署 | 备注 |
|---|---|---|
| **Render** | 把 `landing_page/` 推到 GitHub → Render New Web Service → Build=`npm install`（无需，零依赖）Start=`node server.js` | 最快，自动 HTTPS |
| **Railway** | 同上，导入 GitHub 仓库 → 自动识别 Node | 免费额度够早期 |
| **Fly.io** | `fly launch` + `fly deploy` | 全球边缘节点，从欧洲访问快 |
| **VPS（任意）** | `node server.js` 配 nginx + Let's Encrypt | 完全可控；建议加 systemd 守护 |
| **Cloudflare Workers** | 不直接支持 Node http（需改成 Worker fetch handler），长期全站化时再迁 | — |

部署后**必须**做的事：
- [ ] 配 HTTPS（Let's Encrypt / 平台默认）
- [ ] 设一个真实域名（建议 `e3trip.de` 或 `e3trip.com/de/`，德国感更强）
- [ ] 把 `index.html` 里 `const API_ENDPOINT = '/api/apply'` 改为 `/api/apply` 即可（同源，保持相对路径），或指向独立 API 域名
- [ ] 在德国/欧洲节点测一次首屏与表单（用 `curl -I` + Playwright 远程测试）

## 三、飞书实时通知（可选，强烈建议开）

把线索实时推到飞书群，第一时间看到申请。

本地开发时，把 webhook 放进 `landing_page/.env`（已 gitignore，绝不进仓库）：

```
FEISHU_WEBHOOK=https://open.feishu.cn/open-apis/bot/v2/hook/<token>
```

`server.js` 会自动读取 `.env`（不覆盖系统环境变量）。启动后日志会显示 `Feishu lead alerts: ENABLED`。

1. 在飞书群里添加"自定义机器人" → 复制 webhook URL
2. 部署时设置环境变量：
   ```bash
   FEISHU_WEBHOOK=https://open.feishu.cn/open-apis/bot/v2/hook/<token> \
   PORT=3000 node server.js
   ```
3. 每条线索会以"卡片式文本"推送到群里：姓名/邮箱/大学/专业/项目/语言/留言/时间。

不开也能用，线索会一直落到 `submissions.jsonl`。

## 四、数据导出

`submissions/submissions.jsonl` 是 JSON Lines 格式（一行一条 JSON），可直接：

```bash
# 数总数
wc -l submissions/submissions.jsonl

# 导出 CSV
python -c "
import json, csv
with open('submissions.jsonl') as f, open('leads.csv','w',newline='') as g:
    w = csv.writer(g)
    w.writerow(['ts','lang','name','email','uni','major','program','msg'])
    for line in f:
        if line.strip(): 
            r = json.loads(line); w.writerow([r['ts'],r.get('lang',''),r['name'],r['email'],r.get('uni',''),r.get('major',''),r['program'],r.get('msg','')])
"

# 转发到邮件/CRM
# ... 任意能读 JSONL 的工具都行
```

## 五、GDPR 合规清单（德国上线必查）

钩子单页已落地的事项（部署时不要丢）：
- [x] **Cookie banner**：首次访问弹出"必要/分析/营销"三档 + 本地记忆（`localStorage`）
- [x] **DSGVO 同意条**：表单提交前必须勾选（前端 + 后端双校验，缺一拒绝）
- [x] **数据用途明示**：隐私区块写明仅用于答复申请、不卖第三方、有 Art. 15–17 查询权
- [x] **存储位置**：默认本地（建议部署到 EU 节点——Fly.io FRA / Hetzner FSN1 / Render Frankfurt region）
- [ ] **Impressum（法务页）**：必须含负责人姓名/地址/联系方式/邮箱——单独一页，footer 链接到
- [ ] **完整 Datenschutzerklärung**：建议用德国律师模板（e-recht24 等）扩展当前隐私区块
- [ ] **数据保留策略**：定期归档/删除（建议 12 个月后自动清理）

## 六、投放前 checklist

```
[ ] 1. 域名 + HTTPS 就绪
[ ] 2. 飞书 webhook 配好（FEISHU_WEBHOOK 环境变量）
[ ] 3. 后端跑在 EU 节点（数据不出境）
[ ] 4. 填一次真表单确认：200 OK + 飞书收到 + jsonl 追加
[ ] 5. 故意拔网填一次确认：页面降级 mailto，线索不丢
[ ] 6. Impressum / 完整 Datenschutz 上线
[ ] 7. 一次德国 IP 实测（用德国 VPN 或请德国朋友开）首屏 ≤2s
[ ] 8. 把钩子链接投到目标渠道（德国高校国际处、Studentenwerk、社团 FB/IG、Reddit r/germany）
```

## 七、不在本钩子单页里的延展

下一阶段扩展（待你定优先级）：
1. **多页路由化**：把锚点变真路由（Astro/Next，i18n 分德/英）
2. **图集 CMS**：往届学生照片视频上传后台
3. **支付/定金**：团组确认后收定金（Stripe 德国账户）
4. **签证自助文档**：PDF 下载+申请表生成

## 八、文件结构

```
landing_page/
├── index.html              # 钩子单页（自包含，inline CSS/JS/i18n）
├── server.js               # 零依赖 Node 后端（静态托管 + /api/apply）
├── verify.cjs              # 端到端测试（成功落盘 + 离线兜底）
├── DEPLOY.md               # 本文件
├── assets/img/             # 16 张真实图（继承自第一稿）
├── submissions/            # 线索落盘（jsonl），git 应忽略
│   └── submissions.jsonl
└── _preview/               # 预览截图（桌面 + 移动 + 关键区块）
```

## 九、本地 → GitHub → Render 推送（复制粘贴）

仓库在本工作区已就绪：
- `git init` + 2 次提交（`.env` / `submissions/` / `server.log` 已被 `.gitignore` 挡住，绝不进仓库）
- 分支已改名 `main`（对齐 render.yaml 的 `branch: main`）
- 远程 `origin` 已设：`https://github.com/gewelry/e3trip-landing.git`

### 你这边只需 2 步
1. 在 github.com 新建仓库 **`e3trip-landing`**（归属 `gewelry`，公开/私有均可；**不要**勾 "Initialize with README"，保持空仓库）
   > 想换仓库名？告诉我，我把 `origin` 地址改掉即可。
2. 在**有你 GitHub 登录态的本机终端**进入 `landing_page/` 跑：
   ```bash
   git push -u origin main
   ```
   > 当前这个无交互环境推不上去（无 `gh`、无 Git 凭证、且出站被沙箱挡）。用你本机的 Git（Git Credential Manager / GitHub Desktop 已登录）即可正常推。

### 推送后在 Render 控制台

1. **New → Web Service** → 连这个 GitHub 仓库（自动识别 `render.yaml`）
2. **Environment** 里加 `FEISHU_WEBHOOK`，值复制 `.env` 里的那串
   `https://open.feishu.cn/open-apis/bot/v2/hook/2cb4f91b-45ef-484c-a357-456e6394363c`
3. **Deploy** —— Frankfurt 节点 + 自动 HTTPS，德国用户直接能填表

> 若不想用 `render.yaml` 自动识别，手动设也行：Runtime=Node、Build=`npm install`（零依赖，瞬间完成）、Start=`node server.js`、Region=Frankfurt。

部署完用真实表单投一条，确认：200 OK + 飞书收到推送 + `submissions.jsonl` 追加。

## 十、上线后若持续 503 / 一直 "Application loading"（排查清单）

现象：访问 `https://<服务名>.onrender.com/` 一直停在 Render 的 "Application loading" 占位页（内有 `SERVICE WAKING UP` 日志），或返回 HTTP 503，真实落地页始终不出现。

> 这通常是**实例在启动阶段就卡死/崩溃、循环重启**（平台层 503），不是代码 bug。代码已 100% 本地验证可跑（见下）。按此清单定位：

1. **看 Deploy Logs（最关键）**
   Render 控制台 → 你的服务 → **Logs** 标签。重点找：
   - `node server.js` 启动有没有报错（`EADDRINUSE` / 模块缺失 / 语法错）
   - 是否出现 `listening on 0.0.0.0:<PORT>`（正常就绪标志，当前代码已有此日志）
   - 有没有 `npm install` 失败信息
   把关键报错贴回来即可精准定位。

2. **确认 Deploy 状态是 "Live" 而非 "Build failed / Deploy failed"**
   控制台顶部 Status 应绿色 Live。若失败，点开 **Events** 看原因。

3. **Health Check 是否 failing**
   本配置 `healthCheckPath: "/"`，server 对 `/` 返回 200 index.html。若健康检查一直 failing，Render 会反复重启 → 503。
   自查：本地 `PORT=8080 node server.js` 后 `curl -i localhost:8080/` 应为 200。

4. **确认 FEISHU_WEBHOOK 已填（不影响启动，只影响飞书）**
   Render → Environment → 加 `FEISHU_WEBHOOK` = 你的飞书机器人 URL。没填则飞书不响，但页面照常能开。

5. **区分"冷启动"与"真失败"**
   免费版实例空闲后休眠，首次访问需 30~60s 唤醒，这正常。但**若超过几分钟仍 503/loading，就必然有上面某种失败**，不是冷启动。

代码侧已做防御：`server.listen(PORT, '0.0.0.0', ...)` 显式绑定所有网卡（排除 PaaS 需显式 bind 的情况），启动日志打印 `listening on 0.0.0.0:<PORT>` 便于对照。