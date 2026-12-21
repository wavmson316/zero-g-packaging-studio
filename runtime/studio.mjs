import './check.mjs'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
const runtime=path.dirname(fileURLToPath(import.meta.url))
const root=path.dirname(runtime)
process.chdir(runtime)
process.env.OPENBOX3D_DATA_DIR=path.join(root,'Data','Projects')
if(process.argv[2]==='mcp'){
  const {startAgentMcp}=await import('./app/server/agent-mcp.mjs')
  const {AGENT_VERSION}=await import('./app/src/agent/version.js')
  await startAgentMcp({pluginVersion:AGENT_VERSION})
}else{
  const config={mcpServers:{zero_packaging:{command:process.execPath,args:[fileURLToPath(import.meta.url),'mcp']}}}
  fs.writeFileSync(path.join(root,'Agent','mcp.json'),JSON.stringify(config,null,2))
  process.env.OPENBOX3D_PORT='58176'
  const {listen}=await import('./assistant.mjs')
  const {blenderSettings}=await import('./blender-settings.mjs')
  await blenderSettings({mode:'scan'})
  listen()
  await import('./app/server/index.mjs')
}
