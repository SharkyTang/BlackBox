# BLACKBOX 使用与部署

[返回项目首页](../README.md) · [运行测试](qa/README.md) · [素材来源](assets/README.md)

## 两分钟体验

1. **试试 HEX**　在默认 HEX 输入「晚安」，应得到 `E6 99 9A E5 AE 89`。复制成功时信箱举旗。点调色板切换 Windows XP Luna 和 Mac OS X Aqua，再点交换键还原文字。手机使用同一流程，上下排列。
2. **走一遍转子**　进入「编码方式 → 古典密码 → 凯撒」，输入 `Abc XyZ!`，位移 3 时得到 `Def AbC!`。展开下方演示，转动字母盘。切到恩尼格玛，在默认设置下把输入替换为 `AAAAA`，逐步查看 `BDZGO` 和末窗 `AAF`。
3. **加密和解密**　和朋友通过另一渠道约定独一无二的长口令。选「口令加密 → 加密」，填写原文与口令，点「加密消息」或按 Ctrl/⌘+Enter。**只发送复制出的完整 `BB1.` 密文。** 对方先选「解密」，再粘贴、输入相同口令并提交。可在本机用测试文字自收自发。切方向前先复制密文，使用随机口令时先另行妥善保存。

忘记口令无法找回。若剪贴板权限被拒绝，可长按或用系统命令复制、粘贴。主题默认跟随设备，可手动选择并在「设置」恢复。系统或应用启用减少动态后，信箱改用静态反馈。

## 作者与快捷方式

桌面状态栏右侧可打开 GitHub 仓库或抖音主页。点 © Sharky 查看关于窗口。手机点调色板，在「快捷方式」中访问帮助、关于和两个主页。展开「扫码访问抖音」时只在本地生成二维码。外链只包含指定公开地址，离线时可以复制地址。

- XP 点「开始」打开双栏菜单。最小化后可在桌面选中快捷方式再双击或按 Enter 打开，触屏点一次。点任务栏 BLACKBOX 可恢复主窗。
- Aqua 的 Dock 从左到右为返回编辑、帮助、关于、抖音、GitHub 和清空。废纸篓默认选中「取消」。古典密码和口令加密仍在「显示」菜单，设置在右上角齿轮与 BLACKBOX 菜单。
- 作者与外链配置在 `src/app/author.ts`。宽屏 Star 值取自有日期的构建快照，离线或缺少数据时隐藏。版本号取自 `package.json`。

## 输入规则

- 九种趣味方式支持十六、二、八、十进制字节、Base64、Unicode 码点、摩斯、Emoji 和乱码转换。原文上限 64 KiB（UTF-8）。Base64 保留必要的 `=`，Emoji 保留 `EM1.`。网页文本框可能把 CRLF 统一为 LF。
- 标准摩斯支持英文字母、数字和 `.,:?'-/()"=+@`，统一大写并归一空白。中文请选 BLACKBOX 自定义的 `M1.` 扩展。乱码转换可选 GBK 或 ISO-8859-1，无法无损往返时建议改为 HEX。
- 古典工具还包括维吉尼亚、阿特巴什、栅栏和培根。双方须使用相同参数。培根会归一大小写与空白，恩尼格玛统一大写。长文本最多演示前 96 步，结果保留全文。

## 隐私与 BB1

应用只持久化主题和减少动态偏好，离线缓存仅包含静态资源。消息、口令及派生密钥只用于本次页面运算。切后台时清除口令与已解密原文，收到的密文可保留。待加密草稿须主动恢复，超过 60 秒删除。显示的私密结果在无操作 60 秒后清除。清空、切换方向、离开口令页、最小化或关闭应用窗口会清除私密状态。

系统剪贴板可能同步。密码管理器、截图和浏览器内存副本不受应用控制。BB1 不能隐藏联系人和通信时间，也无法防范受控设备或被篡改的网页。本工程未经独立安全审计。

| 项目 | BB1 固定约定 |
| --- | --- |
| 输入 | 有效 Unicode 按 UTF-8 编码，保留首尾空格和组合形式。原文 1–65,536 字节，口令 1–1,024 字节且不能全为空白 |
| [口令派生](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey) | PBKDF2-HMAC-SHA-256，600,000 次，每次随机 16 字节盐，派生不可导出的 256 位密钥 |
| [认证加密](https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams) | AES-256-GCM，每次随机 12 字节 IV，AAD 为 `BB1`，128 位认证标签。认证通过后严格解码 UTF-8 |
| 封装 | 按盐、IV、密文、标签的顺序拼接字节，整体转无填充 Base64URL，再加 `BB1.`。完整消息最多 87,444 个 ASCII 字符 |

## 安装、离线和更新

首次联网打开生产版，在「设置」看到「可离线使用」后再断网关页重开。「本地模式」只表示本机处理。清除网站数据或浏览器回收缓存后需重新联网加载。

电脑和 Android 可用「安装 BLACKBOX」或浏览器菜单。iPhone/iPad 在 Safari 选择「分享 → 添加到主屏幕」。安装能力取决于浏览器，详见 [MDN 安装条件](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable)。本机回环地址只供当前设备使用，其他设备需访问可信 HTTPS 站点。缺少安全上下文或 Web Crypto 时无法使用口令功能。

看到「有更新」时可选「稍后」。先处理草稿，再点「更新并刷新」。刷新会清空编辑内容。

## 构建静态站点

在工程根目录运行 `npm ci`、`npm test`、`npm run build`。构建命令会执行 TypeScript 检查，打包前端，写入内容安全策略，并生成 Service Worker 的预缓存清单。运行以下命令预览生产版。

```sh
npm run preview -- --host 127.0.0.1 --port 4188 --strictPort
```

打开 [本机预览](http://127.0.0.1:4188/)。直接双击 HTML 文件无法测试 Service Worker。按 Ctrl+C 停止预览。

如需部署，选择支持 HTTPS 的静态文件服务，只上传 `dist/` 里的文件，保持目录结构。应用采用[相对资源路径](https://vite.dev/guide/build#relative-base)，站点清单和 Service Worker 的作用域均为当前目录。入口文件 `index.html`、`app.webmanifest` 和 `sw.js` 位于同一级。更新时请一起替换整套构建产物，避免混用版本。

### 可选的 GitHub Pages 配置

本仓库未附带自动部署工作流。决定发布站点后，可按以下步骤单独配置。

1. 准备独立的 `gh-pages` 分支。把 `dist/` **内的全部内容**放在分支根目录，添加空的 [`.nojekyll`](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) 文件，然后提交到该分支。
2. 在 [Settings → Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) 中选择「Deploy from a branch」，将来源设为 `gh-pages` 和 `/(root)`。
3. 使用 Pages 提供的实际站点地址。项目路径的大小写应与仓库名一致，例如 `/BlackBox/`。保留末尾斜杠，在该路径复验换肤、三种工具、缓存更新与断网重开。
