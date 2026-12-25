import {execFile} from 'node:child_process'
import {chmod, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {promisify} from 'node:util'

const execute = promisify(execFile)

// A raw browser download loses the executable bit. Store the single command
// uncompressed with its Unix mode so Archive Utility can restore it.
export async function macLauncher(profile, client) {
  const dir = await mkdtemp(path.join(tmpdir(), 'zg-mac-'))
  const name = 'ZeroG-Link.command'
  try {
    const command = [
      '#!/bin/bash',
      'set -eu',
      'umask 077',
      'cd "$HOME"',
      'mkdir -p .zero-g/devices',
      'shopt -s nullglob',
      'find_python() {',
      '  for py in "$1"/Contents/Resources/*/python/bin/python3.*; do',
      '    if [[ -x "$py" && -f "$py" && "$py" =~ /python3\\.[0-9]+$ ]]; then',
      '      python="$py"',
      '      return 0',
      '    fi',
      '  done',
      '  return 1',
      '}',
      'python=""',
      'for app in /Applications/Blender*.app "$HOME"/Applications/Blender*.app; do',
      '  if find_python "$app"; then break; fi',
      'done',
      'if [[ -z "$python" ]]; then',
      '  app=$(/usr/bin/osascript -e \'POSIX path of (choose file of type {"com.apple.application-bundle"} with prompt "请选择 Blender.app")\')',
      '  if ! find_python "${app%/}"; then echo "未找到 Blender 自带的 Python，请检查安装目录。"; exit 1; fi',
      'fi',
      'script="$HOME/.zero-g/devices/'+profile+'.py"',
      'tmp=$(mktemp "$script.XXXXXXXX")',
      'trap \'rm -f "$tmp"\' EXIT',
      'cat > "$tmp" <<\'ZERO_G_PYTHON_END\'',
      client,
      'ZERO_G_PYTHON_END',
      'mv "$tmp" "$script"',
      'exec "$python" -I -u "$script" auto '+profile,
      ''
    ].join('\n')
    const file = path.join(dir, name)
    await writeFile(file, command)
    await chmod(file, 0o755)
    const {stdout} = await execute('tar', ['-cf', '-', '-C', dir, name], {encoding:'buffer'})
    // Windows tar derives permissions from NTFS and ignores chmod's execute bits.
    if (stdout.toString('ascii',0,name.length)!==name) throw Error('启动器格式无效')
    if (process.platform==='win32') {
      stdout.write('0000755\0',100,'ascii')
      stdout.fill(32,148,156)
      const checksum=stdout.subarray(0,512).reduce((sum,byte)=>sum+byte,0)
      stdout.write(checksum.toString(8).padStart(6,'0')+'\0 ',148,'ascii')
    }
    return stdout
  } finally {
    await rm(dir, {recursive:true, force:true})
  }
}
