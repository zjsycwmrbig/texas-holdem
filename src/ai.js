import { deck, evaluate, legal, pot, validMove, view, roundChips } from './poker.js'

export const official = 'https://api.deepseek.com/chat/completions'
export const defaultModel = 'deepseek-flash'
export const styles = ['均衡', '稳健', '激进', '宽松']

// Sample hidden cards from the unknown set, never from the actual dealer's deck.
export function equity(g, seat, samples = 120, random = Math.random) {
  const hero = g.players[seat].hole
  const unknown = deck.filter((c) => !hero.includes(c) && !g.board.includes(c))
  const count = g.players.filter((p, i) => i !== seat && !p.folded).length
  const missing = 5 - g.board.length
  let shares = 0
  for (let n = 0; n < samples; n++) {
    const pool = [...unknown]
    for (let i = 0; i < missing + count * 2; i++) {
      const j = i + Math.floor(random() * (pool.length - i))
      ;[pool[i], pool[j]] = [pool[j], pool[i]]
    }
    const board = [...g.board, ...pool.slice(0, missing)]
    const score = evaluate([...board, ...hero])
    let tie = 1
    for (let i = 0; i < count; i++) {
      const first = missing + i * 2
      const other = evaluate([...board, pool[first], pool[first + 1]])
      if (other > score) {
        tie = 0
        break
      }
      if (score === other) tie++
    }
    if (tie) shares += 1 / tie
  }
  return shares / samples
}

export function localMove(game, random = Math.random) {
  const g = view(game, game.actor)
  const { call, min, max, canRaise, available, unlimited } = legal(g)
  const { style } = g.players[g.actor]
  const [caution, aggression] = {
    稳健: [0.085, 0.38],
    激进: [-0.02, 0.84],
    宽松: [-0.08, 0.36],
    均衡: [0, 0.55],
  }[style] || [0, 0.55]
  const odds = equity(g, g.actor, 100, random)
  const totalPot = pot(g) + call
  const cost = totalPot > 0 ? call / totalPot : 0
  const basis = unlimited ? Math.max(g.bb * 40, totalPot * 2, 1) : Math.max(available, 0.01)
  const pressure = Math.min(1, call / basis)
  const strong = odds > 0.6 + caution || (odds > 0.4 + caution && g.target <= g.bb)
  const bluff = call <= g.bb && random() < aggression * 0.1
  if (canRaise && (strong || bluff) && random() < aggression && (odds > 0.7 || pressure < 0.18)) {
    const unit = g.bb >= 10 ? 5 : g.bb >= 1 ? 0.5 : 0.1
    const size = roundChips(Math.round((totalPot * (0.33 + random() * 0.42)) / unit) * unit)
    return { type: 'raise', to: roundChips(Math.min(max, Math.max(min, g.target + size))) }
  }
  if (!call) return { type: 'check' }
  if (odds + random() * 0.09 < cost + caution + pressure * 0.2) return { type: 'fold' }
  return { type: 'call' }
}

export function endpoint(input) {
  let u
  try {
    u = new URL(input.trim())
  } catch {
    throw Error('请填写完整的 API URL')
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)
  if (u.protocol !== 'https:' && !(local && u.protocol === 'http:'))
    throw Error('请使用 HTTPS 或本机回环地址')
  if (u.username || u.password || u.hash || u.search) throw Error('URL 中不能包含密钥、查询参数或片段')
  u.pathname = u.pathname.replace(/\/+$/, '')
  if (!u.pathname.endsWith('/chat/completions'))
    u.pathname = u.pathname.replace(/\/+$/, '') + '/chat/completions'
  return u.href
}

export function context(g) {
  const { actor, street, board, bb, dealer } = g
  const { actions, call, canRaise, min, max } = legal(g)
  return {
    actor,
    street,
    board,
    bb,
    dealer,
    pot: pot(g),
    target: g.target,
    hole: g.players[actor].hole,
    players: g.players.map(({ stack, paid, bet, folded }) => ({ stack, paid, bet, folded })),
    history: g.history.slice(-20).map(({ street, seat, label, amount }) => ({ street, seat, label, amount })),
    actions,
    call,
    ...(canRaise ? { minRaiseTo: min, maxRaiseTo: max } : {}),
  }
}

export function settings({ url, key, model }) {
  url = endpoint(url)
  key = key.trim()
  model = model.trim()
  if (!model) throw Error('请填写模型名称')
  if (new URL(url).hostname === 'api.deepseek.com' && !key) throw Error('官方接口需要 API Key')
  if (key && !/^[!-~]+$/.test(key)) throw Error('请检查 API Key 中的空格或特殊字符')
  return { url, key, model }
}

export async function remoteMove(game, config, { signal, timeout = 12000, transport = fetch } = {}) {
  const { url, key, model } = settings(config)
  const timer = new AbortController()
  const id = setTimeout(() => timer.abort(), timeout)
  const cancel = () => timer.abort()
  if (signal?.aborted) cancel()
  signal?.addEventListener('abort', cancel)
  try {
    const res = await transport(url, {
      method: 'POST',
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) },
      signal: timer.signal,
      body: JSON.stringify({
        model,
        stream: false,
        max_tokens: 128,
        response_format: { type: 'json_object' },
        ...(new URL(url).hostname === 'api.deepseek.com' ? { thinking: { type: 'disabled' } } : {}),
        messages: [
          {
            role: 'system',
            content:
              '你是无限注德州扑克的一个座位。street 0 到 3 分别是翻牌前、翻牌、转牌、河牌。仅从 actions 选择合法决策，以 JSON 输出，如 {"type":"check"} 或 {"type":"raise","to":120}。to 是本轮总下注数值（最多两位小数），含已投入的 bet，在 minRaiseTo 与 maxRaiseTo 之间。',
          },
          { role: 'user', content: JSON.stringify(context(game)) },
        ],
      }),
    })
    if (!res.ok) throw Error('接口返回 HTTP ' + res.status)
    const data = await res.json()
    const parsed = JSON.parse(data.choices?.[0]?.message?.content)
    if (!validMove(game, parsed)) throw Error('模型返回了无效行动')
    return parsed.type === 'raise' ? { type: 'raise', to: parsed.to } : { type: parsed.type }
  } catch (error) {
    if (timer.signal.aborted) throw Error(signal?.aborted ? '请求已取消' : '接口超时')
    if (error instanceof SyntaxError) throw Error('接口未返回有效决策 JSON')
    if (error instanceof TypeError) throw Error('连接失败，请检查网络和跨域设置')
    throw error
  } finally {
    clearTimeout(id)
    signal?.removeEventListener('abort', cancel)
  }
}
