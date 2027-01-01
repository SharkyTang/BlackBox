<p align="center">
  <img src="public/icons/192.png" width="92" alt="BLACKBOX 像素信箱">
</p>
<h1 align="center">BLACKBOX</h1>
<p align="center">
  一台装在浏览器里的复古密码机<br>
  Windows XP Luna · Mac OS X Aqua · 离线 PWA
</p>

把「晚安」写成十六进制，你会得到 `E6 99 9A E5 AE 89`。点一下交换键，六个字节又变回两个汉字。想看密码机如何工作，可以转动凯撒字母盘，或观察恩尼格玛每输入一个字母时转子的位置变化。

BLACKBOX 在你的设备上处理文字，无需注册或连接转换服务。电脑、平板和手机共用一套工具，首次加载生产版并完成缓存后可以断网使用。

| Windows XP Luna | Mac OS X Aqua |
| :---: | :---: |
| [![XP 桌面下的 HEX 编码，晚安转为六个字节](docs/preview/xp-desktop-fun.png)](docs/preview/xp-desktop-fun.png) | [![Aqua 桌面下的 HEX 编码，晚安转为六个字节](docs/preview/aqua-desktop-fun.png)](docs/preview/aqua-desktop-fun.png) |

<details>
<summary>查看手机界面与像素信箱</summary>

<p align="center">
  <a href="docs/preview/xp-mobile-secure.png"><img src="docs/preview/xp-mobile-secure.png" width="40%" alt="XP 手机界面，解密公开测试消息"></a>
  <a href="docs/preview/aqua-mobile-secure.png"><img src="docs/preview/aqua-mobile-secure.png" width="40%" alt="Aqua 手机界面，解密公开测试消息"></a>
</p>

小信箱会在空闲时眨眼，输入时探头，加密时吞信，解密时吐信，复制成功时举旗，口令验证失败时给出提示。启用「减少动态」可切换为静态反馈。

[查看六帧动作图](docs/preview/frames.png) · [下载动效短片（MP4，6.76 秒）](docs/preview/mailbox.mp4) · [浏览全部 12 张界面截图](docs/qa/README.md#界面截图)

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

- 应用只持久化外观和减少动态偏好。Service Worker 仅缓存构建清单里的静态文件。
- [BB1](src/core/secure/index.ts) 使用 Web Crypto，按 PBKDF2-HMAC-SHA-256 派生密钥，再用 AES-256-GCM 加密。每次加密都生成新的盐和 IV，同一段文字重复加密会得到不同密文。
- 切到后台会清除口令和解密结果。后台的待加密草稿最多保留 60 秒。系统剪贴板、截图和密码管理器仍可能留下副本。项目未经独立安全审计。

[BB1 格式与使用限制](docs/guide.md#隐私与-bb1) · [公开测试向量](qa/vectors.json) · [浏览器测试与复验步骤](docs/qa/README.md)

## 工程导航

由 React、TypeScript 和 Vite 构建，使用 Vitest 与 Playwright 测试。

| 从这里开始 | 可以找到 |
| --- | --- |
| [转换引擎](src/core) | 编解码、古典密码与演示、BB1 协议 |
| [应用状态](src/app) · [编辑器](src/components/Editor.tsx) | 转换任务、剪贴板、口令生命周期和输入交互 |
| [主题](src/themes) · [像素信箱](src/mascot) | 桌面与移动布局、分层 SVG 和动画状态机 |
| [离线支持](src/platform) · [构建工具](tools) | 安装、缓存、更新和资源生成 |
| [测试](tests) | 单元、端到端、离线和视觉验证 |

项目采用 [MIT 许可](LICENSE)。图形、字体及第三方依赖的来源见[素材说明](docs/assets/README.md)。
