// Optional local signal bus for a LAN without a public MQTT broker.
// The server serves only game assets and forwards WebRTC signaling, never application messages.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const lan = process.argv.includes('--lan')
const port = Number(process.env.PORT || 8081)
const addresses = lan
  ? Object.values(networkInterfaces())
      .flat()
      .filter((n) => n.family === 'IPv4' && !n.internal)
      .map((n) => n.address)
  : []
const preferred = addresses.find((a) => a.startsWith('192.168.')) || addresses[0]
const rooms = new Map()
const types = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.svg': 'image/svg+xml',
  '.css': 'text/css',
  '.json': 'application/json',
}
const fail = (res, status) => res.writeHead(status).end()

async function signal(req, res, code) {
  if (!/^\d{4}$/.test(code)) return fail(res, 400)
  if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) return fail(res, 403)
  if (req.method === 'GET') {
    const room = rooms.get(code) || new Set()
    if (room.size >= 12 || rooms.size > 100) return fail(res, 429)
    rooms.set(code, room)
    room.add(res)
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' })
    res.write(': ready\n\n')
    const timer = setInterval(() => res.write(': ping\n\n'), 20000)
    res.on('close', () => {
      clearInterval(timer)
      room.delete(res)
      if (!room.size) rooms.delete(code)
    })
    return
  }
  if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return fail(res, 405)
  let input = ''
  for await (const chunk of req) {
    input += chunk
    if (input.length > 16384) return fail(res, 413)
  }
  const msg = JSON.parse(input)
  if (!['join', 'offer', 'answer', 'ice', 'bye', 'room-full', 'unavailable'].includes(msg?.kind))
    return fail(res, 400)
  for (const member of rooms.get(code) || []) member.write('data: ' + JSON.stringify(msg) + '\n\n')
  fail(res, 204)
}

const server = createServer(async (req, res) => {
  try {
    const { pathname, searchParams } = new URL(req.url, 'http://localhost')
    if (pathname === '/signal') return await signal(req, res, searchParams.get('room'))
    const path = pathname === '/' ? 'index.html' : pathname.slice(1)
    if (!/^(index\.html|game\.manifest\.json|assets\/[\w-]+\.svg|src\/titles\.config\.js|src\/(lib\/)?[\w-]+\.(css|js))$/.test(path))
      return fail(res, 404)
    let data = await readFile(root + path, 'utf8')
    if (path === 'index.html') {
      const target = preferred ? '<meta name="lan-host" content="' + preferred + '">' : ''
      data = data.replace('<!-- local-signal -->', '<meta name="local-signal" content="./signal">' + target)
    }
    res.writeHead(200, {
      'Content-Type': types[extname(path)] + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(data)
  } catch {
    fail(res, 400)
  }
})
server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log('本机牌桌 http://127.0.0.1:' + port)
  for (const address of addresses) console.log('局域网 http://' + address + ':' + port)
})
