# ZeroG Web · UGREEN DX4600 部署

这是给 macOS、Windows 和 Linux 浏览器使用的局域网版本。它和 Windows 绿色版共用项目格式，但不依赖 Windows Forms、WebView2 或 `ZeroG.exe`。

## Docker Compose

在 NAS 上准备一个空目录，把仓库中的 `Dockerfile`、`docker-compose.yml` 和 `runtime/` 放进去，然后创建 `.env`：

```dotenv
ZERO_G_ALLOWED_HOSTS=zero-g.local,192.168.1.50
ZERO_G_WEB_PASSWORD=请换成一条长密码
```

将 `192.168.1.50` 换成 NAS 的局域网地址。随后运行：

```bash
docker compose up -d --build
```

浏览器访问 `http://192.168.1.50:58176/`。第一次启动会创建 `nas-data/Projects`，项目和素材会留在这个目录中。

## NAS 资源建议

- 4 GB 内存可以运行基础编辑；8 GB 更适合同时打开项目和进行图片检查。
- 建议只允许局域网访问，或在 NAS 反向代理上启用 HTTPS。
- AI 请求使用外部服务账户，DX4600 不负责本地大模型推理。
- Blender 渲染暂不放入 Web 容器；需要时把 Blender 放到单独的渲染电脑。
- 先用一台 Mac 和一台 Windows 电脑测试工程保存、导出和备份，再给团队开放。

## 当前 Web 版边界

第一阶段提供项目库、图层编辑、展开图、3D 折叠、材质预览、印前检查和浏览器访问。Windows 版才包含设备授权、托盘程序、桌面 MCP 菜单和本机 Blender 文件选择器。
