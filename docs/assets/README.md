# 美术与依赖来源

| 内容 | 来源与处理 | 位置 |
|---|---|---|
| 两套桌面横幅和手机横幅 | 项目的三张 UI 定稿，单独取出两台 CRT、云、信件和树的装饰区 | src/assets/*-banner.png |
| 图标 | 同一批定稿内的铅笔、信封、锁、交换、粘贴、清空、复制、调色板、齿轮、眼睛、任务栏和 Dock 等图形，逐个分离，控件文字和行为均由程序生成 | src/assets/*.png |
| 壁纸 | 定稿窗口外露出的天空、草地、波纹窄条与本地样式衔接，最小化后露出的区域为补绘 | src/assets/*-left、right、top、base、wave*.png 与 src/themes |
| 信箱 | 按三个比例绘制分层 SVG，状态机与动画独立于皮肤 | src/mascot，tools/icons.mjs，public/icons，src/assets/mini.png |
| XP 字标 | 手绘 B、L、A、C、K、O、X 七个字形，作为真正的 BLACKBOX 文字排版 | tools/wordmark.py 与 src/assets/wordmark.woff |
| 其他字体 | 本机宋体、Tahoma、PingFang SC、Lucida Grande、Helvetica、Courier New 等系统字体及回退，不分发系统字库 | src/themes |
| 信号演示 | 参数和步骤取自本地计算，独立渲染的字母盘与配对表 | src/core/classic |

工程内已有全部运行素材。可用 `node tools/assets.mjs /path/to/BLACKBOX-Handoff/reference` 从原始 PNG 重取装饰图，用 `node tools/icons.mjs` 重建图标，用装有 fontTools 的 Python 运行 `tools/wordmark.py` 重建字标。正常构建无需这些额外步骤。

运行时仅打包 React、React DOM 及其本地依赖。GBK 使用浏览器的 WHATWG 解码表建立离线反向索引，逐次核对往返。无远程字体、图标服务、转换 API 或埋点。依赖版本及许可见 package-lock.json 和安装后各包的 LICENSE。

原始 UI 参考图未随仓库分发。项目的 [MIT 许可](../../LICENSE) 见仓库根目录。参考图所含系统标识、第三方图形及商标的对外分发授权未经独立核验。复用这些素材前请核对相应权利。
