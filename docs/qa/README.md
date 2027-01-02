# BLACKBOX 测试与截图

[返回项目首页](../../README.md) · [使用与部署](../guide.md) · [测试向量](../../qa/vectors.json)

## 界面截图

下面是 Chromium 实际运行三种工具时截取的 12 个场景。桌面视口为 1536 × 1024，手机视口为 504 × 970，展开演示时按页面实际高度截取。解密场景使用仓库中的公开测试数据。

| 界面 | 趣味编码 | 凯撒密码与演示 | 口令解密 |
| --- | --- | --- | --- |
| XP 桌面 | [查看 HEX](../preview/xp-desktop-fun.png) | [查看字母盘](../preview/xp-desktop-classic.png) | [查看 BB1](../preview/xp-desktop-secure.png) |
| Aqua 桌面 | [查看 HEX](../preview/aqua-desktop-fun.png) | [查看字母盘](../preview/aqua-desktop-classic.png) | [查看 BB1](../preview/aqua-desktop-secure.png) |
| XP 手机 | [查看 HEX](../preview/xp-mobile-fun.png) | [查看字母盘](../preview/xp-mobile-classic.png) | [查看 BB1](../preview/xp-mobile-secure.png) |
| Aqua 手机 | [查看 HEX](../preview/aqua-mobile-fun.png) | [查看字母盘](../preview/aqua-mobile-classic.png) | [查看 BB1](../preview/aqua-mobile-secure.png) |

### 桌面、作者名片与动效

[XP 开始菜单与桌面快捷方式](../preview/xp-start.png) · [Aqua Dock 悬停效果](../preview/aqua-dock.png) · [XP 名片](../preview/xp-about.png) · [Aqua 名片](../preview/aqua-about.png)

[桌面操作录像](../preview/desktop-tour.mp4)长约 20 秒。依次展示 Aqua Dock 悬停、名片与二维码、取消清空、切换 XP、最小化、打开开始菜单和恢复输入内容。

[![信箱的眨眼、探头、吞信、吐信、举旗和口令错误提示](../preview/frames.png)](../preview/mailbox.mp4)

[像素信箱动效短片](../preview/mailbox.mp4)由实际操作触发，再逐帧采样 CSS 动画。视频为 25 fps、6.76 秒，空闲间隔经过压缩，不能用来测量加密耗时。

## 1.0.0 验证结果

生产构建 `61ba8a3ec39353a0`，macOS arm64，Node.js 26.0.0，npm 11.12.1。以下套件有重叠，分别列出结果。

| 项目 | 覆盖范围 | 结果 |
| --- | --- | --- |
| [单元测试](../../tests/unit) | 编解码、古典算法、BB1、信箱状态机、作者配置、未配置链接时的界面与公开向量 | 153 项通过 |
| [浏览器矩阵](../../tests/e2e/check.mjs) | Chromium 26 组、Firefox 6 组、WebKit 6 组皮肤与视口组合 | 38 组通过 |
| [作者与外链](../../tests/e2e/links.mjs) | XP 快捷方式、Aqua Dock、手机菜单、焦点恢复、二维码解码、复制与离线提示 | 15 组通过 |
| [布局](../../tests/e2e/author-layout.mjs) | 10 种视口 × 2 套皮肤，检查长文本计数、触摸区域、安全边距、弹窗和菜单 | 20 组通过 |
| [古典密码](../../tests/e2e/classic.mjs) | 桌面和手机两套皮肤下的六种工具与演示 | 24 个场景通过 |
| [补充交互](../../tests/e2e/interaction.mjs) | 剪贴板、键盘、旋转、切肤、长结果、减少动态与权限回退 | 8 组通过 |
| [口令和隐私](../../tests/e2e/privacy.mjs) | 往返、错误口令、消息完整性、并发操作、超时清除、存储和请求观察 | 10 组通过 |
| [离线与更新](../../tests/e2e/offline.mjs) | 只访问 HEX 后断网重开，首次使用 GBK、Worker、恩尼格玛和 BB1，检查更新与缓存隔离 | `/` 和 `/BLACKBOX/` 通过 |
| [PWA 安装](../../tests/e2e/install.mjs) | 临时 Chromium 用户目录，独立窗口在线和断网启动、HEX 转换、离线二维码与链接提示，结束时卸载 | 通过 |

外链测试拦截了 28 次导航请求，核对目标地址和参数，并用 jsQR 读回两套名片中的二维码。测试没有访问外部主页，也不验证第三方服务的在线状态。

手机和平板采用浏览器仿真。测试没有覆盖真实移动设备上的安装、系统剪贴板同步或实际托管站点。隐私检查覆盖脚本指定的路径，项目未经独立安全审计。

## 如何复验

在项目根目录运行以下命令。离线脚本会创建自己的临时回环服务。

```sh
npm ci
npm test
npm run build
npx playwright install chromium firefox webkit
node tests/e2e/offline.mjs
npm run preview -- --host 127.0.0.1 --port 4188 --strictPort
```

保留预览进程，在第二个终端切到同一目录。脚本默认访问 `http://127.0.0.1:4188/`。也可通过环境变量 `URL` 指定另一个本机预览地址。

```sh
npm run test:e2e
npm run test:links
node tests/e2e/classic.mjs
node tests/e2e/interaction.mjs
node tests/e2e/privacy.mjs
node tests/e2e/install.mjs
npm run test:visual
npm run test:author-visual
```

安装测试需要支持 PWA 调试接口的完整版 Chromium，可通过 `CHROME` 指定可执行文件。导出视频需安装支持 libx264 的 FFmpeg。运行 `node tests/visual/motion.mjs` 可导出信箱动效，支持通过 `FFMPEG` 指定程序路径。运行 `node tests/visual/author-tour.mjs` 可录制桌面操作，需能从命令行直接调用 `ffmpeg`。

### 视觉对照与输出

- 新的截图与测试记录写入 `docs/qa/` 并覆盖同名输出。项目首页引用的预览保存在独立的 [docs/preview](../preview) 目录。
- `npm run test:author-visual` 将作者名片、开始菜单、Dock 和二维码截图写入 `docs/qa/visuals/final/`。常规复验请保持 `REFERENCE` 未设置。
- 普通截图不需要设计原图。若另有 `01-XP.png`、`02-Aqua.png` 和 `03-Mobile.png`，可将环境变量 `REFERENCE` 设为三张原图所在目录，再运行 `npm run test:visual` 和 `node tests/visual/regions.mjs` 进行区域对照。
- `tests/e2e/gallery.mjs` 专门检查完整本地交付包的验收页，依赖该包内的 `docs/qa/index.html`、历轮对比图和原始记录。仓库保留该脚本，常规复验无需运行它。
