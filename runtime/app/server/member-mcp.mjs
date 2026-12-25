import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import {createAgentMcp} from './agent-mcp.mjs'
import {connectAgent} from './agent-client.mjs'
import {binary} from './devices.mjs'
export async function memberMcp(req,res,origin){
 const body=JSON.parse((await binary(req,8*1024*1024)).toString())
 const mcp=createAgentMcp(()=>connectAgent({browserOrigin:origin}),{container:true})
 const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true})
 res.once('close',()=>mcp.close().catch(()=>{}))
 await mcp.connect(transport)
 await transport.handleRequest(req,res,body)
}
