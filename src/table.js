import { legal, pot, streets, handName, bestFive, hands, ranks, roundChips, toCents, fromCents, view, cardsNeeded } from './poker.js'
import { card, chips, icon } from './art.js'
import { pixelAvatar } from './pixel.js'
import { teamTotals } from './room.js'
import { summarizeHistory } from './history.js'
import { evaluateTitle } from './titles.js'
import { pileCounts } from './dealer.js'

const animState = {
  handKey: '',
  shownSeats: new Set(),
  hadResult: false,
  betKey: '',
}

const formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
export const escape = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  )
export const num = (n) => formatter.format(roundChips(Number(n) || 0))
export const signed = (n) => {
  const v = roundChips(Number(n) || 0)
  return v > 0 ? '+' + formatter.format(v) : formatter.format(v)
}
export const $ = (id) => document.getElementById(id)
export const who = (p) => escape(p.name)
export const meTag = (isMe) => (isMe ? '<em class="me-tag">我</em>' : '')
export const whoTag = (p, me) => escape(p.name) + meTag(p.id === me.id)
export const team = (p) => `<b class="team t${p.team}">${p.team ? '蓝' : '红'}队</b>`
export function scores(g) {
  return teamTotals(g.players)
    .map((n, i) => `<span class="t${i}">${i ? '蓝' : '红'}队 ${signed(n)}</span>`)
    .join('')
}

export function breakerSummary(breaker) {
  if (!breaker || breaker.mode === 'zero') return ''
  if (breaker.mode === 'unlimited') return '无限制'
  const parts = []
  if (breaker.maxLoss > 0) parts.push('限损 ' + num(breaker.maxLoss))
  if (breaker.maxWin > 0) parts.push('限赢 ' + num(breaker.maxWin))
  return parts.length ? parts.join(' · ') : '保护熔断'
}

export function deltaTone(delta) {
  const c = toCents(delta)
  return c > 0 ? 'gain' : c < 0 ? 'loss' : 'flat'
}

export const stackTone = (player) => deltaTone(player.stack - player.initialStack)

export function deltaScale(delta, totalPot) {
  const ratio = totalPot > 0 ? Math.min(1, Math.abs(delta) / totalPot) : 0
  if (ratio >= 0.55) return { tier: 'lg', pct: Math.round(ratio * 100) }
  if (ratio >= 0.25) return { tier: 'md', pct: Math.round(ratio * 100) }
  return { tier: 'sm', pct: Math.round(ratio * 100) }
}

function actionDisplay(label) {
  if (!label) return { text: '', cls: '' }
  if (label === '加注至') return { text: '加注', cls: 'act-raise' }
  if (label === '全下至' || label === '全下') return { text: '全下', cls: 'act-allin' }
  if (label === '下注') return { text: '下注', cls: 'act-raise' }
  if (label === '跟注') return { text: '跟注', cls: 'act-call' }
  if (label === '过牌') return { text: '过牌', cls: 'act-check' }
  if (label === '弃牌') return { text: '弃牌', cls: 'act-fold' }
  if (label === '小盲' || label === '大盲') return { text: label, cls: 'act-blind' }
  return { text: label, cls: '' }
}

function roleBadges(g, i) {
  const tags = []
  if (g.dealer === i) tags.push('<b class="role-badge role-dealer" title="庄家位置">庄 D</b>')
  if (g.sbSeat === i) tags.push('<b class="role-badge role-sb" title="小盲注位置">小盲</b>')
  if (g.bbSeat === i) tags.push('<b class="role-badge role-bb" title="大盲注位置">大盲</b>')
  return tags.length ? `<div class="role-badges">${tags.join('')}</div>` : ''
}

const phases = ['翻牌前', '翻牌圈', '转牌圈', '河牌圈']
function netBadge(room) {
  if (!room) return ''
  const diag = room.diag || {}
  if (room.reconnecting || diag.reconnecting) return '<span class="bar-item net-pill reconnecting">重连中…</span>'
  const t = diag.transport
  const rtt = diag.rttMs ? ` ${diag.rttMs}ms` : ''
  if (t === 'webrtc') return `<span class="bar-item net-pill p2p">P2P${rtt}</span>`
  if (t === 'relay') return `<span class="bar-item net-pill relay">WSS 中继${rtt}</span>`
  return ''
}
function topBar(g, room) {
  const mixed = g.players.some((p) => p.kind === 'remote')
  const title = room ? '房间 ' + room.code : mixed ? 'DeepSeek 对战' : g.lesson ? 'AI 翻牌练习' : 'AI 练习桌'
  const bText = breakerSummary(g.breaker)
  return `<button data-do="${room ? 'roomInfo' : 'setup'}" class="mode"><i></i>${title} ${icon(
    'down',
    15
  )}</button>
    <span class="bar-item">${icon('chip', 16)} 盲注 ${num(roundChips(g.bb / 2))} / ${num(g.bb)}</span>
    ${bText ? `<span class="bar-item breaker-pill">${bText}</span>` : ''}
    ${netBadge(room)}
    ${
      g.lesson
        ? `<button class="demo-entry" data-do="guide" data-index="0">${icon('play', 14)}动画带练</button>`
        : g.continuous
        ? `<span class="bar-item deck-progress">连续 · 第 ${g.deckNumber} 副 · 第 ${g.number} 手</span>`
        : `<span class="bar-item">第 ${g.number} 手</span>`
    }
    ${g.teams ? '<div class="scores">' + scores(g) + '</div>' : ''}
    <button class="plain" data-do="${room ? 'leave' : 'setup'}" aria-label="${
    room ? '离开房间' : '重新开局'
  }">${room ? icon('exit') + '<span>离开</span>' : icon('reload', 16) + '<span>重新开局</span>'}</button>`
}

export function betHistory(history, seat) {
  const bets = []
  let streetTotal = 0
  for (const { street, seat: actor, label, amount } of history) {
    if (actor !== seat || !amount) continue
    if (street !== bets.at(-1)?.street) streetTotal = 0
    // Raises are logged as the new street total. Blinds and calls are increments.
    const cents = toCents(amount)
    const added = label === '加注至' || label === '全下至' ? cents - streetTotal : cents
    streetTotal += added
    bets.push({ street, label: actionDisplay(label).text, added: fromCents(added) })
  }
  return bets
}

export function betBadge(g, i) {
  const p = g.players[i]
  const paid = num(p.paid)
  const name = escape(p.name)
  const rows = betHistory(g.history, i)
    .map(({ street, label, added }) =>
      `<div class="bet-line"><span>${phases[street]}</span>${escape(label)}<b>+${num(added)}</b></div>`
    )
    .join('')
  return `<div class="bet-total" title="" tabindex="0" role="group" aria-label="${name}本手已投入 ${paid}" aria-describedby="bets-${i}">
    <span class="bet-chip${p.paid ? '' : ' unbet'}">${paid}</span>
    <div class="bet-detail" role="tooltip" id="bets-${i}">
      <div class="bet-heading"><strong>${name}</strong>本手已投 <b>${paid}</b></div>
      ${rows || '<div class="bet-empty">本手尚未投入筹码</div>'}
    </div>
  </div>`
}

function layout(g, me, { prevShown = new Set(), anim = true } = {}) {
  const totalPot = pot(g)
  const triggerBySeat = new Map()
  for (const t of g.result?.triggers || []) {
    if (!triggerBySeat.has(t.seat)) triggerBySeat.set(t.seat, t)
  }
  return g.players
    .map((p, i) => {
      const n = (i - me + g.players.length) % g.players.length
      const active = i === g.actor
      const status = p.autoPilot
        ? 'AI 托管'
        : p.kind === 'human'
        ? ''
        : p.kind === 'remote'
        ? 'DS'
        : 'AI'
      const winner = g.result?.pots.some((pot) => !pot.refund && pot.winners.includes(i))
      const shown = n && g.result?.showdown && !p.folded
      const cards = p.folded ? [] : g.undealt || (n && !shown) ? ['?', '?'] : p.hole
      const roleLabel = p.autoPilot
        ? '离线 · AI 托管'
        : p.kind === 'human'
        ? p.online === false
          ? '真人（重连中）'
          : '真人'
        : p.kind === 'remote'
        ? 'DeepSeek'
        : '内置 AI · ' + p.style
      const title = `${escape(p.name)}（${roleLabel}）· 点击查看玩家信息`
      const last = p.last
      const trig = triggerBySeat.get(i)

      // Action / status badge sits on the player plate (never repeats 小盲 / 大盲).
      let actionText = ''
      let actionCls = ''
      if (p.autoPilot) {
        actionText = 'AI 托管'
        actionCls = 'act-offline'
      } else if (p.online === false && n) {
        actionText = '重连中…'
        actionCls = 'act-offline'
      } else if (trig) {
        actionText = trig.type === 'loss' ? '止损熔断' : '止盈熔断'
        actionCls = trig.type === 'loss' ? 'act-breaker-loss' : 'act-breaker-win'
      } else if (g.result) {
        if (p.folded) {
          actionText = '弃牌'
          actionCls = 'act-fold'
        } else if (g.result.showdown && (shown || !n)) {
          const hName = handName([...p.hole, ...g.board])
          actionText = winner ? `${hName} · 胜` : hName
          actionCls = winner ? 'act-win' : 'act-hand'
        } else if (winner) {
          actionText = '获胜'
          actionCls = 'act-win'
        }
      } else if (p.folded) {
        actionText = '弃牌'
        actionCls = 'act-fold'
      } else if (active && n) {
        actionText = '思考中…'
        actionCls = 'act-think'
      } else if (last?.label && last.label !== '小盲' && last.label !== '大盲') {
        const mapped = actionDisplay(last.label)
        actionText = mapped.text
        actionCls = mapped.cls
      }

      let deltaBadge = ''
      if (g.result) {
        const delta = roundChips((g.result.payouts[i] || 0) - p.paid)
        const tone = deltaTone(delta)
        const { tier } = deltaScale(delta, totalPot)
        if (toCents(delta) !== 0 || winner) {
          deltaBadge = `<div class="seat-delta ${tone} tier-${tier}">${signed(delta)}</div>`
        }
      }

      const newlyShown = shown && !prevShown.has(i)
      const pocketHtml = cards
        .map((c, idx) => {
          const cls = g.undealt ? 'undealt' : anim && newlyShown ? `anim-reveal d${idx}` : ''
          return card(c, cls)
        })
        .join('')

      return `<div class="seat pos${n}${n ? '' : ' hero'} ${active ? 'current' : ''} ${
        p.folded ? 'folded' : ''
      } ${p.online === false ? 'offline' : ''} ${winner ? 'winner' : ''} ${trig ? 'triggered' : ''}" data-seat="${i}" title="${title}">
      <div class="pocket${shown ? ' shown' : ''}">${pocketHtml}</div>
      <div class="plate clickable" role="button" tabindex="0" data-do="playerInfo" data-index="${i}" aria-label="${title}">
        <div class="portrait">${pixelAvatar(p.name, '', p.avatarKey)}</div>
        <div class="identity"><strong><span>${escape(p.name)}</span>${
        g.teams ? team(p) + meTag(!n) : !n ? meTag(true) : status ? '<em>' + status + '</em>' : ''
      }</strong>
        <div class="stack pnl-text ${stackTone(p)}" title="开局 ${num(p.initialStack)} · 变化 ${signed(p.stack - p.initialStack)}"><i></i>${num(p.stack)}</div></div>
        ${actionText ? `<span class="plate-action action-tag ${actionCls}">${actionText}</span>` : ''}
        ${roleBadges(g, i)}
      </div>
      ${betBadge(g, i)}
      ${deltaBadge ? `<div class="bet-group">${deltaBadge}</div>` : ''}
    </div>`
    })
    .join('')
}

function board(g) {
  const { stock, waste, burns, folded } = pileCounts(g)
  const previous = waste - burns - folded
  const phase = g.result ? (g.result.showdown ? '摊牌' : '本手结束') : phases[g.street]
  return `<div class="pot">${chips()}<span>底池</span><strong>${num(pot(g))}</strong></div>
    <div class="board">${Array.from({ length: 5 }, (_, i) => card(g.board[i])).join('')}</div>
    <div class="street">
      <span class="pile stock">${card('?')}牌堆 <b>${stock}</b></span>
      <span class="phase">${phase}</span>
      <span class="pile waste${waste ? '' : ' unused'}" title="${previous ? `此前已用 ${previous} 张 · ` : ''}烧牌 ${burns} 张 · 弃牌 ${folded} 张">${card('?')}废牌 <b>${waste}</b></span>
    </div>`
}

// bestFive groups matching ranks first and puts kickers last.
const highlightCounts = { 高牌: 1, 一对: 2, 两对: 4, 三条: 3, 四条: 4 }
export function bestCardsHtml(best, animate = false) {
  const count = best.cards.length === 5 ? highlightCounts[best.name] ?? 5 : 0
  return best.cards
    .map((c, i) => {
      const mark = i < count ? 'hand-highlight' : ''
      return card(c, animate ? `${mark} anim-flip d${i}` : mark)
    })
    .join('')
}

export function settlementNotice(g, seat, guest = false, compact = false) {
  const triggers = g.result.triggers || []
  const rebuy = g.breaker?.mode === 'zero' ? g.players.filter((p) => toCents(p.stack) === 0) : []
  const reason = g.result.showdown ? '摊牌比牌' : '其余玩家弃牌'
  if (!triggers.length && !rebuy.length)
    return compact ? '' : `<div class="hand-finished">本手结束 · ${reason}</div>`

  const name = (p) => who(p) + (g.players[seat] === p ? '（你）' : '')
  const stopped = triggers.length > 0
  const heading = stopped ? '触发熔断 · 牌局暂停' : '筹码归零 · 本手结束'
  const lines = stopped
    ? triggers.map(({ seat: i, type, limit }) => {
        const player = g.players[i]
        const loss = type === 'loss'
        return `<span><b>${name(player)}</b> 累计净${loss ? '亏' : '赢'} ${num(Math.abs(player.net))} · ${loss ? '止损' : '止盈'}线 ${num(limit)}</span>`
      })
    : rebuy.map((p) => `<span><b>${name(p)}</b> 下手自动补至 ${num(p.initialStack)}</span>`)
  const note = stopped
    ? `${guest ? '等待房主操作。' : ''}点「继续玩」将保留全员当前筹码与盈亏，并自动切换为无限制模式。`
    : '累计盈亏保留，可继续下一手。'
  return `<section class="hand-notice ${stopped ? 'stopped' : 'rebuy'}" role="${stopped ? 'alert' : 'status'}">
    <strong>${icon(stopped ? 'info' : 'reload', 22)}${heading}</strong>
    <div>${lines.join('')}</div>
    ${compact ? '' : `<small>${reason}。${note}</small>`}
  </section>`
}

function results(g, me, isNewResult = false, anim = true) {
  const seatIdx = g.players.indexOf(me)
  const winners = [...new Set(g.result.pots.filter((v) => !v.refund).flatMap((v) => v.winners))]
  const text = winners.map((i) => who(g.players[i], me)).join('、')
  const leadWinner = g.players[winners[0]]
  const winBest =
    g.result.showdown && leadWinner?.hole?.length === 2
      ? bestFive([...leadWinner.hole, ...g.board])
      : null
  const bestLabel = winBest ? winBest.name : '其余玩家弃牌'
  const winnerCardsHtml = winBest?.cards?.length
    ? `<div class="mini winner-cards" aria-label="赢家最佳五张牌">${bestCardsHtml(winBest, isNewResult && anim)}</div>`
    : ''
  const totalPot = pot(g)
  const delta = roundChips((g.result.payouts[seatIdx] || 0) - me.paid)
  const tone = deltaTone(delta)
  const { tier, pct } = deltaScale(delta, totalPot)
  const verdict = toCents(delta) > 0 ? '本手赢得' : toCents(delta) < 0 ? '本手输掉' : '本手持平'
  const titleEval = evaluateTitle(g, seatIdx)
  const titlePill = titleEval
    ? `<em class="mini-title-pill" style="background:${titleEval.rule.style.badgeBg};color:${titleEval.rule.style.badgeText}">${titleEval.rule.emblem} ${escape(titleEval.rule.name)}</em>`
    : ''
  const missedNote = titleEval?.ctx?.missedWin
    ? `<span class="missed-win-note">⚠️ 错失好局：若未弃牌，你的 ${escape(titleEval.ctx.myBest?.name || '')} 本可获胜</span>`
    : ''
  return `<div class="result-pnl ${tone} tier-${tier}">
      <span class="pnl-label">${verdict}</span>
      <strong class="pnl-value">${signed(delta)}</strong>
      <div class="pnl-meter" aria-label="占底池 ${pct}%"><i style="width:${Math.max(
    toCents(delta) ? 10 : 0,
    pct
  )}%"></i></div>
      <small>占底池 ${pct}%</small>
    </div>
    <div class="result-copy">
      <strong>${text} 获胜${winBest ? ` · <em class="win-hand-badge">${bestLabel}</em>` : ''}${titlePill}</strong>
      <span>${winBest ? `底池 ${num(totalPot)} · 最佳 5 张牌` : `${bestLabel} · 底池 ${num(totalPot)}`}</span>
      ${winnerCardsHtml}
      ${missedNote}
    </div>`
}

function controls(g, seat, room, isNewResult = false, anim = true) {
  const guest = !!(room && !room.host)
  if (guest && room.reconnecting) {
    return `<div class="reconnect-bar">
      <span class="pulse"></span>
      <span>与房主连接中断，正在自动重连…</span>
      <button class="secondary" data-do="retryRoom">立即重连</button>
      <button class="plain" data-do="leave">离开房间</button>
    </div>`
  }
  const me = g.players[seat]
  if (g.result) {
    const delta = roundChips((g.result.payouts[seat] || 0) - me.paid)
    const tone = deltaTone(delta)
    const triggered = (g.result.triggers || []).length > 0
    return `${settlementNotice(g, seat, guest, true)}<div class="end end-${tone}${triggered ? ' end-breaker' : ''}${
      isNewResult && anim ? ' anim-end' : ''
    }">${results(g, me, isNewResult, anim)}
    <div class="end-buttons">
      <button class="secondary" data-do="result">结算详情</button>
      ${
        guest
          ? '<span>等待房主操作</span>'
          : triggered
          ? `<button class="secondary" data-do="${room ? 'leave' : 'setup'}">${room ? '解散房间' : '重新开局'}</button><button class="primary" data-do="nextContinue">继续玩</button>`
          : '<button class="primary" data-do="next">下一手 ' + icon('right', 16) + '</button>'
      }
    </div></div>`
  }
  if (g.actor !== seat) {
    const actor = g.players[g.actor]
    return `<div class="wait"><span class="pulse"></span>${me.folded ? '你已弃牌 · ' : ''}等待 ${escape(
      actor.name
    )} 行动
     ${actor.kind === 'remote' ? ' · DeepSeek' : ''}</div>`
  }
  return betControls(g)
}

export function raiseLabel(g, total, l = legal(g)) {
  if (!l) return g.target ? '加注' : '下注'
  if (toCents(total) >= toCents(l.max)) return l.unlimited ? '本轮最大' : '梭哈'
  return toCents(g.target) > 0 ? '加注' : '下注'
}

export function betControls(g) {
  const l = legal(g)
  const { call, min, max, canRaise, unlimited, available } = l
  const me = g.players[g.actor]
  const callAllIn = !unlimited && toCents(call) >= toCents(available)
  const adjustable = canRaise && toCents(min) < toCents(max)
  const totalLabel = g.target ? '加注至' : '下注至'
  const bounds = `min="${min}" max="${max}" step="0.01" value="${min}"`
  const reason = canRaise ? '仅可梭哈加注' : callAllIn ? '跟注将投入全部可用额度' : '本轮不能再加注'
  const editor = adjustable ? `<div class="raise-tools">
      <label>${totalLabel}<input id="raiseTotal" type="number" inputmode="decimal" ${bounds}></label>
      <input id="range" type="range" aria-label="本轮下注总额" ${bounds}>
      <span>${num(min)} 至 ${num(max)}</span>
    </div>` : `<div class="raise-note">${reason}</div>`
  const initTotal = adjustable ? min : max
  const initVerb = raiseLabel(g, initTotal, l)
  const initMax = toCents(initTotal) >= toCents(max)
  const foldSub = toCents(me.paid) > 0 ? '损失 ' + num(me.paid) : '无损失'
  return `${editor}
    <div class="moves">
      <button class="fold" data-do="fold">弃牌<small>${foldSub}</small></button>
      <button class="call" data-do="${call ? 'call' : 'check'}">${call ? (callAllIn ? '梭哈跟注' : '跟注') : '过牌'}<small>${call ? '投入 ' + num(call) : '无需投入'}</small></button>
      ${canRaise ? `<button class="raise${initMax ? ' shove' : ''}" data-do="raise"><span id="raiseVerb">${initVerb}</span><small id="amount">投入 ${num(roundChips(initTotal - me.bet))}</small></button>` : ''}
    </div>`
}

export function setAmount(g, input) {
  const range = $('range')
  const total = $('raiseTotal')
  const submit = $('actions').querySelector('[data-do="raise"]')
  if (!range || !total || !submit) return
  if (input === range) total.value = range.value
  const valid = total.validity.valid && Number.isFinite(total.valueAsNumber)
  const verbEl = $('raiseVerb')
  submit.disabled = !valid
  if (!valid) {
    submit.classList.remove('shove')
    if (verbEl) verbEl.textContent = toCents(g.target) > 0 ? '加注' : '下注'
    $('amount').textContent = '金额无效'
    return
  }
  const l = legal(g)
  range.value = total.value
  const progress = (total.valueAsNumber - Number(range.min)) / (range.max - range.min || 1)
  range.style.setProperty('--progress', 100 * progress + '%')
  const isMax = l && toCents(total.valueAsNumber) >= toCents(l.max)
  submit.classList.toggle('shove', !!isMax)
  if (verbEl) verbEl.textContent = raiseLabel(g, total.valueAsNumber, l)
  $('amount').textContent = '投入 ' + num(roundChips(total.valueAsNumber - g.players[g.actor].bet))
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
  const l = g.result || g.actor !== me ? null : legal(g)
  const call = l ? l.call : 0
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
  else if (l && !l.unlimited && toCents(call) > 0 && toCents(call) >= toCents(l.available))
    hint = `要跟注，你得放入剩余可用额度 ${num(call)} 筹码。这叫梭哈（全下），之后不用再行动。弃牌则保留这 ${num(
      call
    )}，放弃本手。`
  else if (toCents(call) > 0)
    hint = `本轮最高投入 ${num(g.target)}，你已放 ${num(p.bet)}。跟注只需补差额 ${num(
      call
    )}，底池会变成 ${num(roundChips(pot(g) + call))}。弃牌不用再放筹码，但这手就退出了。`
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

function formatTime(ts) {
  const d = new Date(ts)
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function historyFeed(records) {
  const stats = summarizeHistory(records)
  const netTone = deltaTone(stats.net)
  const header = `<div class="history-summary">
    <div><span>总手数</span><b>${stats.total}</b></div>
    <div><span>盈利局</span><b>${stats.winRate}%</b></div>
    <div><span>累计净胜</span><b class="pnl-text ${netTone}">${signed(stats.net)}</b></div>
  </div>`
  if (!records.length) {
    return `${header}<div class="history-empty">暂无历史对局记录。<br>打完一手牌后会自动保存在本机浏览器中。</div>`
  }
  const items = records
    .map((rec, idx) => {
      const tone = deltaTone(rec.delta)
      const { pct } = deltaScale(rec.delta, rec.pot)
      const cardsHtml = rec.myHole.map((c) => card(c)).join('')
      return `<button class="history-item ${tone}" data-do="historyDetail" data-index="${idx}">
        <div class="history-top">
          <span class="history-meta">${escape(rec.mode)} · 第 ${rec.handNumber} 手</span>
          <time>${formatTime(rec.ts)}</time>
        </div>
        <div class="history-main">
          <div class="mini">${cardsHtml}</div>
          <div class="history-info">
            <strong>${escape(rec.myHand)}</strong>
            <small>底池 ${num(rec.pot)} · ${rec.showdown ? '摊牌' : '弃牌结束'}</small>
          </div>
          <div class="history-delta ${tone}">
            <b>${signed(rec.delta)}</b>
            <span class="history-bar"><i style="width:${Math.max(toCents(rec.delta) ? 12 : 0, pct)}%"></i></span>
          </div>
        </div>
      </button>`
    })
    .join('')
  return `${header}<div class="history-actions"><small>仅保存在当前浏览器（最多保留 100 手）</small><button class="plain danger-link" data-do="clearHistory">${icon(
    'trash',
    14
  )}清空</button></div><div class="history-list">${items}</div>`
}

function trackerHtml(g, me) {
  // Apply the same visibility rules to the host as to a guest.
  const visible = view(g, me)
  const prior = visible.players[me].priorSeen || []
  const known = new Map(prior.map((c) => [c, '此前']))
  for (const c of visible.board) known.set(c, '公共牌')
  visible.players.forEach((p, i) => {
    for (const c of p.hole) known.set(c, i === me ? '底牌' : '亮牌')
  })
  const values = [...ranks].reverse()
  const suits = { s: '♠', h: '♥', d: '♦', c: '♣' }
  const rankLabel = (r) => r === 'T' ? '10' : r
  const left = values.map(() => 4)
  const cells = Object.entries(suits).map(([s, sign]) =>
    values.map((r, i) => {
      const source = known.get(r + s)
      if (source) left[i]--
      const label = `${sign}${rankLabel(r)} · ${source || '未见'}`
      return `<span class="tracker-cell ${s}" data-source="${source || ''}" role="img" aria-label="${label}" title="${label}">${sign}</span>`
    }).join('')
  ).join('')
  const shuffleNext = g.result && pileCounts(g).stock < cardsNeeded(g.players.length, g.burn)
  return `<section class="tracker">
    ${g.continuous ? `<div class="tracker-deck">第 ${g.deckNumber} 副 · ${shuffleNext ? '余牌不足，下一手重洗' : `此前已见 ${prior.length} 张`}</div>` : ''}
    <div class="tracker-summary">已见 ${known.size} 张<strong>未见 ${52 - known.size} 张</strong></div>
    <div class="tracker-key"><span data-source="底牌">我的底牌</span><span data-source="公共牌">公共牌</span><span data-source="亮牌">对手亮牌</span>${g.continuous ? '<span data-source="此前">此前</span>' : ''}</div>
    <div class="tracker-grid">
      ${values.map((r) => `<b>${rankLabel(r)}</b>`).join('')}
      ${cells}
      ${left.map((n) => `<small>${n}</small>`).join('')}
    </div>
    <p>底部数字是各点数未见的张数。未见牌包括其他人的暗牌和盖住的废牌，不能当作牌堆余量。</p>
  </section>`
}

export function feed(g, me, tab, records = []) {
  if (tab === 3 && g.tracker) return trackerHtml(g, me)
  if (tab === 1) return historyFeed(records)
  if (tab === 2) return ranking()
  const rows = []
  for (let s = 0; s <= g.street; s++) {
    const actions = g.history.filter((a) => a.street === s)
    rows.push(`<div class="divider">${streets[s]}${s ? '圈' : ''}</div>`)
    for (const { seat, label, amount } of actions) {
      const p = g.players[seat]
      const mapped = actionDisplay(label)
      rows.push(`<div class="row">${pixelAvatar(p.name, '', p.avatarKey)}<span class="row-name">${whoTag(p, g.players[me])}</span>
       <span class="row-act ${mapped.cls}">${mapped.text}</span>
       <b class="row-amount">${toCents(amount) > 0 ? '<i></i>' + num(amount) : ''}</b></div>`)
    }
  }
  if (!g.result && g.actor >= 0) {
    const p = g.players[g.actor]
    rows.push(
      `<div class="row now">${pixelAvatar(p.name, '', p.avatarKey)}<span class="row-name">${whoTag(
        p,
        g.players[me]
      )}</span><span class="row-act act-think">${g.actor === me ? '轮到你行动' : '思考中…'}</span></div>`
    )
  } else if (g.result) rows.push('<button class="plain" data-do="result">查看结算详情 ' + icon('right', 15) + '</button>')
  return rows.join('')
}

export function paintFeed(g, seat, tab, records) {
  const tabDefs = [
    ['牌局记录', 'list'],
    ['历史对局', 'history'],
    ['牌型速查', 'cards'],
  ]
  if (g.tracker) tabDefs.push(['记牌器', 'dice'])
  else if (tab === 3) tab = 0
  $('tabs').innerHTML = tabDefs
    .map(
      ([text, ico], i) =>
        `<button data-do="tab" class="${i === tab ? 'selected' : ''}" data-index="${i}">${icon(
          ico,
          16
        )}${text}</button>`
    )
    .join('')
  $('feedBody').innerHTML = feed(g, seat, tab, records)
  if (tab === 0) $('feedBody').scrollTop = $('feedBody').scrollHeight
}

export function paint(g, seat, room, tips, tab, records = [], anim = true) {
  const handKey = `${room?.code || 'solo'}-${g.number}-${g.players.map((p) => p.id).join(',')}-${
    g.players[seat]?.hole?.join('') || ''
  }`
  const isNewHand = handKey !== animState.handKey
  const dealing = !g.result && g.actor === -1
  const prevShown = isNewHand ? new Set() : animState.shownSeats
  const prevHadResult = isNewHand ? false : animState.hadResult
  const isNewResult = !!g.result && !prevHadResult

  $('bar').innerHTML = topBar(g, room)
  $('seats').className = 'size' + g.players.length
  $('seats').innerHTML = layout(g, seat, { prevShown, anim })
  $('center').innerHTML = board(g)
  // Keep the live slider and input focus during same-turn preference and network updates.
  const betKey = !g.result && g.actor === seat && !room?.reconnecting
    ? `${handKey}-${seat}-${g.history.length}-${g.street}-${g.target}-${g.players[seat].bet}-${legal(g).max}` : ''
  if (!betKey || betKey !== animState.betKey) {
    $('actions').innerHTML = dealing
      ? '<div class="wait"><span class="pulse"></span><span id="dealStatus">发牌中</span><button class="secondary" data-do="skipDeal">跳过动画</button></div>'
      : controls(g, seat, room, isNewResult, anim)
    animState.betKey = betKey
  }
  const coachEl = $('coach')
  coachEl.hidden = !tips
  coachEl.innerHTML = !tips ? '' : dealing
    ? `<div class="coach-head">${icon('cards')} 发牌规则</div><p>从庄家左手边开始，顺时针每人一张，发两圈。${
        g.burn ? '每轮发公共牌前先盖掉一张，称为烧牌。' : '本桌关闭了烧牌。'
      }烧牌和弃牌本手都不会再使用。</p>`
    : coach(g, seat, tips)
  paintFeed(g, seat, tab, records)

  animState.handKey = handKey
  animState.hadResult = !!g.result
  animState.shownSeats = new Set(
    g.result?.showdown
      ? g.players.map((p, i) => (i !== seat && !p.folded ? i : -1)).filter((i) => i >= 0)
      : []
  )
}
