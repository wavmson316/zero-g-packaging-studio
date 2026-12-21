# ZeroG Packaging Studio V6.5.1

[简体中文](README.zh-CN.md) · [Download for Windows x64](https://github.com/wavmson316/zero-g-packaging-studio/releases/download/v6.5.1/ZeroG-Studio-V6.5.1-Windows-x64.zip) · [90-second demo · 1080p60](https://github.com/wavmson316/zero-g-packaging-studio/releases/download/v6.5-public/ZeroG-Packaging-Studio-V6.5-1080p.mp4)

Design a folding carton and see how the artwork wraps around it. Start with one brief, compare three design directions, then edit the type and fold the dieline into a 3D box. Rotate it to inspect seams, preview foil and spot UV, and check readability at shelf size before preflight.

[![Watch the Blue Hill packaging walkthrough](cover.jpg)](https://github.com/wavmson316/zero-g-packaging-studio/releases/download/v6.5-public/ZeroG-Packaging-Studio-V6.5-1080p.mp4)

[Storyboard](storyboard.jpg) · [Chinese subtitles](zh-CN.srt) · [User guide in Chinese](README.txt)

## Try the Blue Hill project

1. On Windows 10/11 x64 with .NET Framework 4.8 and Microsoft Edge WebView2 Runtime, extract the entire ZIP to a writable local folder. Run `ZeroG-Studio/ZeroG.exe`. Node.js is included.
2. Download [A](samples/BLUE-HILL/A.boxproj), [B](samples/BLUE-HILL/B.boxproj) or [C](samples/BLUE-HILL/C.boxproj) and open it in the studio.
3. Change the product name on the front panel, then move the fold slider to check how close the text sits to the crease. Compare the three designs at shelf size.

![Blue Hill design comparison](samples/BLUE-HILL/Compare.png)

The 30-day trial starts on first launch. For activation, open Settings → General → Device authorization. AI features require your own service account and may incur fees. Install Blender separately for Blender workflows. Keep `Data/` and `Agent/mcp.json` private.

## Source and build

`launcher/` contains the Windows launcher, `runtime/` the application modules and bundled web interface, and `Agent/` the assistant instructions. The release ZIP supplies Node.js, installed packages and WebView2 libraries. To rebuild the launcher, point PowerShell at a **copy** of the extracted folder. This replaces its executable:

```powershell
.\launcher\build.ps1 -StudioDir .\ZeroG-Studio
```

The OpenBox3D license and third-party terms are in [runtime/LICENSE](runtime/LICENSE) and [Notices](Notices/). These terms apply to their respective components. The studio retains its trial and activation requirements.

## Update notifications

Starting with 6.5.1, the studio checks GitHub's latest stable release on launch and every 24 hours while running. Right-click the tray icon to check manually. Updates open in your browser with your consent. Extract into a new folder and keep your projects. Users on 6.5 must download 6.5.1 manually once.

