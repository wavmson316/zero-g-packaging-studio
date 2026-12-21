param([Parameter(Mandatory=$true)][string]$StudioDir)
$ErrorActionPreference='Stop'
$cs="$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319/csc.exe"
$ref=(Resolve-Path -LiteralPath $StudioDir).Path
& $cs /nologo /codepage:65001 /target:winexe /platform:x64 "/win32icon:$PSScriptRoot\studio.ico" "/win32manifest:$PSScriptRoot\studio.manifest" /optimize+ "/out:$ref\ZeroG.exe" "/reference:$ref\Microsoft.Web.WebView2.Core.dll" "/reference:$ref\Microsoft.Web.WebView2.WinForms.dll" /reference:System.Security.dll /reference:System.Net.Http.dll /reference:System.Web.Extensions.dll "$PSScriptRoot\Studio.cs" "$PSScriptRoot\License.cs"
if($LASTEXITCODE){throw 'compile'}
(Get-Item "$ref\ZeroG.exe").VersionInfo.FileVersion
