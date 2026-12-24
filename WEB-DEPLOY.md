# ZeroG Web · UGREEN DX4600 部署

这是给 macOS、Windows 和 Linux 浏览器使用的局域网版本。它和 Windows 绿色版共用项目格式，但不依赖 Windows Forms、WebView2 或 `ZeroG.exe`。

## Docker Compose

在 NAS 上准备一个空目录，把仓库中的 `Dockerfile`、`docker-compose.yml` 、`Agent/` 和 `runtime/` 放进去，然后创建 `.env`：

```dotenv
ZERO_G_ALLOWED_HOSTS=zero-g.local,192.168.1.50
ZERO_G_WEB_PASSWORD=admin
```

将 `192.168.1.50` 换成 NAS 的局域网地址。随后运行：

```bash
docker compose up -d --build
```

浏览器访问 `http://192.168.1.50:58176/`。第一次启动会创建 `nas-data/Projects`，项目和素材会留在这个目录中。

## 从旧版升级

先备份原有的 `nas-data/` 和 `.env`。在原 Compose 项目目录更新构建文件、`runtime/` 和 `Agent/`，保留原数据目录和挂载路径。运行 `docker compose up -d --build`，待服务就绪后刷新浏览器。

## 注册、审批和用户目录

管理员完成首次登录后，成员可在登录页选择「注册账号」。管理员打开顶栏「用户管理」或访问 `/admin`，在「待审批」中批准或拒绝申请。管理员可以暂停注册、停用成员或重新启用账号，停用会保留个人数据。注册和审批属于应用自身的账号系统，不会创建 NAS 系统用户。

批准后，系统在持久化数据目录下建立 `Users/账号名-编号/`。其中 `Projects/` 存放工程、图片和回收站，`Materials/` 保存素材中心内容，`Assistant/` 保存个人模型配置，`Studio/` 保存三案等任务。账号状态与密码摘要保存在独立的 `Account/` 中。管理员沿用旧版目录。聊天记录和未保存的浏览器草稿按账号区分，仍保存在使用的浏览器中。

不要将整个 `nas-data` 目录共享给普通成员。请备份整个数据卷，包括 `Account/` 和 `Users/`。每个活跃成员会使用独立的工作进程，空闲后自动回收。

## 登录与 AI 助手

初始账号为 `admin`，默认初始密码为 `admin`，可以在首次运行前用 `ZERO_G_WEB_PASSWORD` 指定其他初始密码。首次登录必须设置至少 5 位的新密码。此后从顶栏「用户管理」修改，密码摘要保存在 `nas-data/Account`；修改环境变量不会覆盖已设密码。请在开放给其他设备前完成首次设置。

打开「设置 → 模型与中转站 → 语言模型」，填写名称、兼容接口地址、模型 ID 和密钥。需要多个服务时，点击「添加中转站」，选择要使用的中转站后点「保存配置」。回到设计页，点击「AI 设计」或按 Ctrl J 测试对话。生成插画需另配生图服务。NAS 不会自动使用电脑上的 Codex 或 WorkBuddy。服务端以权限受限的文件保存密钥（`nas-data/Assistant/providers.json`，未加密），请限制数据目录和备份的访问权限。局域网 HTTP 不加密传输，限可信网络使用。

## Web 6.5.6 使用提示

- 在「AI 三案设计」中输入产品、尺寸和风格。发送后可直接比较 A、B、C 三份工程。启用插画时，最多会额外发起 3 次生图请求。未配置生图服务也能生成可编辑的图文方案。
- 在「自由聊天与改稿」中点击「参考」。视频在浏览器本地按时间顺序提取 4 帧，不上传视频文件或音频。参考画面随本轮请求发送给所选模型。模型需支持图片输入。
- 在「素材中心」中上传、分类和预览图片，或通过生图服务制作插画。纯色背景抠图与 2×、4× 插值锐化另存为副本。可以直接拖到展开图或 3D 预览的盒面，也可以在盒面图上选择位置。

## NAS 资源建议

- 4 GB 内存可以运行基础编辑；8 GB 更适合同时打开项目和进行图片检查。
- 建议只允许局域网访问，不要直接暴露到公网。
- AI 请求使用外部服务账户，DX4600 不负责本地大模型推理。
- Blender 渲染暂不放入 Web 容器；需要时把 Blender 放到单独的渲染电脑。
- 先用一台 Mac 和一台 Windows 电脑测试工程保存、导出和备份，再给团队开放。

## 当前 Web 版边界

第一阶段提供项目库、图层编辑、展开图、3D 折叠、材质预览、印前检查和浏览器访问。Windows 版才包含设备授权、托盘程序、桌面 MCP 菜单和本机 Blender 文件选择器。

## 连接电脑上的 Codex 或 WorkBuddy

从 Web 6.5.5 起，可选配容器 MCP 连接。浏览器继续访问网页端口，客户端使用标准输入输出（stdio）。启用多用户后，容器 MCP 仅连接原管理员项目库，成员账号没有对应的外部 MCP 入口。浏览器里的「外部 MCP」显示连接提示。网页「AI 设计」使用 NAS 设置的模型服务。

### 管理员设置

1. 在 Compose 项目的 `.env` 里加上下面两项。把示例地址换成浏览器实际使用的地址，并在 `ZERO_G_ALLOWED_HOSTS` 中包含该主机名或 IP。

   ```dotenv
   ZERO_G_CONTAINER_MCP=1
   ZERO_G_BROWSER_ORIGIN=http://192.168.1.50:58176
   ```

2. 运行 `docker compose up -d --build` 后用 `docker compose ps` 查看容器名称。默认关闭的 MCP 在启用后只监听容器内的 Unix 套接字，不需要开放额外的 MCP 网络端口。
3. 管理员可用下面的命令连接。把 `zero-g-nas` 换成本机配置好的 SSH 主机别名，把 `zero-g-web-1` 换成实际容器名称。

   ```sh
   ssh -T -o BatchMode=yes zero-g-nas docker exec -i zero-g-web-1 node mcp-stdio.mjs
   ```

   此命令会等待 MCP 消息。首次连接前由管理员核对 SSH 主机身份，配置非交互式登录。不要把密码或私钥内容写进客户端配置。
4. 管理员接入时，请配置只允许执行 `docker exec -i zero-g-web-1 node mcp-stdio.mjs` 的专用 SSH 入口，禁用交互终端和转发。不要分发 NAS 管理员账号或授予普通用户 Docker 管理权限。以下示例假定 `zero-g-mcp` 已指向这个受限入口。无法提供受限入口时，请用网页助手。**此连接可访问管理员项目库中的所有工程，并能使用管理员配置的生图额度。** 请勿将此连接分发给普通成员。网页账号和 MCP 连接分别授权，退出网页不会关闭独立的 MCP 客户端。需要停用时撤销入口，并把开关改回 0 后重建服务。

### 客户端配置

Codex 在电脑上的终端执行一次，随后新开对话。

```sh
codex mcp add zero-g -- ssh -T -o BatchMode=yes zero-g-mcp
```

WorkBuddy 在 MCP 设置中合并以下条目，保留已有配置。Mac 可将 `ssh` 写为 `/usr/bin/ssh`。

```json
{
  "mcpServers": {
    "zero-g": {
      "command": "ssh",
      "args": ["-T", "-o", "BatchMode=yes", "zero-g-mcp"]
    }
  }
}
```

### 设计和检查

在浏览器打开目标工程，等到显示「已保存」，保持该页打开。在电脑的 AI 客户端中可以这样说。

> 用 zero-g 的 box3d_context 列出工作台，确认项目名称和 ID 后用 box3d_bind 绑定。先读工程，告诉我正面标题和图片的尺寸。预检标题放大 10% 的方案，等我确认再应用。完成后核对网页同步回执，运行 box3d_inspect 检查图片分辨率、出血和印前问题。

同一标签页一次只绑定一个任务。要换客户端，先在工作台中解除绑定。如果有多个候选标签页，请明确指定目标。数据检查无法替代折叠预览、实物打样和视觉验收。

### 图片素材

- **电脑生图**　让电脑上的工具生成 PNG、JPEG 或 WebP，将成品放入共享的 `nas-data/MCP-Inbox/` 文件夹。管理员可只给素材文件夹开放写入权限。让助手用 `box3d_import_image` 传入相对文件名，例如 `leaf.png`。单张不超过 50 MB。用返回的 `layerImage` 新建图片层，选择工程实际面板，再用 `box3d_prepare` 预检、`box3d_apply` 应用。
- **NAS 调用生图服务**　在网页里配置生图模型。确认允许消费额度后，助手可用 `generate_image` 生成素材，`list_assets` 查找素材，`place_asset` 生成放置计划。检查面板、尺寸和位置后再应用。服务商可能按调用计费。
- **手动导入**　没有 MCP 权限的用户可直接在图稿页添加本地图片图层。

## Web 6.5.6 accounts and upgrades

Back up `nas-data/` and `.env` before updating. Keep the existing data mount and Compose project directory, replace the application files, and run `docker compose up -d --build`. The administrator keeps the original data paths. Members can apply at `/register` once the administrator has completed first-time setup. Approve or reject requests at `/admin`. Approved users receive separate directories under `nas-data/Users/` for projects, media, AI settings and design jobs. Disabling a user retains their files. Unsaved drafts and chat history are scoped to the account in the current browser. Keep the data volume private, including provider settings and account records.

## Desktop MCP clients

MCP is opt-in. Enable `ZERO_G_CONTAINER_MCP=1`, set `ZERO_G_BROWSER_ORIGIN` to the browser URL, and rebuild the Compose service. The MCP transport uses a private Unix socket inside the Linux container. Configure a restricted SSH entry that runs only the container command shown above. The Codex and WorkBuddy examples assume this entry is named `zero-g-mcp`. This connection uses the administrator’s project library and image service account. It can incur charges. Keep it restricted to administrators. Never distribute NAS administrator credentials.

Open and save the project in a browser. Use `box3d_context` and `box3d_bind` to select the tab, then read the current revision, prepare and apply edits, check the browser acknowledgement and run `box3d_inspect`. For local artwork, put a static PNG, JPEG or WebP in `nas-data/MCP-Inbox/` and pass its relative filename to `box3d_import_image`. For provider-generated images, configure the image service on the NAS and authorize charges before using `generate_image` and `place_asset`.
