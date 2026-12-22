import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
export function checkLicense(){
 if(process.env.ZERO_G_WEB==='1')return
 const launcher=fileURLToPath(new URL('../ZeroG.exe',import.meta.url))
 const check=spawnSync(launcher,['--check-license'],{windowsHide:true,timeout:12000,stdio:'ignore'})
 if(check.status!==0)throw Error('设备授权不可用。请打开 ZeroG.exe 查看机器码并激活。')
}
if(process.env.ZERO_G_WEB!=='1')checkLicense()
