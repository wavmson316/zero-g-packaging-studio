# 零重力包装设计实验室 · 网页版 6.5.6 / Windows 版 6.5.1

[English](README.md) · **[下载 Windows 绿色版](https://github.com/wavmson316/zero-g-packaging-studio/releases/download/v6.5.1/ZeroG-Studio-V6.5.1-Windows-x64.zip)** · [观看 90 秒实机演示](https://wavmson316.github.io/zero-g-packaging-studio/index.html) · **[下载 Web 6.5.6 Docker 构建包](https://github.com/wavmson316/zero-g-packaging-studio/releases/tag/web-v6.5.6)**

**从平面图稿到立体纸盒** — 用一份需求探索三套包装设计。在展开图上改字，折成纸盒看接缝，再给字标加烫银，交付前逐面排查出血风险。

## 01 · 在展开图上直接改字

左侧按盒面展开图层，选中正面的 Fresh Blueberries，在右侧修改品名、字体和字号。蓝莓插画、品牌字标和底色各自独立，改一个字也能保留原来的构图。

![在展开图上直接改字](docs/edit.jpg)

### 观看 90 秒实机演示

[![观看 90 秒实机演示](docs/demo.webp)](https://wavmson316.github.io/zero-g-packaging-studio/index.html)

## 02 · 从 102 款归档盒型中挑结构

打开「新建项目 → 归档盒型」，按名称或编号搜索。在右侧切换成型和展开视图，核对尺寸、插舌和底部结构，再开始排版。

![从 102 款归档盒型中挑结构](docs/archive.jpg)

## 03 · 一份需求，三套可继续改的提案

按 Ctrl + J 打开助手，确认产品规格、受众和风格。AI 三案设计会从同一份需求书探索不同方向。蓝莓案例里，植物图鉴、美式农场和装饰艺术分别保存为独立工程，可以逐案修改、并排比较。

![一份需求，三套可继续改的提案](docs/lib2.jpg)

## 04 · 拖动折叠进度，看图案怎样绕过盒角

进入「材质与预览」，拖动右侧折叠进度条，或点击「播放折叠」。旋转成盒模型，逐面检查跨面插画能否接上、品名是否压到折线、侧面说明是否倒置。

![拖动折叠进度，看图案怎样绕过盒角](docs/fold.webp)

## 05 · 把烫银留给字标

先选纸张和覆膜，再把局部工艺关联到字标图层。旋转深绿色盒身，比较烫银与局部 UV 在不同光线下的反光，看看品牌名是否仍然清楚。

![把烫银留给字标](docs/silver.jpg)

## 06 · 交付前，定位出血风险

在「交付 → 风险与印前检查」按盒面和图层查看出血不足的位置。回到图稿修正，再分别导出给客户看的 RGB 评审稿和供结构核对的 DXF 刀模。

![交付前，定位出血风险](docs/proof.jpg)

## 用蓝莓案例试一遍

1. 准备 Windows 10/11 x64、.NET Framework 4.8 和 Microsoft Edge WebView2 Runtime。将 ZIP 完整解压到可写的本地目录，运行 `ZeroG-Studio/ZeroG.exe`。已包含 Node.js。
2. 下载 [方案 A](samples/BLUE-HILL/A.boxproj)、[方案 B](samples/BLUE-HILL/B.boxproj) 或 [方案 C](samples/BLUE-HILL/C.boxproj)，在软件里打开工程。
3. 选中正面品名，修改字体和字号。拖动折叠进度条，观察文字在成盒后是否靠近折线，再比较三套方案在货架上的辨识度。



首次启动开始连续 30 天试用。需要激活时，打开「设置 → 常规 → 设备授权」。AI 功能需自行配置服务账户，可能产生费用；使用 Blender 工作流需另行安装 Blender。请勿分享使用后的 `Data/` 和 `Agent/mcp.json`。

## 源码与编译

`launcher/` 是 Windows 启动器源码，`runtime/` 包含应用模块和预构建网页界面，`Agent/` 存放助手指令。绿色版提供 Node.js、已安装的依赖和 WebView2 库。在仓库根目录运行以下 PowerShell 命令可重编译启动器，目标请使用解压目录的副本，命令会覆盖其中的程序文件：

```powershell
.\launcher\build.ps1 -StudioDir .\ZeroG-Studio
```

OpenBox3D 与第三方组件分别遵循 [runtime/LICENSE](runtime/LICENSE) 和 [Notices](Notices/) 中的相应条款。工作室保留试用和设备授权机制。

## 更新提醒

从 6.5.1 起，软件启动时和每运行 24 小时检查 GitHub 最新正式版，也可右键托盘图标选择「检查更新」。发现新版后，确认即可打开发行页下载。请解压到新目录并保留旧工程。6.5 用户需先手动更新一次。


## Mac / NAS Web 版

Mac 用户无需安装 EXE。DX4600 Docker 部署说明见 [WEB-DEPLOY.md](WEB-DEPLOY.md)：浏览器访问 NAS 地址即可使用项目库、图层编辑、3D 折叠、材质预览和印前检查。

登录页支持申请账号，管理员在「用户管理」审批。每位成员独立保存项目、素材和 AI 配置。输入一次需求即可生成三份可编辑工程。支持图片和视频抽帧参考，可将素材拖到展开图或 3D 盒面。

管理员可选配[电脑端 MCP 连接](WEB-DEPLOY.md#连接电脑上的-codex-或-workbuddy)，在 Codex 或 WorkBuddy 里绑定网页工程、导入图片和执行印前检查。
