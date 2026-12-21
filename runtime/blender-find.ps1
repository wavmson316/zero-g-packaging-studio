param([string]$Mode)
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
if($Mode -eq 'pick'){
 Add-Type -AssemblyName System.Windows.Forms
 $d=New-Object System.Windows.Forms.OpenFileDialog
 $d.Filter='Blender|blender.exe'
 if($d.ShowDialog() -eq 'OK'){$d.FileName}
 return
}
$ErrorActionPreference='SilentlyContinue'
Get-Command blender.exe -All|ForEach-Object{$_.Source}
Get-ItemProperty 'HKLM:/Software/Microsoft/Windows/CurrentVersion/Uninstall/*','HKCU:/Software/Microsoft/Windows/CurrentVersion/Uninstall/*'|Where-Object DisplayName -Match '^Blender'|ForEach-Object{if($_.InstallLocation){Join-Path $_.InstallLocation 'blender.exe'}}
$bases=@("$env:LOCALAPPDATA\Programs","$PSScriptRoot\..\Tools","$PSScriptRoot\..")
foreach($d in [System.IO.DriveInfo]::GetDrives()){
 if($d.DriveType -eq 'Fixed' -and $d.IsReady){
  foreach($part in '','Program Files','Tools','Apps','SteamLibrary\steamapps\common'){$bases+=($d.Name+$part)}
 }
}
foreach($base in $bases){
 foreach($pattern in 'Blender*\blender.exe','Blender Foundation\Blender*\blender.exe','Blender\Blender*\blender.exe'){
  Get-Item -Path (Join-Path $base $pattern)|ForEach-Object{$_.FullName}
 }
}
