# wonderland

个人课程笔记、专题整理与随笔站，基于 VitePress 和 Vue。第三阶段加入 GitHub 登录、跨端讨论与点赞、站主访问统计。支持项目、目录、文件三级发布规则，可以单独控制标题可见性和口令阅读。

## 怎样更新线上笔记

[正式站](https://wonder-lan.github.io/) 使用根网址。平时在本机编辑 Markdown，预览无误后再发布。

在终端进入 `~/wonderland`，根据需要选择一条命令。

| 操作 | 命令 |
| --- | --- |
| 查看线上笔记路径、标题和附件数 | `./start.sh list` |
| 拉取编译原理第 8 讲并启动预览 | `./start.sh edit compilers/lec-08` |
| 已经开着预览，再拉取一篇 | `./publish.sh --restore compilers/lec-01` |
| 直接新建本地草稿并启动预览 | `./start.sh new essays/daily/spring "春日随笔"` |
| 继续之前的编辑，只预览本机文件 | `./start.sh` |

1. 用编辑器打开终端提示的 Markdown 文件。修改已有笔记时保留原有 `id` 和路径，更新 `updated`。本例新建的文件是 `content/essays/daily/spring.md`。图片放在同目录的 `assets/`，用 `![图](./assets/example.png)` 引用。
2. 新建草稿默认带 `draft: true`，去掉这行后才会出现在[本机预览](http://127.0.0.1:5173/)和发布范围里。用[发布设置](http://127.0.0.1:5180/)调整可见性。预览、搜索和设置面板只包含本机已有的笔记。
3. 保存后，另开终端执行 `cd ~/wonderland && ./publish.sh`。该命令会合并本机所有符合规则的笔记。未拉取的原稿与附件会原样保留。等终端显示“已发布”再关闭。

| 内容 | 本机文件夹示例 |
| --- | --- |
| 课程笔记 | `content/courses/hci/`、`content/courses/databases/` |
| 专题整理 | `content/research/papers/`、`content/research/experiments/` |
| 技术实践 | `content/essays/tech/`，兼容 `content/essays/journal/` 的既有文章 |
| 日常更新 | `content/essays/daily/` |
| 私密原稿 | `private/` 下的同名分区和分组，默认不发布 |

### 原稿恢复与磁盘清理

- 公开且显示标题的 Markdown、正文引用的图片和配套 PDF 会按原路径备份到站主的 GitHub 私有仓库。公开源码仓库忽略这些原稿。发布脚本不会提交你的代码改动和本机配置。
- Worker 部署完成、Pages 确认本次提交上线、私有仓库的文件清单和内容验证通过后，脚本才会删除本地已备份的原稿、附件和生成目录，并结束本机预览。发布失败或发布期间原稿有变化时会保留本地文件。
- 草稿、隐藏、加密、未发布内容及未引用的附件留在本机。同目录有未备份的 Markdown 时，保留该目录中的配图和 PDF，以免影响其他笔记。请单独备份这些文件、目录规则、密钥和 `private/`。
- 拉取时接受完整路径、无歧义的短路径、文章 ID 或标题。只下载该篇 Markdown、引用的图片与 PDF。遇到本机同名文件内容不同会停止。修改未拉取文章也在用的配图时，请改用新文件名。跨篇变更目录可见性时先拉取涉及的笔记。
- 需要从网站撤下一篇已发布的笔记时，先恢复原稿，再通过本机面板设为不发布。清理本机副本不会撤下网页，也不会删除 Git 历史中的副本。
- 如果页面发布成功后备份失败，先保留本机内容，检查终端提示并重新运行发布命令。遇到远端版本变化时先对比两端的修改，避免覆盖新版本。

## 先用本机面板

在仓库目录运行 `./start.sh`，然后打开 [站点](http://127.0.0.1:5173/) 或 [发布设置](http://127.0.0.1:5180/)。开发站顶部的设置图标也能打开面板。两项服务只监听本机。面板和写入接口不会打包到 GitHub Pages。

1. 选择“项目”“目录”或“文件”。课程笔记、专题整理、个人随笔各为一个项目，目录可任意嵌套。左侧显示当前生效状态，右侧显示规则所在路径。
2. 选择“继承”“公开”“口令加密”或“不发布”。再选择标题是否显示。想只通过链接分享时选择“隐藏标题”。
3. 选“口令加密”时可沿用上级口令、复用已有名称，或新建本机口令。名称如 `HCI_READ`，只使用大写字母、数字和下划线。新口令至少 12 个字符，建议用密码管理器生成足够长的随机口令。
4. 点“预览变更”，检查受影响的文章，再点“保存到本机”。扩大可见范围需要明确确认。操作写入 YAML / Markdown 文件，仅更新本地预览。**不会自动提交 Git，也不会自动上线。**
5. 切到“文件”选择具体的笔记，点击“查看”或“复制链接”。面板提供的是本机链接，外部读者不能使用 127.0.0.1。上线后将 `/read/?n=…` 追加到实际站点根地址，并通过其他渠道传递口令。

需要加密的笔记请放进 `private/`，再在面板中设置口令。

| 生效策略 | 资料树 | 搜索与最近更新 | 知道链接后 |
| --- | --- | --- | --- |
| 公开，显示标题 | 显示 | 显示 | 直接阅读 |
| 公开，隐藏标题 | 不显示 | 不显示 | 直接阅读，任何人都能转发 |
| 加密，显示标题 | 标题和锁标记 | 不显示 | 口令解锁正文与所有配图 |
| 加密，隐藏标题 | 不显示 | 不显示 | 解锁后才显示标题、正文与配图 |
| 不发布 | 不显示 | 不显示 | 不生成文件，旧包从本次产物中移除 |

加密或隐藏的文章关闭划线讨论。列出标题的加密文章在解锁后仍能点赞。隐藏文章不计赞。未列出的页面共用一个无标题信息的阅读入口，不在全站目录里注册逐篇路由。隐藏只减少发现入口，不承担保密功能。

## 真实私密资料放在哪里

**应先把原稿和原图放在 Git 忽略的 `private/` 内，再启用加密。** 公开源码仓库中的 Markdown、同级图片及历史版本可以直接下载。给 `content/` 中的文章加密，仅保护新生成的网页产物。已下载、已经提交的文件和过去公开的副本都无法靠改口令收回。

~~~text
private/
  research/
    _project.yml
    papers/
      _policy.yml
      draft.md
      assets/
        graph.webp
~~~

在 `content/catalog.json` 注册的项目和分组下按同样结构存放私有稿件。比如上面的项目是 research、分组是 papers。先创建文件，刷新面板即可看到带“私有”前缀的项目。私有树与 `content/` 各自继承，私有树默认不发布，仅允许加密发布。两处的文章 ID 不能重复。若希望目录名也保密，不要把机密名称写进提交到 Git 的 catalog.json。

### 直接编辑规则

也可以手工配置。全站的 `content/_project.yml` 当前设置公开，各课程按目录继承。项目级文件放在 `content/courses/_project.yml`、`content/research/_project.yml` 或 `content/essays/_project.yml`。分组及任意子目录使用 `_policy.yml`。文章级字段写在 Markdown 文件头。逐字段从外到内继承。没有任何 access 时默认不发布，listed 默认 true。

~~~yaml
# private/research/_project.yml
access: encrypted
keyRef: LAB_NOTES
listed: true
~~~

~~~yaml
# private/research/papers/_policy.yml
listed: false
~~~

~~~markdown
---
id: lab-notes-01
title: 实验笔记
updated: '2026-12-27'
---

## 实验条件

![结果图](./assets/graph.webp)
~~~

上述文章继承项目口令并隐藏标题。只有想覆盖目录设置时才在文件头添加相应字段。

- `access: public` 明文阅读，`access: encrypted` 口令阅读。用 `listed: false` 隐藏标题，`access: hidden` 是仅隐藏标题的简写，保留上级加密要求。
- `access: omit` 阻止整个子树发布，下级无法覆盖。文章 `draft: true` 同样不发布。将“加密”改为“公开”、将“隐藏标题”改为“显示标题”时，若覆盖的是上级规则，须在覆盖处明确写 `allowPublishOverride: true`。
- 目录和文件使用小写英文、数字和连字符，图片可使用中文名。正文采用 Markdown 图片语法。受限页面不运行内嵌 HTML、Vue 组件或脚本。图片缺失、越界、明文与加密文章复用同一图片内容、口令缺失等会阻止构建。不要在公开正文中粘贴隐藏链接或引用私有原文。
- 如需更换口令，请新建一个口令名称并在目标范围选用，重新构建发布。遗失口令可用保留的原稿和新口令重新生成。面板不会回显以前保存的口令。

### 本地文件与发布

| 路径 | 内容 |
| --- | --- |
| `.local/keys.json` | 本机口令名称到口令的 JSON 对象。该文件在本机以明文保存，权限限制为当前用户，切勿上传。 |
| `.local/route-seed` | 用于稳定分享地址的随机种子。在其他构建机上需提供相同值。 |
| `.local/publish-report.json` | 本机生效规则、路径和链接清单，含私有标题，不应外发。 |
| `docs/.vitepress/dist/` | 通过检查后的静态发布目录。只发布此目录的内容。 |

请将原稿、密钥及链接种子备份到可信位置。`private/` 和 `.local/` 都在 .gitignore 中。跨机器构建支持环境变量 `WONDERLAND_KEYS`（JSON 对象）与 `WONDERLAND_ROUTE_SEED`（至少 32 个字符），前者同名项优先于本地配置。不要给这些变量加 VITE_ 前缀。本机发布命令直接读取这些本地文件，不依赖 GitHub Actions Secrets。无固定种子的全新构建机会产生新的分享地址。

### 密文与浏览器行为

构建时将 Markdown 渲染成 HTML，提取所有同级图片，按文档去重，把标题、正文、图片字节一起打包。每个文档独立生成 16 字节随机盐和 12 字节随机 IV，使用 PBKDF2-HMAC-SHA256（600000 次）和 AES-256-GCM，附加认证数据绑定版本和分享标识。浏览器通过 Web Crypto 本地解密，使用临时 Blob 地址展示配图。重新上锁、刷新或离开时释放图片引用，站点不将阅读口令写入本地存储。需 HTTPS 或 localhost 环境。

静态托管的访问者可以下载密文包，文件数量和大小可见。口令过弱、读者复制内容、托管方被篡改等风险不由本方案消除。需要按人撤销、禁止下载或受保密协议限制的资料，请保持不发布。

## 运行与开发

推荐 Node.js 24。Linux 或 macOS 可运行 `./start.sh` 选择兼容运行时并安装依赖，也可直接使用 `npm ci` 和下表中的 npm 脚本。

| 命令 | 用途 |
| --- | --- |
| `./start.sh` | 开发站 5173 与本机面板 5180，可分别用 PORT、MANAGE_PORT 修改 |
| `./start.sh manage` | 单独打开设置面板，用于配置尚未建立的密钥 |
| `./start.sh check` | 执行自动测试、静态构建、逐篇校验段落索引和分享包 |
| `./start.sh preview` | 重新构建并在 4173 端口预览，避免沿用旧公开页面 |
| `./publish.sh --check` | 按正式配置检查网页和 Worker，不上线 |
| `./publish.sh --restore compilers/lec-08` | 只拉取一篇和对应附件，不启动预览 |
| `./publish.sh` | 部署 Worker 和 GitHub Pages，校验私有备份后清理本地文件 |
| `./publish.sh --login` | 仅在登录过期或更换电脑时重新授权 |

运行面板时不需要同时启动第二个 manage 进程。若手工配置写错，先根据终端反馈修正，再重新运行构建。构建失败后请勿发布此前的旧 dist。

## 如何添加笔记

个人随笔按「技术实践」「日常更新」展示。新技术随笔写入 `tech`。原 `journal` 通过 `mergeInto` 合并到同一目录，按更新时间混排，原稿路径、文章网址和发布规则保持独立。公开且可列出的空目录可通过 `showWhenEmpty` 保留。私密随笔放在 `private/essays/` 下的对应目录中。

课程名按不带声调的拼音与英文字母混合排序，分区页和阅读页共用同一份目录。课程内的笔记仍按更新时间从新到旧排列。

1. 选取 `content/catalog.json` 里已有的分类与分组，如 `content/courses/hci/`。新增分组要同时建立对应目录。分组的 id 使用全站唯一的英文短名。
2. 在该目录新建 `usability.md`，文件名使用小写英文、数字和连字符。中文标题在文档头填写。图片放进同级 `assets/`。
3. 用下面的格式开始。暂时没有图片时去掉图片那一行。保存后开发服务器会重新整理目录。修改结构后若页面尚未更新，可重启开发服务器。

~~~markdown
---
id: hci-usability
title: 可用性测试记录
updated: '2026-12-27'
---

简述这份记录的目标。

## 观察结果

这里是可以检索和划线的段落。

![测试流程](./assets/flow.webp)
~~~

- 保持文章 id 唯一且稳定，移动文章时不要更改 id。改文件名会更换链接。每个分组按 updated 从新到旧排序。
- 已导入的课程保留原有分篇。PDF 中的内容已提取到 Markdown，公式或排版复杂的部分可以通过“查看 PDF”核对。要为公开文章附 PDF，在文件头写 `pdf: notes.pdf` 并将其放进同级 `assets/`。隐藏、不发布和加密时不会发布该 PDF。
- 图片放在同级 `./assets/`。支持 PNG、JPEG、WebP、GIF、AVIF 和可信的 SVG。
- `docs/pages/` 与 `docs/.vitepress/theme/generated/` 由脚本维护，每次构建都会重新整理，请直接编辑 `content/`。

## 本阶段交互

- 点击首页的“课程笔记”“专题整理”或“个人随笔”进入对应目录，点笔记标题进入阅读页。点击左上角星球或站名返回首页。分区页和阅读页共用顶部导航，点放大镜可搜索、查看最近阅读和最近更新。右上角的 About me 打开个人简介、GitHub 主页链接和写作热力图。原 `/archives/` 书签会跳到 `/about/#writing`。登录入口在登录后显示 GitHub 图标。
- 阅读页左侧只列出当前分区的笔记，通过顶部导航切换分区。宽屏右侧的本页目录与划线评论各占一半可用高度，内容超出时各自滚动。小屏上从右下角的悬浮目录跳转章节，从文末的“划线评论”查看讨论。
- 滚动正文时，右侧优先展示屏幕内划线对应的讨论，按原文顺序排列。点击“全部”仍可按原顺序查看整篇笔记的讨论，包括原文已更改、无法定位的评论。
- 将鼠标移到正文虚线或右侧评论上，两处会同时高亮。点击右侧引用跳到原文，点击评论内容或正文虚线打开讨论。也可用 Tab 在这些入口间切换，按回车操作。
- 桌面端点击目录旁的左箭头收起侧栏，点击屏幕左边缘中间的右箭头重新展开。分区页和笔记页分别记住当前标签页内的选择。手机端的分区目录默认收起，点选择器或右下角的目录按钮切换分组。阅读时下滑隐藏顶栏，上滑恢复，左上角菜单可切换笔记。
- 使用 Ctrl / ⌘ + K 搜索，方向键选择，回车跳转。可选课程，或输入“计网”“计组”“OS”“DSA”等简称，也可用空格追加关键词，如“计网 TCP”。结果按文章标题、章节、正文排序，同一篇内的其他命中可展开，跳转后目标会短暂高亮，链接中包含段落标识。仅匹配文章名或分组名时，定位到文章标题。搜索索引首次打开时按需加载，无需外部服务。段落内容变化会影响该段的旧链接。
- 顶部进度条随正文滚动，离开页面后不保存阅读位置或完成状态。搜索面板的“最近阅读”仅在当前浏览器记录公开文章的标识和打开时间。隐藏、加密文章不参与记录。
- 每个代码框都显示语言、自动换行、复制和折叠控件。代码默认展开并自动换行，关闭换行后可横向滚动。折叠后仍能复制完整代码。
- 选中同一段普通文字，点击“划线评论”参与讨论。未登录时，点击评论、回复或点赞后才会出现登录提示，点击提示可通过 GitHub 登录。引用最多 240 字，评论最多 500 字。可定位、回复或删除。原文变更后旧讨论保留在列表中。删除最后一条消息会一并移除划线。
- 公开讨论和单篇累计阅读量任何读者可看。读者可以删除自己的消息，站主可以删除任意消息。加密文章不开放评论，列出标题的加密文章解锁后可点赞。隐藏文章关闭讨论、点赞、访问计数。
- 点赞和取消按 GitHub 数字 ID 同步，每篇每个账号最多一赞。切回页面立即更新，前台每 15 秒同步一次。旧版私人批注仍可在原浏览器查看、删除，绝不自动上传。旧匿名点赞保留在原存储，无法与账号对应，未并入新计数。

## 本机登录与站主统计

开发站不需要云账号就能阅读和记录访问。首次使用真实登录时可按以下步骤配置。

1. 在 GitHub [注册本机 OAuth App](https://github.com/settings/applications/new)，主页填 `http://127.0.0.1:5173/`，Authorization callback URL 填 `http://127.0.0.1:5173/api/auth/callback`。自定义端口时同步修改回调地址。
2. 打开[本机发布设置的 GitHub 登录区](http://127.0.0.1:5180/#github)，填写 Client ID 和 Client Secret 并保存。它们保存在 Git 忽略的 `.local/oauth.json`，面板只回传是否已配置。也可从服务进程环境传入 `GITHUB_CLIENT_ID` 和 `GITHUB_CLIENT_SECRET`，优先于文件。不要发到聊天、提交到仓库或使用 VITE_ 前缀保存密钥。
3. 刷新站点，点右上角“登录”。使用同一 GitHub 账号登录其他设备即可共享同一服务中的数据。本机仅监听 127.0.0.1，其他实体设备需要接入线上服务。本机 SQLite 位于 `.local/wonderland.sqlite`，独立于线上 D1，备份时请停止服务并妥善保管。
4. 默认唯一站主为 wonder-lan，GitHub 数字 ID 为 `114327776`，可用服务端 `OWNER_GITHUB_ID` 更换。以站主登录后，点击右上角账号 → 全站访问统计。是否站主由 API 核验，未登录返回 401，其他账号返回 403。管理数据不进静态文件或浏览器持久缓存。

统计按北京时间聚合。按日展示 14 天、按月展示 12 个月、按年展示 5 年。可选截止日或前后翻页，最后一期只算至截止日。全站访问量包含首页、分区和文章。文章阅读量只计文章。页面在前台连续停留 2 秒上报一次，刷新后重新计数，锚点跳转不重复计数。已登录站主不计入，列出的加密文章解锁后才上报。访问表仅记录随机事件 ID、页面标识和日期。同一次上报重试会去重。数字代表页面浏览次数，可能包含机器人或重复访问，不能用来推算独立访客数。

登录采用 [GitHub OAuth 授权码流程](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps)，含 state、PKCE 和短期 HttpOnly 绑定 cookie。服务端调用 [GitHub 当前用户接口](https://docs.github.com/en/rest/users/users#get-the-authenticated-user) 确认 ID 与用户名，不申请仓库权限，GitHub 令牌不入库、不返回网页。页面通过 90 秒内有效的一次性票据和本标签页凭证换取站内会话。会话仅存于 sessionStorage，最长 7 天，退出后当前会话失效。不要在同源网站部署不受信任的脚本。公开评论包含引用原文和公开用户名，请勿提交隐私信息。

## GitHub Pages 与共享服务

- `wonder-lan/wonderland` 保存源码。此仓库没有启用 Pages，正式站只使用根网址。
- `wonder-lan/wonder-lan.github.io` 的 `main` 分支根目录供 GitHub Pages 直接发布。这个仓库只接收公开的生成页面和资源。源码、D1 数据、分享包和密钥不在这里。
- `./publish.sh` 只读取远端清单与版本信息，将更改合并到私有仓库 `wonder-lan/wonderland-notes`。新建草稿时无需连接仓库。私有仓库的 GitHub Actions 按公开源码仓库 main 的指定提交构建整站，校验原稿、索引、搜索和附件后，使用仅授权给 Pages 仓库的部署密钥推送静态文件。
- 确认本次 Pages 版本上线后，本机会获取公开目录，在本机用 Wrangler 部署 Worker。Cloudflare 凭据、加密原稿和隐藏分享包不进入云端构建。Worker 在创建划线时按需读取该篇的公开段落索引。发布中断时保留本地文件，修复后重试同一命令。
- 分享包从 Worker 的 `/api/bundles/` 接口提供。隐藏标题的链接拿到后仍能转发，保密内容请使用口令加密。D1 继续保存原有的点赞、评论和访问量。关闭公开后不会自动清除历史评论。
- 本机部署工具为 GitHub CLI 和 Wrangler 4，放在 Git 忽略的 `.local/` 中。换电脑时请安装这两个工具、Node 24、Git 和 flock，恢复 `worker/wrangler.toml`、私密原稿、口令和路由种子并登录。请勿将密钥填入公开文件。

### 服务配置

正式 Worker 为 `wonderland-api`，绑定已有 D1 数据库 `wonderland`。恢复时使用 `worker/wrangler.example.toml` 中的兼容选项，填入实际的 D1 ID、GitHub 客户端 ID 和站主 ID。站点为 `https://wonder-lan.github.io/`，正式 OAuth 回调为 `https://wonderland-api.wonder-lan.workers.dev/api/auth/callback`。应用密钥存放于 Cloudflare 加密变量 `GITHUB_CLIENT_SECRET`，普通发布无需重新设置。新建独立实例时才需创建 D1 和 OAuth 应用，并使用 `worker/schema.sql` 初始化表。

示例配置通过 Cloudflare 的 API_LIMIT 绑定对每个边缘节点上的同一来源 IP 每分钟限流约 240 次，预检请求除外。IP 不写入 D1。按需设置日志、数据库备份与清理策略。用访客确认单篇计数可读，用两个已登录浏览器验证点赞与回复，再用站主检查统计。未部署到云端时，可用 `npm test` 运行内存 SQLite 和模拟 GitHub 回调测试。测试不触及真实账号或生产数据库。

## 代码入口

- `scripts/policy.mjs` 和 `scripts/content.mjs` 负责策略继承与发布分流。`scripts/manage/` 为本机面板，`scripts/envelope.mjs` 与主题内 `unlock.js` 分别负责构建加密、浏览器解密。
- `tests/privacy.test.mjs` 验证多层继承、文件冲突、图文加密往返以及变更预览。

- `docs/.vitepress/theme/Home.vue` 负责首页，`SectionIndex.vue` 负责三个分区的目录和笔记列表，`IconTips.vue` 统一显示悬停和键盘焦点提示，`Reader.vue` 负责阅读及批注，`Layout.vue` 负责路由，`SearchDialog.vue` 负责全局搜索和最近阅读，`Archive.vue` 展示关于我与写作足迹，`NoteActions.vue` 负责点赞。
- `scripts/content.mjs` 过滤公开原稿并生成导航和索引，`scripts/anchors.mjs` 给 Markdown 段落和标题分配标识，`scripts/audit.mjs` 核对生成的 HTML。
- `tests/site.test.mjs` 覆盖发布规则、图片引用、重复段落和检索。
- `worker/api.mjs` 与 `worker/auth.mjs` 为本机与云端共用的接口，`scripts/social.mjs` 适配本机 SQLite。`tests/social.test.mjs` 检查跨端一致性、登录生命周期、权限与跨年统计。
- 首页以站主提供的湖岸飞鸟照为原景，以纸质封面为画风参考，用 AI 重绘了低饱和蓝绿色横版和竖版插画。根据封面比例切换构图，深色模式叠加夜色、星点和月牙。首页全屏显示插画、标题和分区入口，工具按钮悬浮在右上角。标题轻微浮动，云影与湖面反光缓慢变化，开启系统的“减少动态效果”后保持静止。原照片不发布。B612 图标和首页 WebP 背景保存在 `docs/.vitepress/theme/art/`。主要色板在 `style.css`，首页和阅读背景在 `landscape.css`，分区颜色和响应式排版在 `sections.css`。
- 分区中文标题使用 Noto Serif CJK SC SemiBold 的 11 字子集（`art/section-headings.woff`），其他中文回退到系统字体。英文站名和目录序号采用 Instrument Serif（授权见 `art/Instrument-Serif-LICENSE.txt`），辅助字体为 Bricolage Grotesque，功能图标使用 Lucide。字体均由站点本地提供，其他许可见 THIRD-PARTY-NOTICES.txt。
