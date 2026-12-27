# Inspiration Workbench · 灵感工作台

**Open many DeepSeek Harness sessions side by side, as draggable cards on a free canvas.**
**把多个 DSH 会话同时摊在一个画布上，像便利贴一样拖动、叠放、对比。**

[![npm](https://img.shields.io/npm/v/dsh-plugin-inspiration-workbench.svg)](https://www.npmjs.com/package/dsh-plugin-inspiration-workbench)
[![license](https://img.shields.io/npm/l/dsh-plugin-inspiration-workbench.svg)](./LICENSE)
[![dsh](https://img.shields.io/badge/dsh-0.4.0--rc.1%20%7C%200.3.0--rc.2-blue)](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)

DSH 一次只能打开一个会话：想同时看三条线的进展，只能来回切标签、丢掉上下文。
这个插件把会话变成卡片：可以并排看、叠成一摞、按状态分栏、把一张卡的结论引用/流水线喂给另一张卡。

---

## 截图 / Screenshots

| 多卡 + 折叠轮次 | 分栏看板 |
|---|---|
| ![folded turns](docs/screenshots/folded-turns.png) | ![kanban](docs/screenshots/kanban.png) |

| 卡内搜索 | 批量操作 |
|---|---|
| ![search](docs/screenshots/search.png) | ![batch](docs/screenshots/batch-select.png) |

| 跨卡引用 | 卡片流水线 |
|---|---|
| ![quote](docs/screenshots/quote.png) | ![pipeline](docs/screenshots/pipeline.png) |

| 附件（模型真实读到文件） | 键盘可达 |
|---|---|
| ![attachments](docs/screenshots/real-attachment.png) | ![keyboard](docs/screenshots/keyboard.png) |

| 保存 / 切换画布 | 流水线：直接连线 |
|---|---|
| ![canvases](docs/screenshots/canvases.png) | ![pipeline edges](docs/screenshots/pipeline-edges.png) |

| 扇出到多个下游 | 下游可以是便签 |
|---|---|
| ![fanout](docs/screenshots/pipeline-fanout.png) | ![note target](docs/screenshots/pipeline-note.png) |

| 端口在四边中点，静止时是极淡的小点 | 悬停卡片后展开成带光环的把手 |
|---|---|
| ![ports](docs/screenshots/pipeline-ports-dark.png) | ![ports hover](docs/screenshots/pipeline-ports-hover.png) |

| 便签投递带标题和时间戳 | 便签可设为「只保留最新」 |
|---|---|
| ![note template](docs/screenshots/pipeline-note-template.png) | ![note replace](docs/screenshots/pipeline-note-replace.png) |

| 删除便签可撤销 | 删除画布需确认 | 1024px 窄屏工具栏换行 |
|---|---|---|
| ![undo](docs/screenshots/undo-toast.png) | ![confirm](docs/screenshots/confirm-dialog.png) | ![responsive](docs/screenshots/responsive-1024.png) |

> 截图均使用纯合成演示数据（示例会话 / 示例便签），不含任何真实会话、工作区路径或个人信息；侧栏在截图时收起。

---

## 功能 / Features

**画布与卡片**
- 侧栏会话行的 `＋` 把会话加成卡片；侧栏点击行为不变
- 拖动 / 缩放 / 叠成一摞 / 双击居中 / 点空白平移 / ⌘+滚轮缩放
- **命名画布**：保存当前这面墙、切换回之前保存的画布、覆盖 / 删除；数据存 Host，刷新不丢
- **流水线**：卡片四条边的中点各有一个端口，从任意一条边拖线到另一张卡即建立；**一条卡可连多个下游**（扇出），下游可以是会话卡，也可以是**便签卡**（结果按 `## 来自「卡片名」 · 时间` 分块写入；便签可选「追加」或「只保留最新一段」）；点连线切换「自动发送 / 只填草稿」或删除
- 卡片头部操作常驻显示（流水线 / 大纲 / 搜索 / ⋯ / 关闭），次要操作用「⋯」收纳，窄卡片也不挤
- 便签卡（随手记）、钉住位置、未读圆点、复制为 Markdown、在原生会话打开

**与原生一致的会话渲染**
- 轮次折叠（桌面默认 `standard` 策略）、点开看步骤、步骤行活动图标 + 悬停变箭头
- Markdown（代码块带复制、表格、列表、引用）、失败横幅、思考强度两级菜单
- 排队消息条、插话（⌘+Enter）、图片/文件附件、提问回答

**多卡协作**
- 卡内搜索（高亮 + `1/N` 跳转）、轮次大纲
- 跨卡引用：把任意消息引用到另一张卡的输入框（带来源）
- 批量选择（⌘/Shift 点击）+ 叠放 / 对齐 / 铺开 / 关闭
- 排列策略：网格 / 按工作区 / 按最近活动
- 看板分栏：按状态 / 工作区 / 活跃度，退出恢复原位
- 流水线：上游卡一轮跑完，自动把结果送进下游卡；**在画布上直接拖线连接**，点线可切模式/删除（发送 or 只填草稿，3 跳防环）

**工程能力**
- Host 侧持久化 + SSE 多窗口同步（清站点数据可从 Host 恢复）
- 键盘可达：roving tabindex、方向键切卡、Shift+方向键移动、`/` `t` `o` `p` `c` `[` `]`
- 25+ 项 Playwright 回归断言：`npm run verify -- --url "<dsh url>"`

**双模式任务工作流（v0.13.7）**
- 顶部「画布 / 任务」切换：画布负责执行，任务中心负责目标、异常、交付和验收。
- 画布自动保存：新建空白画布前保存当前工作；未命名内容会要求确认；切回时恢复卡片、便签、连线、视口与输入草稿。
- 新建空白画布、设置重置与删除卡片都会同步清理连线，避免旧流水线残留。
- 任务中心：待处理优先、状态筛选、智能排序、进入现场、续做草稿、验收或返修；状态自动更新，无需手选。
- 流水线完成自动投递：支持多跳任务拓扑，按完整内容指纹去重，失败后延迟重试，并保存每个会话的运行状态。
- 会话整理：选择现有会话，本地规则或 AI 生成任务草案，用户勾选后再入库。
- 需求拓扑：按复杂度生成 4-12 个执行节点，保留草稿并仅启动根节点；自动补全缺失的整合依赖。
- 真实流转记录：等待投递、投递中、已发送、仅草稿、写入便签和失败均保存到任务事件。
- 任务、画布、流转事件共享真实会话引用，支持 Host/localStorage 持久化及多窗口 rev 同步。
- 便签默认 Markdown 渲染，支持预览 / 源码切换；预览便签按 Enter 直接进入源码编辑；图片与文件卡支持粘贴、拖入、选择和刷新恢复。
- 所有卡片双击都会聚焦并居中到画布视口中央，方便缩小画布后查看和交互；页面卸载与插件销毁时立即补保存，避免最后编辑丢失。
- 待处理提醒按真实数量显示，没有待审批、提问或排队消息时不显示空色块。
- 文件预览统一弹窗：图片、文本、HTML 沙箱、PDF、DOCX 文本、PPTX 文本，其他格式提供下载。
- 规划弹窗支持默认模型与可选模型目录，模型目录后台加载，不阻塞规划按钮。
- 任务详情显示节点级进度与完成数量，放在摘要之后、待处理之前。
- 工作区下拉选择与新建自动选中，避免新会话落入未分组；卡片内滚动不带动画布，卡片外才平移。
- 远程模型、提问接口为可选能力；缺失时画布和本地拓扑仍可使用。

---

## 安装 / Install

```sh
dsh plugin add dsh-plugin-inspiration-workbench
```

然后重启 DSH（或 ⌘R 刷新 Web UI），侧栏会出现「灵感工作台」。

直接从 GitHub 安装（不需要等 npm 版本）：

```sh
dsh plugin --profile <profile> add github:WilShi/dsh-plugin-inspiration-workbench
```

> **v0.1.0 有问题**：客户端 bundle 里写死了本地开发包名，安装后侧栏不出现入口。
> 请用 **0.1.1+**，或用上面的 GitHub 方式安装。

本地开发用链接安装：

```sh
git clone https://github.com/WilShi/dsh-plugin-inspiration-workbench.git
cd dsh-plugin-inspiration-workbench
npm install
npm run build          # 产出 lib/client.js
ln -s "$PWD" ~/.dsh/profiles/<profile>/node_modules/@local/dsh-inspiration-workbench
```

---

## 使用 / Usage

1. 侧栏悬停任意会话 → 点 `＋` → 变成卡片
2. 卡片顶部：模型 / 思考强度、工作区、搜索、大纲、流水线、钉住、复制、打开原生、关闭
3. 「新建会话卡」会先问工作区（画布没有"继承侧栏行工作区"的上下文）
4. 卡片底部输入框：Enter 排队、⌘+Enter 插话、回形针/粘贴/拖拽加附件
5. 「画布 → 任务」查看任务；「进入现场」返回同一画布；「续做」只生成草稿，不会自动发送
6. 「任务 → 整理会话」选择最近会话并生成草案；「规划需求」生成拓扑后，可仅创建或创建并启动
7. 工具栏画布菜单保存命名画布；旁边的「＋」新建空白画布，已保存工作不会被删除或停止

---

## 兼容性 / Compatibility

| DSH | 状态 |
|---|---|
| `0.4.0-rc.1` | ✅ 完整验证（隔离环境：Playwright 45/45，Host API 200） |
| `0.3.0-rc.2` | ✅ 完整验证（隔离环境：Playwright 32/32，Host API 200） |
| `0.2.2-rc.5` | ✅ 完整验证（隔离环境：Playwright 32/32，Host API 200） |
| `0.2.2-rc.1`、`0.2.1-rc.5` | ✅ 0.14.1 及以前验证 |

0.3.0 删除了两个旧接口，插件已做能力检测双轨：Host 授权优先使用 0.3 WebRoute 默认 `auth: 'required'` 交给 handler 的已认证 Peer（0.2.2 无 Peer，仍走 `connection.requestRejection()`；0.3 无 Peer 时用注入作用域里的 `connection.admit()`）；模型目录优先 `remote.models.catalog()`，旧版回退 `remote.session.modelCatalog()`。

0.4.0-rc.1 把关联服务键从点号迁到冒号（`remote:session` / `remote:models` / `remote:userQuestions` / `connection:authentication`）。插件用 `ctx.get()` 同时探测两种拼写，静态 `inject` 不再写可能不存在的关联键；Host 的 `connection.admit()` 作用域同时声明两种键（0.4 静默归一化旧点号，0.2.2/0.3 只认得点号）。0.4 的 `WorkspaceView.path` 线上仍保留（实测工作区选择器显示默认环境主目录），并在缺失时为 `workspaces.environments` 的默认环境主目录回退。

只支持 **web 平台**（桌面版 / 浏览器版都包含 web UI）。远程模型、模型目录和提问接口缺失时会降级：核心画布、任务和本地拓扑可用，AI 规划与对应原生能力需要宿主提供接口。

---

## 已知限制 / Known limitations

- **内联审批做不到**：`approval/request` 是宿主的客户端瀑布事件，这一版只派发给内置包；
  插件从根作用域和会话作用域注册监听都收不到（实测注册成功、调用次数 0）。
  卡片会显示"这一版插件拿不到审批请求"，建议用「工作区内修改」访问模式让沙箱直接拒绝。
- 布局落盘在 `~/.dsh/inspiration-workbench-layout.json`，**全机共享**，未按 profile 隔离。
- 拖侧栏会话行到画布未实现（侧栏 drag payload 未公开）。
- 触屏/手势未做。

---

## 更新日志 / Changelog

### v0.16.0

- **DSH 0.4.0-rc.1 适配**：关联服务键点号 → 冒号（`remote:session` / `remote:models` / `remote:userQuestions` / `connection:authentication`）。客户端用 `ctx.get()` 双读两种拼写，并把 `remote.session` 从静态 `inject` 移除（不会因某代不存在的键而激活失败）；Host 的 `connection.admit()` 注入作用域同时声明 `connection.authentication` 与 `connection:authentication`（0.4 静默归一化旧点号），0.2.2/0.3 的 `requestRejection()`/Peer 路径不变；提问回答也改走双读 `remote:userQuestions`。
- **工作区环境兼容**：0.4 的 `WorkspaceView.path` 线上仍保留（实测工作区选择器正常显示默认环境主目录）；`listWorkspaces()` / 创建工作区回包在 `path` 缺失时回退读取 `workspaces.environments` 默认环境的主目录。
- **数据安全修复**：新浏览器上下文（无 localStorage）首次加载时，`createBoard()` 末尾 `applyView()` 的初始时间戳/定时器会抢在首次 Host 同步之前，导致空布局覆盖 Host 已有卡片；恢复前清掉该时间戳与 timer，Host 布局正常恢复。
- **验证**：`npm test` **90/90**（+9 双轨/回退单测）、`npm run build`；0.4.0-rc.1 隔离 home 下 `--dump-config` 0 skip/0 disable，`enabled:true / fiberPhase:active`，`/api/inspiration-workbench/layout` 200，Playwright `verify.mjs` **45/45**（补上真实 transcript 后 0 skip，no page errors）；方向键用例在目标方向无邻卡时尝试其他方向。

### v0.15.0

- **DSH 0.3.0-rc.2 适配**：Host 侧 `connection.requestRejection()` 在 0.3.0 已删除 → 改用 0.3 WebRoute 默认鉴权（required）传入的已认证 Peer，0.2.2 继续走 `requestRejection()`，无 Peer 时再经注入作用域调用 `connection.admit()`（`{peer}` / `{rejection}`，0.2.2 也有）。未认证请求仍 fail-closed 返回 401。
- **模型目录双轨**：`remote.session.modelCatalog()` 在 0.3.0 迁到 `remote.models.catalog()`；优先前者，旧版自动回退旧方法（`ctx.get('remote.models')` 探测，不在 0.2.2 注入不存在的服务）。
- **验证**：新增 Host 授权与模型目录双轨单测（81 项全过）；`verify.mjs` 适配 0.3 的「开始使用」登录弹层与层叠便签卡；0.3.0-rc.2 与 0.2.2-rc.5 隔离环境 Playwright 均 32/32 通过，`/api/inspiration-workbench/layout` 带 cookie GET/PUT 200、无 cookie 401。

### v0.14.1

- 端口完全置于卡片裁剪区之内并加隐形命中区（此前端口中心点不可点）；连线可见路径不再拦截点击（曲线中心死区修复）；连续新建便签级联错开，不再完全重叠。

### v0.14.0

- **数据安全**：多窗口同步改为卡片级合并（共享卡片「本地最后编辑优先」、远端独有卡片追加、不拉动本地视口）；刷新保留输入草稿、autoTask 与流水线去重指纹；被拖动/未保存跳过的同步会在保存完成后重试。
- **确认与撤销**：删除画布、重置工作台、导入布局、删除便签、批量关闭均加确认对话框；删画布/删便签带 6 秒撤销 toast（⌘Z 亦可）；同名画布提供 覆盖 / 另存为副本 / 取消 三选。
- **Host 持久化**：temp+rename 原子写，上一份好文档留 `.bak` 并在损坏时自动恢复；落盘失败广播到客户端提示；PUT 支持 expectedRev 乐观并发（409 → 合并重试）；鉴权 fail-closed。**Host 半改动需重启 DSH 应用生效**，新客户端兼容旧 Host。
- **键盘与焦点**：修复 Esc 后方向键/Enter 无响应的死区；⌘A 仅板内全选；Esc 不再永久破坏「点外部关菜单」；转录正文方向键保留原生滚动；正文双击保留选词、便签双击直接进入编辑。
- **画布与流水线**：「适应」可缩至 5% 看全板，看板列头不再被裁；新建便签默认源码模式并在视口中心聚焦；连线菜单锚定点击点；重复拖线保留「只填草稿」；叠卡需 70% 重叠（Alt 豁免）；投递失败定时自动重试。
- **任务模式**：AI 整理/规划运行中可取消；整理会话不再默认预勾选；勾选原地更新不跳顶；对话框初始焦点落在主输入；会话芯片显示标题；「续做」保护已有未发送草稿（追加/替换/取消）；单选问题需显式提交。
- **性能**：会话投影缓存、转录节点增量复用、连线节点复用（拖动只改 path）、便签输入保存降频 1200ms 并与布局合并为一次推送。
- **视觉与可访问性**：窄屏工具栏换行、标题不再竖排；markdown 语义标题；tablist 方向键；密度预设分组标签与当前态；画布时间显示真实保存时间；字号 ≥11px；端口/resize 命中区扩大；新增约 60 个 zh/en 文案键；wheel deltaMode 归一。

### v0.13.7 及更早

见 git 历史。

---

## 开发 / Development

```sh
npm install
npm run build     # esbuild → lib/client.js（产物随包发布，安装时无需构建）
npm test          # 任务模型、拓扑、AI 适配、Host 与 Store 单元/逻辑测试
npm run verify -- --url "http://127.0.0.1:<port>/?token=<token>"
npm run verify:task -- "http://127.0.0.1:<port>/?token=<token>"  # 双模式真实交互验收
npm run verify:ai -- "http://127.0.0.1:<port>/?token=<token>"    # 真实模型在线验收
npm run verify:pipeline -- "http://127.0.0.1:<port>/?token=<token>" # 会话间自动投递、补投递与状态自动验收
npm run verify:files -- "http://127.0.0.1:<port>/?token=<token>"    # 便签、文件卡、预览与恢复验收
npm run verify:models -- "http://127.0.0.1:<port>/?token=<token>"   # 模型选择、规划与节点进度验收
```

源码结构：

| 文件 | 作用 |
|---|---|
| `src/client/index.jsx` | 插件入口：locale、slot 注册、审批 hub |
| `src/client/board.js` | 画布状态机 + 卡片装配 |
| `src/client/render.js` | 会话内容渲染（轮次/步骤/工具/审批/附件） |
| `src/client/card-tools.js` | 复制、卡内搜索、轮次大纲、跨卡引用 |
| `src/client/popovers.js` | 模型菜单、排列、设置、工作区选择 |
| `src/client/sessions.js` | 会话适配层（retain / prompt / 投影读取） |
| `src/client/markdown.js` | Markdown 渲染 |
| `src/host/index.js` | Host 半：布局读写 + SSE 广播 |

---

## License

MIT © WilShi
