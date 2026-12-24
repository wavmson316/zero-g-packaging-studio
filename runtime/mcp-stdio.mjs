import net from 'node:net'
const socket=net.createConnection('/run/zero-g/studio.sock')
socket.on('error',()=>{console.error('ZeroG MCP unavailable. Check ZERO_G_CONTAINER_MCP and the Web service.');process.exitCode=1})
socket.on('close',()=>{process.stdin.unpipe(socket);process.stdin.pause()})
process.stdout.on('error',()=>socket.destroy())
process.stdin.pipe(socket).pipe(process.stdout)
