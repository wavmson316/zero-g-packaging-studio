import net from 'node:net'
import { chmod, mkdir, rm } from 'node:fs/promises'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { createAgentMcp } from './agent-mcp.mjs'
import { connectAgent } from './agent-client.mjs'

// A private stream inside the Linux container. No HTTP handler or LAN listener.
export async function startContainerMcp() {
  const dir='/run/zero-g'
  const socketPath=dir+'/studio.sock'
  await mkdir(dir,{recursive:true,mode:0o700})
  await chmod(dir,0o700)
  await rm(socketPath,{force:true})
  const sockets=new Set()
  const server=net.createServer(socket=>{
    sockets.add(socket)
    const mcp=createAgentMcp(async()=>{
      const origin=process.env.ZERO_G_BROWSER_ORIGIN
      return connectAgent({browserOrigin:origin?new URL(origin).origin:undefined})
    },{container:true})
    const transport=new StdioServerTransport(socket,socket)
    socket.on('error',()=>socket.destroy())
    socket.once('close',()=>{sockets.delete(socket);mcp.close().catch(()=>{})})
    mcp.connect(transport).catch(()=>socket.destroy())
  })
  await new Promise((resolve,reject)=>{
    server.once('error',reject)
    server.listen(socketPath,resolve)
  })
  return async()=>{
    for(const socket of sockets)socket.destroy()
    await new Promise(resolve=>server.close(resolve))
  }
}
