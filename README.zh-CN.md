# 零重力包装设计实验室 V6.5.1

[English](README.md) · [下载 Windows x64 绿色版](https://github.com/wavmson316/zero-g-packaging-studio/releases/download/v6.5.1/ZeroG-Studio-V6.5.1-Windows-x64.zip) · [90 秒演示 · 1080p60](https://github.com/wavmson316/zero-g-packaging-studio/releases/download/v6.5-public/ZeroG-Packaging-Studio-V6.5-1080p.mp4)

同一盒蓝莓，做成植物图鉴、美式农场和装饰艺术三种风格，摆上货架会有什么差别？从一份需求书出发，比较三套提案，修改文字图层，再把展开图折成立体纸盒。旋转盒身检查跨面图案是否对齐，预览烫银、局部 UV 等工艺，最后通过货架缩略图和印前检查复核设计。

[![观看蓝莓包装设计演示](cover.jpg)](https://github.com/wavmson316/zero-g-packaging-studio/releases/download/v6.5-public/ZeroG-Packaging-Studio-V6.5-1080p.mp4)

[镜头一览](storyboard.jpg) · [中文字幕](zh-CN.srt) · [使用说明](README.txt)

## 用蓝莓案例试一遍

1. 准备 Windows 10/11 x64、.NET Framework 4.8 和 Microsoft Edge WebView2 Runtime。将 ZIP 完整解压到可写的本地目录，运行 `ZeroG-Studio/ZeroG.exe`。已包含 Node.js。
2. 下载 [方案 A](samples/BLUE-HILL/A.boxproj)、[方案 B](samples/BLUE-HILL/B.boxproj) 或 [方案 C](samples/BLUE-HILL/C.boxproj)，在软件里打开工程。
3. 选中正面品名，修改字体和字号。拖动折叠进度条，观察文字在成盒后是否靠近折线，再比较三套方案在货架上的辨识度。

![三套蓝莓包装方案](samples/BLUE-HILL/Compare.png)

首次启动开始连续 30 天试用。需要激活时，打开「设置 → 常规 → 设备授权」。AI 功能需自行配置服务账户，可能产生费用；使用 Blender 工作流需另行安装 Blender。请勿分享使用后的 `Data/` 和 `Agent/mcp.json`。

## 源码与编译

`launcher/` 是 Windows 启动器源码，`runtime/` 包含应用模块和预构建网页界面，`Agent/` 存放助手指令。绿色版提供 Node.js、已安装的依赖和 WebView2 库。在仓库根目录运行以下 PowerShell 命令可重编译启动器，目标请使用解压目录的副本，命令会覆盖其中的程序文件：

```powershell
.\launcher\build.ps1 -StudioDir .\ZeroG-Studio
```

OpenBox3D 与第三方组件分别遵循 [runtime/LICENSE](runtime/LICENSE) 和 [Notices](Notices/) 中的相应条款。工作室保留试用和设备授权机制。

## 更新提醒

从 6.5.1 起，软件启动时和每运行 24 小时检查 GitHub 最新正式版，也可右键托盘图标选择「检查更新」。发现新版后，确认即可打开发行页下载。请解压到新目录并保留旧工程。6.5 用户需先手动更新一次。

