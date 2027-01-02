import { dealOrder, deck, streets } from './poker.js'
import { card } from './art.js'

const boardSizes = [0, 3, 4, 5]

// Only public events belong in the timeline. Never read the host's deck or discards.
export function dealFrame(g, key) {
  return {
    key,
    deckNumber: g.deckNumber,
    street: g.street,
    folded: g.history.filter((a) => a.label === '弃牌').map((a) => a.seat),
  }
}

export function dealPlan(g, before, after) {
  const fresh = before?.key !== after.key
  const start = fresh ? 0 : before.street
  const steps = []
  if (fresh) {
    // Joining a game already in progress should show its current state immediately.
    if (!g.lesson && g.history.length > 2) return []
    const size = g.players.length
    dealOrder(size, g.dealer).forEach((seat, i) => {
      steps.push({ type: 'hole', seat, index: Math.floor(i / size) })
    })
  } else {
    for (const seat of after.folded.slice(before.folded.length)) steps.push({ type: 'fold', seat })
  }
  for (let street = start + 1; street <= after.street; street++) {
    if (g.burn) steps.push({ type: 'burn', street })
    for (let i = boardSizes[street - 1]; i < boardSizes[street]; i++) {
      steps.push({ type: 'board', street, index: i })
    }
  }
  return steps
}

export function pileCounts(g) {
  const burns = g.burn ? g.street : 0
  const folded = 2 * g.players.filter((p) => p.folded).length
  const dealt = g.undealt ? 0 : 2 * g.players.length
  const start = g.stockAtDeal ?? deck.length
  return { stock: start - dealt - burns - g.board.length, waste: deck.length - start + burns + folded, burns, folded }
}

// Hide the result and unturned board until the corresponding cards have landed.
export function previewDeal(g, before, steps) {
  const fresh = steps[0].type === 'hole'
  const street = fresh ? 0 : before.street
  const players = g.players.map((p, i) => ({
    ...p,
    stack: p.stack - (g.result?.payouts[i] || 0),
    hole: fresh ? [] : p.hole,
    folded: !fresh && before.folded.includes(i),
  }))
  return { ...g, players, undealt: fresh, board: g.board.slice(0, boardSizes[street]), street, result: null, actor: -1 }
}

function center(el, stage) {
  const rect = el.getBoundingClientRect()
  return [rect.left + rect.width / 2 - stage.left, rect.top + rect.height / 2 - stage.top]
}

async function fly(stage, source, target, type, signal) {
  const bounds = stage.getBoundingClientRect()
  const [x, y] = center(source, bounds)
  const [tx, ty] = center(target, bounds)
  const flying = document.createElement('div')
  flying.className = 'flying-card ' + type
  flying.setAttribute('aria-hidden', 'true')
  flying.innerHTML = card('?') + (type === 'fold' ? card('?') : '')
  stage.append(flying)
  const pose = (a, b, angle, scale) =>
    `translate(${a}px,${b}px) translate(-50%,-50%) rotate(${angle}deg) scale(${scale})`
  const flight = flying.animate([
    { transform: pose(x, y, -14, 0.65) },
    { transform: pose((x + tx) / 2, (y + ty) / 2 - (type === 'burn' ? 32 : 16), 8, 1.1) },
    { transform: pose(tx, ty, type === 'burn' ? 22 : -4, type === 'board' ? 1.35 : 0.8) },
  ], { duration: { hole: 155, fold: 265, burn: 420, board: 235 }[type], easing: 'ease-in-out' })
  const stop = () => flight.cancel()
  signal.addEventListener('abort', stop, { once: true })
  try {
    await flight.finished
  } finally {
    signal.removeEventListener('abort', stop)
    flying.remove()
  }
}

export async function animateDeal(g, me, steps, signal, onVisible) {
  const stage = document.querySelector('.stage')
  const stock = stage.querySelector('.stock')
  const waste = stage.querySelector('.waste')
  const phase = stage.querySelector('.phase')
  const status = document.getElementById('dealStatus')
  const pocket = (i) => stage.querySelector(`[data-seat="${i}"] .pocket`)
  const count = (pile, n) => {
    const label = pile.querySelector('b')
    label.textContent = Number(label.textContent) + n
  }
  for (const step of steps) {
    if (signal.aborted) return
    const { type, seat, index, street } = step
    const dealing = type === 'hole'
    const folding = type === 'fold'
    const burning = type === 'burn'
    const target = dealing ? pocket(seat).children[index]
      : type === 'board' ? stage.querySelector('.board').children[index] : waste.querySelector('.playing')
    if (street) phase.textContent = streets[street]
    status.textContent = dealing ? `第 ${index + 1} 圈 · 发给 ${g.players[seat].name}`
      : folding ? '弃牌入堆' : burning ? `${streets[street]}前 · 烧一张牌` : `发出${streets[street]}`
    if (folding) pocket(seat).style.visibility = 'hidden'
    else count(stock, -1)
    await fly(stage, folding ? pocket(seat) : stock.querySelector('.playing'), target, type, signal)
    if (signal.aborted) return
    if (dealing) {
      target.outerHTML = seat === me ? card(g.players[me].hole[index], 'anim-reveal') : card('?')
      if (seat === me) onVisible(step)
    } else if (type === 'board') {
      target.outerHTML = card(g.board[index], 'anim-flip')
      onVisible(step)
    } else {
      count(waste, folding ? 2 : 1)
      waste.classList.remove('unused')
      waste.animate([{ transform: 'scale(1.14)' }, { transform: 'scale(1)' }], 200)
    }
  }
  const reveals = stage.querySelectorAll('.anim-flip,.anim-reveal')
  await Promise.allSettled([...reveals].flatMap((el) => el.getAnimations().map((a) => a.finished)))
}
