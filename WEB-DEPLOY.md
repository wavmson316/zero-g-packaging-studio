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

## 登录与 AI 助手

初始账号为 `admin`，默认初始密码为 `admin`，可以在首次运行前用 `ZERO_G_WEB_PASSWORD` 指定其他初始密码。首次登录必须设置至少 5 位的新密码。此后从顶栏“账号”修改，密码摘要保存在 `nas-data/Account`；修改环境变量不会覆盖已设密码。请在开放给其他设备前完成首次设置。

打开“AI 助手 → 设置 → 模型与中转站”，填写兼容接口地址、模型 ID 和密钥，保存后测试对话。生成插画需另配生图服务。NAS 不会自动使用电脑上的 Codex 或 WorkBuddy。服务端以权限受限的文件保存密钥（`nas-data/Assistant/providers.json`，未加密），请限制数据目录和备份的访问权限。局域网 HTTP 不加密传输，限可信网络使用。

## NAS 资源建议

- 4 GB 内存可以运行基础编辑；8 GB 更适合同时打开项目和进行图片检查。
- 建议只允许局域网访问，不要直接暴露到公网。
- AI 请求使用外部服务账户，DX4600 不负责本地大模型推理。
- Blender 渲染暂不放入 Web 容器；需要时把 Blender 放到单独的渲染电脑。
- 先用一台 Mac 和一台 Windows 电脑测试工程保存、导出和备份，再给团队开放。

## 当前 Web 版边界

第一阶段提供项目库、图层编辑、展开图、3D 折叠、材质预览、印前检查和浏览器访问。Windows 版才包含设备授权、托盘程序、桌面 MCP 菜单和本机 Blender 文件选择器。
