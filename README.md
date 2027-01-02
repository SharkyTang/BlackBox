<p align="center">
  <img src="public/icons/192.png" width="92" alt="BLACKBOX 像素信箱">
</p>
<h1 align="center">BLACKBOX</h1>
<p align="center">
  <strong>给朋友写一封只有你们懂的信。</strong><br>
  Windows XP Luna · Mac OS X Aqua · 离线 PWA
</p>

<p align="center">
  <a href="docs/preview/desktop-tour.mp4">桌面演示 · 20 秒</a> ·
  <a href="docs/guide.md">使用指南</a> ·
  <a href="docs/qa/README.md">截图与测试</a> ·
  <a href="https://github.com/SharkyTang/BlackBox/issues">反馈问题</a>
</p>

BLACKBOX 是一台装在浏览器里的复古密码机。输入「晚安」，就能看到它的六个 UTF-8 字节 `E6 99 9A E5 AE 89`。点一下交换键，六个字节又变回两个汉字。

你可以用 **9 种编码**传递暗号，观察 **6 种古典密码**如何变换文字，或用 **BB1 共享口令**加密消息。文字在设备上处理，无需注册。电脑、平板和手机都能使用，首次加载生产版并完成缓存后可断网重开。

| Windows XP Luna | Mac OS X Aqua |
| :---: | :---: |
| [![XP 桌面下的 HEX 编码，晚安转为六个字节](docs/preview/xp-desktop-fun.png)](docs/preview/xp-desktop-fun.png) | [![Aqua 桌面下的 HEX 编码，晚安转为六个字节](docs/preview/aqua-desktop-fun.png)](docs/preview/aqua-desktop-fun.png) |

## 桌面与手机快捷方式

- **Windows XP Luna**　点[「开始」](docs/preview/xp-start.png)打开双栏菜单。最小化主窗后，双击桌面的 GitHub 或抖音快捷方式即可访问。触屏轻点一次，键盘选中后按 <kbd>Enter</kbd>。
- **Mac OS X Aqua**　点 [Dock](docs/preview/aqua-dock.png) 中的邮票打开「关于 BLACKBOX」。旁边的唱片和猫标分别通往抖音和 GitHub。废纸篓会先请你确认，默认选中「取消」。
- **手机**　点右上角调色板，在「快捷方式」里打开「关于 BLACKBOX」。口令页的清空按钮在输入框上方，自动清除倒计时在结果旁。

桌面宽屏也可以直接点状态栏的 **© Sharky**。在名片里可复制主页链接、展开抖音二维码，或通过 GitHub Issues 反馈问题。

<details>
<summary>查看两套作者名片</summary>

| XP Luna | Aqua |
| :---: | :---: |
| [![XP 关于窗口](docs/preview/xp-about.png)](docs/preview/xp-about.png) | [![Aqua 关于窗口](docs/preview/aqua-about.png)](docs/preview/aqua-about.png) |

</details>

<details>
<summary>查看手机界面与像素信箱</summary>

<p align="center">
  <a href="docs/preview/xp-mobile-secure.png"><img src="docs/preview/xp-mobile-secure.png" width="40%" alt="XP 手机界面，解密公开测试消息"></a>
  <a href="docs/preview/aqua-mobile-secure.png"><img src="docs/preview/aqua-mobile-secure.png" width="40%" alt="Aqua 手机界面，解密公开测试消息"></a>
</p>

小信箱会在空闲时眨眼，输入时探头，加密时吞信，解密时吐信，复制成功时举旗，口令验证失败时给出提示。启用「减少动态」可切换为静态反馈。

[查看六帧动作图](docs/preview/frames.png) · [下载动效短片（MP4，6.76 秒）](docs/preview/mailbox.mp4) · [浏览三种工具的 12 张截图](docs/qa/README.md#界面截图)

</details>

## 三种工具

| 模块 | 可用工具 | 试一试 |
| --- | --- | --- |
| 趣味编码 | 十六进制、二进制、八进制、十进制、Base64、Unicode 码点、摩斯电码、Emoji、乱码转换 | 在摩斯电码中输入 `SOS`，得到 `... --- ...`。中文可选 `M1.` 扩展。 |
| 古典密码 | 凯撒、维吉尼亚、阿特巴什、栅栏、培根、恩尼格玛 | 打开「编码方式 → 古典密码 → 凯撒」，位移设为 3。输入 `Abc XyZ!`，展开演示查看它如何变成 `Def AbC!`。 |
| 口令加密 | 共享口令、随机口令生成、BB1 加密和解密 | 用测试文字加密，复制完整的 `BB1.` 消息。切到「解密」，粘贴密文并重新输入相同口令。 |

**趣味编码和古典密码仅供学习与娱乐。** 如需分享私密文字，请先通过其他渠道约定独立的长口令，只发送完整密文。应用不会代发消息，也无法找回口令。

## 在本机运行

准备好 npm 和 Node.js（22.x 从 22.13.0 起，或 24 及以上版本）。

```sh
git clone https://github.com/SharkyTang/BlackBox.git
cd BlackBox
npm ci
npm run dev
```

打开终端显示的本地地址。点调色板可以切换外观，按 <kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>Enter</kbd> 可提交口令操作。

### 构建与离线体验

```sh
npm run typecheck
npm test
npm run build
npm run preview -- --host 127.0.0.1 --port 4188 --strictPort
```

打开 [本机预览](http://127.0.0.1:4188/)，在「设置」中确认显示「可离线使用」，再断网、关页并重新打开。界面上的「本地模式」只代表文字在本机处理。安装到手机或发布到静态站点请看[使用与部署指南](docs/guide.md)。

## 数据与隐私

- 抖音二维码在展开时由本机生成，只包含作者公开主页地址。外链使用固定网址，不附带编辑内容。断网时可复制链接，恢复联网后不会自动打开。
- 宽屏状态栏的 GitHub Star 数来自带日期的快照，离线时隐藏。应用运行时不向 GitHub 查询 Star 数。
- 应用只持久化外观和减少动态偏好。Service Worker 仅缓存构建清单里的静态文件。
- [BB1](src/core/secure/index.ts) 使用 Web Crypto，按 PBKDF2-HMAC-SHA-256 派生密钥，再用 AES-256-GCM 加密。每次加密都生成新的盐和 IV，同一段文字重复加密会得到不同密文。
- 切到后台会清除口令和解密结果。后台的待加密草稿最多保留 60 秒。系统剪贴板、截图和密码管理器仍可能留下副本。项目未经独立安全审计。

[BB1 格式与使用限制](docs/guide.md#隐私与-bb1) · [公开测试向量](qa/vectors.json) · [浏览器测试与复验步骤](docs/qa/README.md)

## 工程导航

由 React、TypeScript 和 Vite 构建，使用 Vitest 与 Playwright 测试。在本机预览运行期间，另开终端执行 `npm run test:links` 可以检查快捷方式、二维码、离线提示和双皮肤布局。浏览器安装与完整命令见[复验步骤](docs/qa/README.md#如何复验)。

| 从这里开始 | 可以找到 |
| --- | --- |
| [转换引擎](src/core) | 编解码、古典密码与演示、BB1 协议 |
| [应用状态](src/app) · [编辑器](src/components/Editor.tsx) | 转换任务、剪贴板、口令生命周期和输入交互 |
| [主题](src/themes) · [像素信箱](src/mascot) | 桌面与移动布局、分层 SVG 和动画状态机 |
| [作者配置](src/app/author.ts) · [关于窗口](src/components/About.tsx) · [快捷链接](src/components/Links.tsx) | 公开地址、Star 快照、本地二维码、Dock 和离线提示 |
| [离线支持](src/platform) · [构建工具](tools) | 安装、缓存、更新和资源生成 |
| [测试](tests) | 单元、端到端、离线和视觉验证 |

**Sharky** · [GitHub](https://github.com/SharkyTang) · [抖音主页](https://www.douyin.com/user/MS4wLjABAAAAz7MazCRkwNHJjazQ1ZY_JJ4BGJ2i66A0thya-NtlHUY) · [反馈问题](https://github.com/SharkyTang/BlackBox/issues)

项目采用 [MIT 许可](LICENSE)。图形、字体及第三方依赖的来源见[素材说明](docs/assets/README.md)。
