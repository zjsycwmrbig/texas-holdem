import { legal, pot, streets, handName, hands, ranks } from './poker.js'
import { avatar, card, chips, icon } from './art.js'
import { teamTotals } from './room.js'

export const escape = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  )
export const num = (n) => n.toLocaleString('en-US')
export const signed = (n) => (n > 0 ? '+' + num(n) : num(n))
export const $ = (id) => document.getElementById(id)
export const who = (p, me) => (p.id === me.id ? '我' : escape(p.name))
export const team = (p) => `<b class="team t${p.team}">${p.team ? '蓝' : '红'}队</b>`
export function scores(g) {
  return teamTotals(g.players)
    .map((n, i) => `<span class="t${i}">${i ? '蓝' : '红'}队 ${signed(n)}</span>`)
    .join('')
}
const phases = ['翻牌前', '翻牌圈', '转牌圈', '河牌圈']
function topBar(g, room) {
  const mixed = g.players.some((p) => p.kind === 'remote')
  const title = room ? '房间 ' + room.code : mixed ? 'DeepSeek 对战' : g.lesson ? 'AI 翻牌练习' : 'AI 练习桌'
  return `<button data-do="${room ? 'roomInfo' : 'setup'}" class="mode"><i></i>${title} ${icon(
    'down',
    15
  )}</button>
    <span class="bar-item">${icon('chip', 16)} 盲注 ${g.bb / 2} / ${g.bb}</span>
    ${
      g.lesson
        ? `<button class="demo-entry" data-do="guide" data-index="0">${icon('play', 14)}动画带练</button>`
        : `<span class="bar-item">第 ${g.number} 手</span>`
    }
    ${g.teams ? '<div class="scores">' + scores(g) + '</div>' : ''}
    <button class="plain" data-do="${room ? 'leave' : 'setup'}" aria-label="${
    room ? '离开房间' : '重新开局'
  }">${room ? icon('exit') + '<span>离开</span>' : icon('reload', 16) + '<span>重新开局</span>'}</button>`
}

function layout(g, me) {
  return g.players
    .map((p, i) => {
      const n = (i - me + g.players.length) % g.players.length
      const active = i === g.actor
      const status = p.kind === 'human' ? '' : p.kind === 'remote' ? 'DS' : 'AI'
      const winner = g.result?.pots.some((pot) => !pot.refund && pot.winners.includes(i))
      const shown = n && g.result?.showdown && !p.folded
      const cards = n && !shown ? ['?', '?'] : p.hole
      const title = p.kind === 'human' ? '真人' : p.kind === 'remote' ? 'DeepSeek' : '内置 AI · ' + p.style
      const last = p.last
      const action = p.folded
        ? '弃牌'
        : winner
        ? '获胜'
        : shown
        ? handName([...p.hole, ...g.board])
        : active && n
        ? '思考中…'
        : p.bet && !g.result
        ? num(p.bet)
        : last?.label === '过牌' && !g.result
        ? '过牌'
        : ''
      return `<div class="seat pos${n}${n ? '' : ' hero'} ${active ? 'current' : ''} ${
        p.folded ? 'folded' : ''
      } ${winner ? 'winner' : ''}" title="${title}">
      <div class="pocket${shown ? ' shown' : ''}">${cards.map((c) => card(c)).join('')}</div>
      <div class="plate">
        <div class="portrait">${avatar(p.avatar)}</div>
        <div class="identity"><strong><span>${n ? escape(p.name) : '我'}</span>${
        g.teams ? team(p) : status ? '<em>' + status + '</em>' : ''
      }</strong>
        <div class="stack"><i></i>${num(p.stack)}</div></div>
        ${g.dealer === i ? '<b class="dealer" title="庄家位置">D</b>' : ''}
      </div>
      ${
        action
          ? `<div class="bet ${winner ? 'win' : ''}">${
              !g.result && p.bet && !p.folded && !active ? '<i></i>' : ''
            }${action}</div>`
          : ''
      }
    </div>`
    })
    .join('')
}

function board(g) {
  return `<div class="pot">${chips()}<span>底池</span><strong>${num(pot(g))}</strong></div>
    <div class="board">${Array.from({ length: 5 }, (_, i) => card(g.board[i])).join('')}</div>
    <div class="street"><i></i>${
      g.result ? (g.result.showdown ? '摊牌' : '本手结束') : phases[g.street]
    }<i></i></div>`
}

function results(g, me) {
  const winners = [...new Set(g.result.pots.filter((v) => !v.refund).flatMap((v) => v.winners))]
  const text = winners.map((i) => who(g.players[i], me)).join('、')
  const best = g.result.showdown ? handName([...g.players[winners[0]].hole, ...g.board]) : '其余玩家弃牌'
  return `<div class="result-copy"><strong>${text} 获胜</strong><span>${best} · 本手净胜 ${signed(
    g.result.payouts[g.players.indexOf(me)] - me.paid
  )}</span></div>`
}

function controls(g, seat, guest) {
  const me = g.players[seat]
  if (g.result)
    return `<div class="end">${icon('trophy', 30)}${results(g, me)}
    <button class="secondary" data-do="result">结算详情</button>
    ${
      guest
        ? '<span>等待房主发牌</span>'
        : '<button class="primary" data-do="next">下一手 ' + icon('right', 16) + '</button>'
    }</div>`
  if (g.actor !== seat) {
    const actor = g.players[g.actor]
    return `<div class="wait"><span class="pulse"></span>${me.folded ? '你已弃牌 · ' : ''}等待 ${escape(
      actor.name
    )} 行动
     ${actor.kind === 'remote' ? ' · DeepSeek' : ''}</div>`
  }
  const { call, min, max, canRaise } = legal(g)
  return `<div class="raise-tools ${canRaise ? '' : 'inactive'}">
      <div class="range-line">
        <button data-do="less" aria-label="减少加注">${icon('minus', 16)}</button>
        <input id="range" type="range" aria-label="加注总额" min="${min}" max="${max}" value="${min}" ${
    canRaise ? '' : 'disabled'
  }>
        <button data-do="more" aria-label="增加加注">${icon('plus', 16)}</button>
      </div>
      <div class="presets">${['最小', '1/2 池', '满池', '全下']
        .map((text, i) => `<button data-do="preset" data-index="${i}">${text}</button>`)
        .join('')}</div>
    </div>
    <div class="moves">
      <button class="fold" data-do="fold">弃牌</button>
      <button class="call" data-do="${call ? 'call' : 'check'}">${
    call ? (call === me.stack ? '全下 ' : '跟注 ') + num(call) : '过牌'
  }</button>
      <button class="raise" data-do="raise" ${canRaise ? '' : 'disabled'}><span id="verb">${
    g.target ? '加注至' : '下注'
  }</span> <b id="amount">${canRaise ? num(min) : '—'}</b></button>
    </div>`
}

export function setAmount(g, value) {
  const l = legal(g)
  if (!l?.canRaise) return
  const a = Math.max(l.min, Math.min(l.max, value))
  $('range').value = a
  $('range').style.setProperty('--progress', (100 * (a - l.min)) / (l.max - l.min || 1) + '%')
  $('amount').textContent = num(a)
  $('verb').textContent = a === l.max ? '全下至' : g.target ? '加注至' : '下注'
  document
    .querySelectorAll('.presets button')
    .forEach((el, i) => el.classList.toggle('chosen', a === preset(g, i)))
}

export function preset(g, i) {
  const { min, max, call } = legal(g)
  const size = pot(g) + call
  return [min, g.target + Math.round(size / 2), g.target + size, max][i]
}

export function coach(g, me, enabled) {
  const p = g.players[me],
    cards = [...p.hole, ...g.board]
  const label = handName(cards)
  const pair = ranks
    .split('')
    .reverse()
    .find((r) => cards.filter((c) => c[0] === r).length === 2)
  const extra = label === '一对' ? ' · ' + (pair === 'T' ? '10' : pair) : ''
  const call = g.result || g.actor !== me ? 0 : legal(g).call
  let hint
  if (g.result)
    hint = g.result.showdown
      ? '摊牌时从七张中选最强的五张。点开结算详情，比较每个人的牌型和筹码变化。'
      : '其他人都弃牌时，最后留在牌局里的人直接获胜，无需亮出底牌。'
  else if (p.folded) hint = '已投入的筹码会留在底池里。你可以观察其他人如何行动，下一手再加入。'
  else if (g.actor !== me) hint = '观察其他人的下注。轮到你时，可以根据新出现的公共牌和跟注成本重新判断。'
  else if (g.lesson && g.street === 1 && !p.bet && call === 40)
    hint =
      '你的黑桃 Q 和桌上的红桃 Q 凑成了一对。对手刚放了 40。点“跟注 40”就能继续，底池会从 140 变成 180。点“弃牌”会退出这一手。'
  else if (call && call === p.stack)
    hint = `要跟注，你得放入剩下的全部 ${num(call)} 筹码。这叫全下，之后不用再行动。弃牌则保留这 ${num(
      call
    )}，放弃本手。`
  else if (call)
    hint = `本轮最高投入 ${num(g.target)}，你已放 ${num(p.bet)}。跟注只需补差额 ${num(
      call
    )}，底池会变成 ${num(pot(g) + call)}。弃牌不用再放筹码，但这手就退出了。`
  else if (!g.street) hint = '你已经下了大盲注，没有人加注。可以免费过牌，也可以加注，让对手重新选择。'
  else if (g.street === 3) hint = '已经没有新牌了。过牌可以把行动权交给下一位，若无人下注就会摊牌。'
  else hint = '当前无需补筹码。过牌能保留手牌，如果有人在你之后下注，还会轮到你选择。'
  return `<div class="coach-head">${icon(
    'bulb',
    19
  )} 新手提示<button role="switch" aria-checked="${enabled}" aria-label="新手提示" data-do="tips"></button></div>
    ${
      enabled
        ? `<div class="strength">当前牌型 <b>${label}${extra}</b></div><p>${hint}</p>
      <button class="plain explain" data-do="learn">${icon('play', 15)}看动画学一手</button>`
        : ''
    }`
}

const examples = [
  'As Kh 8d 6s 2c',
  'Qs Qh 9c 6s 2d',
  'Js Jd 6s 6h 2c',
  '8s 8h 8d Qc 4h',
  '9s 8d 7h 6c 5d',
  'Kh Jh 8h 4h 2h',
  'Qs Qc Qd 5s 5c',
  '9s 9h 9d 9c Ks',
  '9s 8s 7s 6s 5s',
  'Ah Kh Qh Jh Th',
]
const definitions = [
  '没有其他牌型，从最大单张开始比',
  '两张点数相同',
  '两组不同的对子',
  '三张点数相同',
  '五张点数连续',
  '五张花色相同',
  '三张相同点数，再加一对',
  '四张点数相同',
  '五张连续且同花色',
  '同花色的 10、J、Q、K、A',
]
export function ranking(explain = false) {
  return `<div class="ranking">${[...hands]
    .reverse()
    .map(
      (h, i) =>
        `<div><span>${i + 1}. ${h}${
          explain ? `<small>${definitions[9 - i]}</small>` : ''
        }</span><div class="mini">${examples[9 - i]
          .split(' ')
          .map((c) => card(c))
          .join('')}</div></div>`
    )
    .join('')}</div>`
}

export function feed(g, me, tab) {
  if (tab) return ranking()
  const rows = []
  for (let s = 0; s <= g.street; s++) {
    const actions = g.history.filter((a) => a.street === s)
    rows.push(`<div class="divider">${streets[s]}${s ? '圈' : ''}</div>`)
    for (const { seat, label, amount } of actions) {
      const p = g.players[seat]
      rows.push(`<div class="row">${avatar(p.avatar)}<span>${who(p, g.players[me])}</span>
       <b class="${
         label === '弃牌' ? 'dim' : label.includes('注') && !label.includes('跟') ? 'accent' : ''
       }">${label}${amount ? ' ' + num(amount) : ''}</b></div>`)
    }
  }
  if (!g.result) {
    const p = g.players[g.actor]
    rows.push(
      `<div class="row now">${avatar(p.avatar)}<span>${who(p, g.players[me])}</span><b>${
        g.actor === me ? '轮到你行动' : '思考中…'
      }</b></div>`
    )
  } else rows.push('<button class="plain" data-do="result">查看结算详情 ' + icon('right', 15) + '</button>')
  return rows.join('')
}

export function paint(g, seat, room, tips, tab) {
  $('bar').innerHTML = topBar(g, room)
  $('seats').className = 'size' + g.players.length
  $('seats').innerHTML = layout(g, seat)
  const body = board(g)
  if ($('center').innerHTML !== body) $('center').innerHTML = body
  $('actions').innerHTML = controls(g, seat, room && !room.host)
  if (g.actor === seat) setAmount(g, legal(g).min)
  $('coach').innerHTML = coach(g, seat, tips)
  $('tabs').innerHTML = ['牌局记录', '牌型速查']
    .map(
      (text, i) =>
        `<button data-do="tab" class="${i === tab ? 'selected' : ''}" data-index="${i}">${icon(
          i ? 'cards' : 'list',
          17
        )}${text}</button>`
    )
    .join('')
  $('feedBody').innerHTML = feed(g, seat, tab)
  if (!tab) $('feedBody').scrollTop = $('feedBody').scrollHeight
}
