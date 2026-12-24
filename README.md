# ZeroG Packaging Studio · Web 6.5.6 / Windows 6.5.1

[简体中文](README.zh-CN.md) · **[Download for Windows](https://github.com/wavmson316/zero-g-packaging-studio/releases/download/v6.5.1/ZeroG-Studio-V6.5.1-Windows-x64.zip)** · [Watch the 90-second tour](https://wavmson316.github.io/zero-g-packaging-studio/en.html) · **[Download Web 6.5.6 for Docker](https://github.com/wavmson316/zero-g-packaging-studio/releases/tag/web-v6.5.6)**

**From flat artwork to a folded carton** — Explore three directions from a single brief. Edit the type, fold the carton, check the seams and preview foil before reviewing bleed panel by panel.

## 01 · Edit type on the dieline

Select Fresh Blueberries under the front panel and edit the text, font or size in the inspector. The berries, wordmark and background stay on separate layers, so a copy change leaves the illustration intact.

![Edit type on the dieline](docs/edit.jpg)

### Watch the 90-second tour

[![Watch the 90-second tour](docs/demo.webp)](https://wavmson316.github.io/zero-g-packaging-studio/en.html)

## 02 · Explore 102 carton structures

Open New Project and search the archive by name or code. Switch between the assembled box and flat layout to check dimensions, tabs and the base before placing artwork.

![Explore 102 carton structures](docs/archive.jpg)

## 03 · One brief, three editable proposals

Press Ctrl + J to brief the assistant on the product, audience and style. The AI workflow explores three directions. For Blue Hill, botanical illustration, American farm graphics and Art Deco become separate projects you can revise and compare.

![One brief, three editable proposals](docs/lib2.jpg)

## 04 · Watch the artwork wrap around corners

In Materials & Preview, drag the fold slider or play the entire fold. Rotate the carton to spot a broken seam, a title too close to a crease or an upside-down side panel.

![Watch the artwork wrap around corners](docs/fold.webp)

## 05 · Apply foil just to the wordmark

Choose paper and lamination, then assign a finish to the wordmark layer. Turn the dark green carton under the light to compare silver foil and spot UV and see when the brand name becomes hard to read.

![Apply foil just to the wordmark](docs/silver.jpg)

## 06 · Locate bleed issues before handoff

In Delivery, inspect bleed warnings by panel and layer. Correct the artwork, then export an RGB proof for client review and a DXF dieline for structural checks.

![Locate bleed issues before handoff](docs/proof.jpg)

## Try the Blue Hill project

1. On Windows 10/11 x64 with .NET Framework 4.8 and Microsoft Edge WebView2 Runtime, extract the entire ZIP to a writable local folder. Run `ZeroG-Studio/ZeroG.exe`. Node.js is included.
2. Download [A](samples/BLUE-HILL/A.boxproj), [B](samples/BLUE-HILL/B.boxproj) or [C](samples/BLUE-HILL/C.boxproj) and open it in the studio.
3. Change the product name on the front panel, then move the fold slider to check how close the text sits to the crease. Compare the three designs at shelf size.



The 30-day trial starts on first launch. For activation, open Settings → General → Device authorization. AI features require your own service account and may incur fees. Install Blender separately for Blender workflows. Keep `Data/` and `Agent/mcp.json` private.

## Source and build

`launcher/` contains the Windows launcher, `runtime/` the application modules and bundled web interface, and `Agent/` the assistant instructions. The release ZIP supplies Node.js, installed packages and WebView2 libraries. To rebuild the launcher, point PowerShell at a **copy** of the extracted folder. This replaces its executable:

```powershell
.\launcher\build.ps1 -StudioDir .\ZeroG-Studio
```

The OpenBox3D license and third-party terms are in [runtime/LICENSE](runtime/LICENSE) and [Notices](Notices/). These terms apply to their respective components. The studio retains its trial and activation requirements.

## Update notifications

Starting with 6.5.1, the studio checks GitHub's latest stable release on launch and every 24 hours while running. Right-click the tray icon to check manually. Updates open in your browser with your consent. Extract into a new folder and keep your projects. Users on 6.5 must download 6.5.1 manually once.


## Mac and NAS Web edition

Mac users do not need the Windows EXE. See [WEB-DEPLOY.md](WEB-DEPLOY.md) to run the browser edition on a DX4600 Docker host for project library, layer editing, 3D folding, materials and preflight.

Members can request an account from the login screen. Once approved, each member gets a separate workspace for projects, artwork and AI settings. Generate three editable designs from one brief, attach images or video frames for reference, and drag artwork onto a flat or folded carton.

Administrators can enable [desktop MCP access](WEB-DEPLOY.md#desktop-mcp-clients) for project edits, artwork import and preflight checks.
