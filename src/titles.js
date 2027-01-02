// 纯本地结算分析与称号匹配引擎。
// 严格仅读取当前座位可见的牌面（自己的底牌、公开公共牌、摊牌时亮出的对手牌），绝不窥探未亮出的对手底牌。

import { bestFive, evaluate, pot, ranks, roundChips, toCents } from './poker.js'
import { SORTED_TITLE_RULES, TITLE_RULES, TITLE_TIERS } from './titles.config.js'

const RAISE_LABELS = new Set(['下注', '加注至', '全下', '全下至'])

function rankVal(card) {
  return ranks.indexOf(card?.[0] || '')
}

export function isWeakPreflopHole(hole) {
  if (!Array.isArray(hole) || hole.length !== 2) return false
  const [a, b] = hole
  const r1 = rankVal(a)
  const r2 = rankVal(b)
  if (r1 < 0 || r2 < 0) return false
  if (r1 === r2) return false // pocket pair
  const suited = a[1] === b[1]
  const hi = Math.max(r1, r2)
  const lo = Math.min(r1, r2)
  const gap = hi - lo
  // High card < J (index 9 => 'J') and not suited connectors/one-gappers
  return hi < 9 && !(suited && gap <= 2) && gap > 1
}

function categoryOf(score) {
  return score > 0 ? Math.floor(score / 15 ** 5) : -1
}

function fmtNum(n) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(roundChips(Number(n) || 0))
}

export function analyzeHand(g, seat) {
  const me = g?.players?.[seat]
  if (!g?.result || !me) return null

  const totalPot = pot(g)
  const bb = Math.max(0.02, Number(g.bb) || 20)
  const payout = g.result.payouts[seat] || 0
  const paid = me.paid || 0
  const delta = roundChips(payout - paid)
  const showdown = !!g.result.showdown
  const myFolded = !!me.folded

  const winnerIndices = [...new Set(g.result.pots.filter((v) => !v.refund).flatMap((v) => v.winners))]
  const iWon = toCents(delta) > 0 || (winnerIndices.includes(seat) && toCents(delta) >= 0)

  const myHistory = (g.history || []).filter((h) => h.seat === seat)
  const myRaises = myHistory.filter((h) => RAISE_LABELS.has(h.label)).length
  const wentAllIn = !!me.allIn || myHistory.some((h) => h.label === '全下' || h.label === '全下至')

  const myHole = Array.isArray(me.hole) && me.hole.length === 2 ? me.hole : []
  const board = Array.isArray(g.board) ? g.board : []
  const canEvalMyFive = myHole.length === 2 && board.length >= 3
  const myBest = canEvalMyFive ? bestFive([...myHole, ...board]) : null
  const myScore = myBest ? myBest.score : 0
  const myCategory = myBest ? categoryOf(myScore) : -1
  const preflopWeak = isWeakPreflopHole(myHole)

  // Winner best 5 (only available when showdown & winner hole cards are locally visible)
  const leadWinnerIdx = winnerIndices[0]
  const leadWinner = leadWinnerIdx >= 0 ? g.players[leadWinnerIdx] : null
  let winnerBest = null
  let winnerScore = 0
  if (showdown && board.length >= 3) {
    for (const idx of winnerIndices) {
      const wp = g.players[idx]
      if (wp?.hole?.length === 2) {
        const b = bestFive([...wp.hole, ...board])
        if (b.score > winnerScore) {
          winnerScore = b.score
          winnerBest = b
        }
      }
    }
  }

  // Local-only "could have won but folded" & "good fold" detection at showdown
  let missedWin = false
  let missedSplit = false
  let goodFold = false
  if (myFolded && showdown && myBest && winnerScore > 0) {
    if (myScore > winnerScore) missedWin = true
    else if (myScore === winnerScore) missedSplit = true
    else if (paid / bb <= 2.5 && totalPot / bb >= 10) goodFold = true
  }

  // Postflop strong hand folded even without showdown (still 100% local: only uses own hole + public board)
  const foldedStrongHand = myFolded && !missedWin && !missedSplit && canEvalMyFive && myCategory >= 2

  // Local-only "should not have won (weak hand / bluff) yet won" detection
  const bluffWin =
    iWon &&
    !showdown &&
    myRaises > 0 &&
    ((canEvalMyFive && myCategory === 0) || (!canEvalMyFive && preflopWeak))

  const underdogWin =
    iWon && showdown && myBest !== null && (myCategory === 0 || (myCategory === 1 && totalPot / bb >= 8))

  const badBeat = !iWon && !myFolded && showdown && myCategory >= 3 && Math.abs(delta) / bb >= 6

  return {
    seat,
    myName: me.name,
    iWon,
    myFolded,
    showdown,
    delta,
    paid,
    payout,
    totalPot,
    bb,
    deltaBB: delta / bb,
    paidBB: paid / bb,
    potBB: totalPot / bb,
    paidRatio: totalPot > 0 ? paid / totalPot : 0,
    potShare: totalPot > 0 ? Math.abs(delta) / totalPot : 0,
    wentAllIn,
    myRaises,
    myHole,
    board,
    myBest,
    myScore,
    myCategory,
    preflopWeak,
    winnerIndices,
    winnerNames: winnerIndices.map((i) => g.players[i]?.name || '玩家'),
    leadWinnerName: leadWinner?.name || '',
    winnerBest,
    winnerScore,
    missedWin,
    missedSplit,
    foldedStrongHand,
    bluffWin,
    underdogWin,
    goodFold,
    badBeat,
  }
}

export function evaluateTitle(g, seat) {
  const ctx = analyzeHand(g, seat)
  if (!ctx) return null
  const rule = SORTED_TITLE_RULES.find((r) => r.match(ctx)) || SORTED_TITLE_RULES.at(-1)
  const tierInfo = TITLE_TIERS[rule.tier] || TITLE_TIERS.steady

  let insight = ''
  const tags = []

  if (ctx.missedWin && ctx.myBest && ctx.winnerBest) {
    insight = `若未弃牌，你的「${ctx.myBest.name}」本可击败 ${ctx.leadWinnerName} 的「${ctx.winnerBest.name}」，白白错失 ${fmtNum(
      ctx.totalPot
    )} 底池！`
    tags.push('本可获胜', `误弃 ${ctx.myBest.name}`, `错失 ${fmtNum(ctx.totalPot)} 池`)
  } else if (ctx.missedSplit && ctx.myBest) {
    insight = `若未弃牌，你的「${ctx.myBest.name}」与赢家同分，本来至少能平分 ${fmtNum(ctx.totalPot)} 底池！`
    tags.push('本可平分', `误弃 ${ctx.myBest.name}`)
  } else if (ctx.foldedStrongHand && ctx.myBest) {
    insight = `你在牌桌已组成「${ctx.myBest.name}」却选择了弃牌，略微可惜。`
    tags.push(`弃掉 ${ctx.myBest.name}`, `投入 ${fmtNum(ctx.paid)}`)
  } else if (ctx.bluffWin) {
    insight = ctx.myBest
      ? `牌面仅「${ctx.myBest.name}」，却凭借 ${ctx.myRaises} 次主动施压逼退全部对手，净赚 +${fmtNum(ctx.delta)}！`
      : `拿着弱起手牌主动加注 ${ctx.myRaises} 次逼退全场，空手收走 +${fmtNum(ctx.delta)}！`
    tags.push('以弱诈强', `主动加注 ${ctx.myRaises} 次`, `净赚 +${fmtNum(ctx.delta)}`)
  } else if (ctx.goodFold && ctx.myBest && ctx.winnerBest) {
    insight = `摊牌证实你的「${ctx.myBest.name}」不敌 ${ctx.leadWinnerName} 的「${ctx.winnerBest.name}」，仅投入 ${fmtNum(
      ctx.paid
    )} 就躲过 ${fmtNum(ctx.totalPot)} 大池！`
    tags.push('神级避坑', `仅损 ${fmtNum(ctx.paid)}`, `躲过 ${fmtNum(ctx.totalPot)} 池`)
  } else if (ctx.badBeat && ctx.myBest && ctx.winnerBest) {
    insight = `手握「${ctx.myBest.name}」却撞上 ${ctx.leadWinnerName} 的「${ctx.winnerBest.name}」，痛失 ${fmtNum(
      Math.abs(ctx.delta)
    )}。`
    tags.push(`大牌被反杀`, `${ctx.myBest.name} 负于 ${ctx.winnerBest.name}`)
  } else if (ctx.underdogWin && ctx.myBest) {
    insight = `仅凭「${ctx.myBest.name}」就在摊牌中赢下 ${fmtNum(ctx.totalPot)} 底池！`
    tags.push(`爆冷收池`, `${ctx.myBest.name} 制胜`)
  } else if (ctx.iWon) {
    insight = ctx.showdown && ctx.myBest
      ? `凭借「${ctx.myBest.name}」强势拿下底池，本手净赢 +${fmtNum(ctx.delta)}。`
      : `对手全部弃牌，顺利收下 +${fmtNum(ctx.delta)} 底池。`
    if (ctx.myBest && ctx.showdown) tags.push(ctx.myBest.name)
    if (ctx.wentAllIn) tags.push('All-in 获胜')
    if (ctx.delta > 0) tags.push(`净赢 +${fmtNum(ctx.delta)}`)
  } else if (ctx.delta < 0) {
    insight = ctx.wentAllIn
      ? `本手全下投入 ${fmtNum(ctx.paid)} 未能翻盘，净损 ${fmtNum(ctx.delta)}。`
      : `本手投入 ${fmtNum(ctx.paid)}，净损 ${fmtNum(ctx.delta)}。`
    if (ctx.wentAllIn) tags.push('全下翻车')
    tags.push(`投入 ${fmtNum(ctx.paid)}`)
  } else {
    insight = `本手收支平衡，准备迎接下一手牌。`
    tags.push(`底池 ${fmtNum(ctx.totalPot)}`)
  }

  return {
    rule,
    tierInfo,
    ctx,
    insight,
    tags: tags.slice(0, 3),
  }
}

// 为「称号图鉴 · 本地效果预览」构造对应的逼真演示结算场景，方便用户一键查看每种样式与动画效果。
export function buildDemoScene(titleId, myName = '你', myAvatarKey = '') {
  const rule = TITLE_RULES.find((r) => r.id === titleId) || TITLE_RULES[0]
  const basePlayers = [
    { id: 'me', name: myName || '你', avatar: 0, avatarKey: myAvatarKey, kind: 'human', team: 0, stack: 2400, net: 400 },
    { id: 'b1', name: '五条悟', avatar: 1, avatarKey: '五条悟', kind: 'local', style: '激进', team: 1, stack: 1650, net: -350 },
    { id: 'b2', name: '两面宿傩', avatar: 2, avatarKey: '两面宿傩', kind: 'local', style: '均衡', team: 0, stack: 1950, net: -50 },
  ]

  const makeGame = ({ board, holes, folded, paid, payouts, showdown, allIn = [], raises = 0, bb = 20 }) => {
    const players = basePlayers.map((p, i) => ({
      ...p,
      hole: holes[i],
      folded: !!folded[i],
      paid: paid[i],
      bet: 0,
      allIn: !!allIn[i],
    }))
    const winnerSet = payouts
      .map((amt, i) => (amt > 0 ? i : -1))
      .filter((i) => i >= 0)
    const total = paid.reduce((s, x) => s + x, 0)
    const history = Array.from({ length: raises }, () => ({ seat: 0, street: 1, label: '加注至', amount: bb * 4 }))
    if (allIn[0]) history.push({ seat: 0, street: 2, label: '全下', amount: paid[0] })
    return {
      number: 8,
      bb,
      teams: false,
      board,
      players,
      history,
      result: {
        showdown,
        payouts,
        pots: [{ amount: total, winners: winnerSet.length ? winnerSet : [1], refund: false }],
        triggers: [],
      },
    }
  }

  const presets = {
    god: () =>
      makeGame({
        board: ['Ah', 'Ad', 'Ks', '7c', '2d'],
        holes: [['As', 'Kh'], ['Kd', 'Kc'], ['Qs', 'Js']],
        folded: [false, false, true],
        paid: [420, 420, 60],
        payouts: [900, 0, 0],
        showdown: true,
        raises: 2,
      }),
    monster: () =>
      makeGame({
        board: ['Qs', 'Jd', '9c', '4h'],
        holes: [['7c', '2d'], ['Ah', 'Kd'], ['Ts', 'Td']],
        folded: [false, true, true],
        paid: [260, 120, 80],
        payouts: [460, 0, 0],
        showdown: false,
        raises: 2,
      }),
    bluff_king: () =>
      makeGame({
        board: ['Kh', '9s', '5d'],
        holes: [['7d', '3c'], ['Qh', 'Jh'], ['8c', '8d']],
        folded: [false, true, true],
        paid: [80, 40, 20],
        payouts: [140, 0, 0],
        showdown: false,
        raises: 1,
      }),
    missed_win: () =>
      makeGame({
        board: ['Qs', 'Qd', '9h', '5c', '2s'],
        holes: [['Qh', '9s'], ['Ks', 'Kd'], ['Jc', '9d']],
        folded: [true, false, false],
        paid: [60, 380, 380],
        payouts: [0, 820, 0],
        showdown: true,
      }),
    folded_strong: () =>
      makeGame({
        board: ['Ah', '9d', '9s', '4c'],
        holes: [['As', 'Kd'], ['Qh', 'Qs'], ['8h', '7h']],
        folded: [true, false, true],
        paid: [80, 220, 60],
        payouts: [0, 360, 0],
        showdown: false,
      }),
    chosen_one: () =>
      makeGame({
        board: ['Ts', 'Js', 'Qs', '3d', '8c'],
        holes: [['As', 'Ks'], ['Ah', 'Ad'], ['Jh', 'Jd']],
        folded: [false, false, true],
        paid: [600, 600, 40],
        payouts: [1240, 0, 0],
        showdown: true,
        allIn: [true, true, false],
        raises: 2,
      }),
    allin_hero: () =>
      makeGame({
        board: ['Ac', '8d', '4s', '2h', '9c'],
        holes: [['Ad', 'Qd'], ['Kh', 'Qh'], ['7s', '6s']],
        folded: [false, false, true],
        paid: [140, 140, 20],
        payouts: [300, 0, 0],
        showdown: true,
        allIn: [true, false, false],
        raises: 1,
      }),
    underdog: () =>
      makeGame({
        board: ['Kc', 'Qd', '8s', '4h', '2c'],
        holes: [['Ah', '7d'], ['Jd', '9d'], ['6s', '5s']],
        folded: [false, false, true],
        paid: [120, 120, 40],
        payouts: [280, 0, 0],
        showdown: true,
      }),
    bad_beat: () =>
      makeGame({
        board: ['8s', '8h', 'Kd', '4c', '2d'],
        holes: [['8c', 'Jd'], ['Kh', 'Ks'], ['9h', '7h']],
        folded: [false, false, true],
        paid: [260, 260, 40],
        payouts: [0, 560, 0],
        showdown: true,
        raises: 1,
      }),
    philanthropist: () =>
      makeGame({
        board: ['Ah', 'Kd', '7s', '3c', '2h'],
        holes: [['Qh', 'Jd'], ['As', 'Kc'], ['9d', '8d']],
        folded: [false, false, true],
        paid: [400, 400, 40],
        payouts: [0, 840, 0],
        showdown: true,
        allIn: [true, false, false],
      }),
    stubborn: () =>
      makeGame({
        board: ['Jc', '9d', '6s', '2h', 'Kd'],
        holes: [['Qd', 'Td'], ['Kh', 'Jh'], ['5c', '4c']],
        folded: [false, false, true],
        paid: [140, 140, 20],
        payouts: [0, 300, 0],
        showdown: true,
        raises: 2,
      }),
    shark: () =>
      makeGame({
        board: ['Ah', 'Tc', '6d', '2s', 'Kd'],
        holes: [['As', 'Qd'], ['Ks', 'Js'], ['7c', '5c']],
        folded: [false, false, true],
        paid: [200, 200, 40],
        payouts: [440, 0, 0],
        showdown: true,
        raises: 2,
      }),
    good_fold: () =>
      makeGame({
        board: ['Ks', 'Kd', 'Jh', '4s', '2c'],
        holes: [['Qd', '9d'], ['Kh', 'Kc'], ['Js', 'Jd']],
        folded: [true, false, false],
        paid: [20, 320, 320],
        payouts: [0, 660, 0],
        showdown: true,
      }),
    stealth_steal: () =>
      makeGame({
        board: ['As', 'Kd', '7c'],
        holes: [['Ah', 'Qc'], ['Jh', 'Th'], ['8d', '7d']],
        folded: [false, true, true],
        paid: [60, 40, 20],
        payouts: [120, 0, 0],
        showdown: false,
        raises: 1,
      }),
    steady_win: () =>
      makeGame({
        board: ['Qh', '8s', '5d', '2c', '9h'],
        holes: [['Qs', 'Jc'], ['9s', '7s'], ['4d', '3d']],
        folded: [false, false, true],
        paid: [60, 60, 20],
        payouts: [140, 0, 0],
        showdown: true,
      }),
    tactical_fold: () =>
      makeGame({
        board: ['Ah', 'Kd', 'Qs'],
        holes: [['6c', '2d'], ['As', 'Ks'], ['Jc', 'Tc']],
        folded: [true, false, true],
        paid: [20, 80, 40],
        payouts: [0, 140, 0],
        showdown: false,
      }),
    neutral: () =>
      makeGame({
        board: ['As', 'Ks', 'Qs', 'Js', 'Ts'],
        holes: [['9d', '2c'], ['8h', '3d'], ['7c', '4h']],
        folded: [false, false, true],
        paid: [60, 60, 20],
        payouts: [70, 70, 0],
        showdown: true,
      }),
  }

  const g = (presets[rule.id] || presets.god)()
  const verdict = evaluateTitle(g, 0)
  // Ensure the requested preview rule is highlighted even if thresholds overlap slightly
  return {
    game: g,
    verdict: {
      ...verdict,
      rule,
      tierInfo: TITLE_TIERS[rule.tier] || TITLE_TIERS.steady,
    },
  }
}
