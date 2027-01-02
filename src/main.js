import { RepoStorage, resolveRepoId } from './lib/repo-storage.js'
import { deal, act, legal, nextHand, roundChips, normalizeBreaker, toCents, startingStacks, chipSettings } from './poker.js'
import { localMove, remoteMove, settings, styles } from './ai.js'
import { Room, nickname, turn } from './room.js'
import { normalizeBrokerUrl } from './lib/lan-webrtc.js'
import { icon } from './art.js'
import { pixelAvatar, FEATURED_AVATARS } from './pixel.js'
import { $, paint, paintFeed, setAmount, escape, scores, team, meTag, num } from './table.js'
import {
  head,
  setup,
  buyInSummary,
  aiForm,
  friendsPage,
  lobby,
  summary,
  settingsPage,
  historyDetail,
  netStatusHtml,
  playerInfoPage,
  settlementOverlayHtml,
  cardRules,
  titleGalleryPage,
  formatBreakerBill,
} from './dialogs.js'
import { lessons, lessonPage, rankPage } from './learn.js'
import { guidePage, pickCard } from './guide.js'
import { pickRandomName, pickUniqueNames, validTemplate } from './names.js'
import { buildRecord, sanitizeHistory, appendHistory, playerLocalStats } from './history.js'
import { sound } from './sound.js'
import { evaluateTitle, buildDemoScene } from './titles.js'
import { animateDeal, dealFrame, dealPlan, previewDeal } from './dealer.js'

const repoId = await resolveRepoId()
const store = new RepoStorage(repoId)
const localSignal = document.querySelector('meta[name="local-signal"]')?.content
const params = new URL(location.href).searchParams
let invite = params.get('room') || ''
const inviteWss = (params.get('wss') || '').trim()
const inviteRelay = params.get('relay') === '1'
const makeUid = () =>
  globalThis.crypto?.randomUUID?.() || 'u_' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36)
const dialog = $('dialog')
let profile = {
  uid: makeUid(),
  name: '玩家',
  avatarKey: '',
  autoName: false,
  nameTemplate: 'normal',
  pace: 850,
  tips: true,
  sound: true,
  anim: true,
  progress: [],
  visited: false,
}
let netConfig = { customWss: '', forceRelay: false }
let options = {
  size: 5,
  style: '多种风格',
  mode: 'local',
  bb: 20,
  autoBlind: true,
  buyIn: 2000,
  buyInMode: 'each',
  teams: false,
  nameTemplate: 'normal',
  breaker: { mode: 'zero', maxLoss: 0, maxWin: 0 },
}
let matchHistory = []
let game, practiceGame, room, config, previous, aiTimer, aiRequest, testRequest, messageTimer
let pendingTimers = []
let lastFrame, currentDeal
let seat = 0,
  tab = 0,
  panel = '',
  course = 0,
  pending = false,
  sessionId = 1,
  recordedKey = '',
  overlayKey = ''
let settleAnimTimer = null,
  overlayIsDemo = false
let guideStep = 0,
  guideChoice = '',
  rankOrigin = 'learn',
  quizAnswer = null
const solo = () => !room?.game

function restore(data) {
  if (!data || !Array.isArray(data.progress) || ![300, 850, 1600].includes(data.pace))
    throw Error('备份格式不正确')
  return {
    uid: typeof data.uid === 'string' && data.uid.trim() ? data.uid.trim().slice(0, 40) : makeUid(),
    name: nickname(data.name) || '玩家',
    avatarKey: typeof data.avatarKey === 'string' ? data.avatarKey.trim().slice(0, 16) : '',
    autoName: !!data.autoName,
    nameTemplate: validTemplate(data.nameTemplate),
    pace: data.pace,
    tips: !!data.tips,
    sound: data.sound !== false,
    anim: data.anim !== false,
    visited: !!data.visited,
    progress: lessons.flatMap((_, i) => (data.progress.includes(i) ? [i] : [])),
  }
}
try {
  profile = restore(store.load())
  options.nameTemplate = profile.nameTemplate
} catch {
  /* First visit or storage unavailable. */
}
try {
  const savedNet = store.load('netConfig')
  if (savedNet && typeof savedNet === 'object') {
    netConfig = {
      customWss: typeof savedNet.customWss === 'string' ? savedNet.customWss : '',
      forceRelay: !!savedNet.forceRelay,
    }
  }
} catch {
  /* Storage unavailable. */
}
function saveNetConfig() {
  try {
    store.save(netConfig, 'netConfig')
  } catch {
    /* Storage unavailable. */
  }
}
if (inviteWss || inviteRelay) {
  if (inviteWss) netConfig.customWss = inviteWss
  if (inviteRelay) netConfig.forceRelay = true
  saveNetConfig()
}
function clearPendingTimers() {
  for (const t of pendingTimers) clearTimeout(t)
  pendingTimers = []
}
try {
  matchHistory = sanitizeHistory(store.load('history'))
} catch {
  matchHistory = []
}
function save() {
  try {
    store.save(profile)
  } catch {
    toast('浏览器未允许保存学习进度')
  }
}
function saveHistory() {
  try {
    store.save(matchHistory, 'history')
  } catch {
    /* Storage unavailable or full. */
  }
}
function recordHand() {
  if (!game?.result) return
  const key = `${room?.code || 'solo-' + sessionId}-${game.number}`
  if (recordedKey === key) return
  recordedKey = key
  const rec = buildRecord(game, seat, room?.game ? room : null)
  if (!rec) return
  matchHistory = appendHistory(matchHistory, rec)
  saveHistory()
}

function toast(text) {
  clearTimeout(messageTimer)
  $('toast').textContent = text
  $('toast').hidden = false
  const parent = dialog.open ? dialog : document.body
  if ($('toast').parentNode !== parent) parent.append($('toast'))
  messageTimer = setTimeout(() => {
    $('toast').hidden = true
  }, 3500)
}
function hide() {
  testRequest?.abort()
  if (dialog.contains($('toast'))) document.body.append($('toast'))
  dialog.close()
  dialog.replaceChildren()
  panel = ''
}
function show(type, title, html) {
  if (dialog.contains($('toast'))) document.body.append($('toast'))
  panel = type
  dialog.innerHTML = head(title, html)
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
function closePanel() {
  if (panel === 'ai' && previous === 'lobby' && room) {
    testRequest?.abort()
    return displayLobby()
  }
  if (panel === 'ai' && previous === 'setup') {
    testRequest?.abort()
    return setupPage()
  }
  if (room && !room.game) return leave()
  hide()
}
let lastSound = {
  handKey: '',
  historyLen: 0,
  boardLen: 0,
  hadResult: false,
  wasMyTurn: false,
}

function applyPrefs() {
  sound.setEnabled(profile.sound !== false)
  document.body.classList.toggle('no-anim', profile.anim === false)
  const btn = $('soundButton')
  if (btn) {
    const on = profile.sound !== false
    btn.innerHTML = icon(on ? 'volume' : 'mute', 20)
    btn.classList.toggle('muted', !on)
    btn.setAttribute('aria-pressed', String(on))
    btn.title = on ? '声音已开启（点击静音）' : '声音已关闭（点击开启）'
  }
}

function closeSettleOverlay() {
  clearTimeout(settleAnimTimer)
  overlayIsDemo = false
  const el = $('settlementOverlay')
  if (!el) return
  el.hidden = true
  el.classList.remove('skipped', 'done-anim')
  el.innerHTML = ''
}

function skipSettleOverlayAnim() {
  const el = $('settlementOverlay')
  if (!el || el.hidden) return
  if (el.classList.contains('skipped') || el.classList.contains('done-anim')) {
    return closeSettleOverlay()
  }
  clearTimeout(settleAnimTimer)
  el.classList.add('skipped', 'done-anim')
}

function openSettleOverlay(g, seatIdx, roomRef, verdict, { demo = false } = {}) {
  const el = $('settlementOverlay')
  if (!el || !g?.result || !verdict) return
  clearTimeout(settleAnimTimer)
  overlayIsDemo = !!demo
  el.classList.remove('skipped', 'done-anim')
  el.innerHTML = settlementOverlayHtml(g, seatIdx, roomRef, verdict, { demo })
  el.hidden = false
  if (profile.anim === false && !demo) {
    el.classList.add('skipped', 'done-anim')
    return
  }
  settleAnimTimer = setTimeout(() => {
    if (!el.hidden) {
      el.classList.add('done-anim')
    }
  }, 1350)
}

function maybeShowSettlement(g, seatIdx, verdict) {
  if (!g?.result) {
    closeSettleOverlay()
    return
  }
  const key = `${room?.code || 'solo-' + sessionId}-${g.number}`
  if (overlayKey === key) return
  overlayKey = key
  if (profile.anim === false && !g.result.triggers?.length) return
  if (dialog.open) hide()
  openSettleOverlay(g, seatIdx, room?.game ? room : null, verdict, { demo: false })
}

function playGameSounds(g, seatIdx, verdict = null) {
  if (!g) return
  const handKey = `${room?.code || 'solo-' + sessionId}-${g.number}`
  const isNewHand = handKey !== lastSound.handKey
  const isMyTurn = !g.result && g.actor === seatIdx

  if (isNewHand) {
    const hadPrevious = !!lastSound.handKey
    lastSound = {
      handKey,
      historyLen: g.history.length,
      boardLen: g.board.length,
      hadResult: !!g.result,
      wasMyTurn: isMyTurn,
    }
    if (hadPrevious) {
      sound.play('deal')
      if (isMyTurn) setTimeout(() => sound.play('turn'), 200)
    }
    return
  }

  if (g.history.length > lastSound.historyLen) {
    const lastAct = g.history[g.history.length - 1]
    if (lastAct) {
      if (lastAct.label === '弃牌') sound.play('fold')
      else if (lastAct.label === '过牌') sound.play('check')
      else if (['下注', '加注至', '全下', '全下至'].includes(lastAct.label)) sound.play('raise')
      else if (lastAct.label === '跟注') sound.play('chip')
    }
  }
  if (g.board.length > lastSound.boardLen) {
    setTimeout(() => sound.play('flip'), 90)
  }
  if (g.result && !lastSound.hadResult) {
    const cue = verdict?.rule?.sound
    if (cue) {
      sound.play(cue)
    } else {
      const me = g.players[seatIdx]
      const delta = me ? roundChips((g.result.payouts[seatIdx] || 0) - me.paid) : 0
      if (toCents(delta) > 0) sound.play('win')
      else if (toCents(delta) < 0) sound.play('lose')
      else sound.play('chip')
    }
  } else if (isMyTurn && !lastSound.wasMyTurn) {
    setTimeout(() => sound.play('turn'), 130)
  }

  lastSound.historyLen = g.history.length
  lastSound.boardLen = g.board.length
  lastSound.hadResult = !!g.result
  lastSound.wasMyTurn = isMyTurn
}

function refresh() {
  applyPrefs()
  if (currentDeal) {
    if (!profile.anim) skipDeal()
    return
  }
  paint(game, seat, room?.game ? room : null, profile.tips, tab, matchHistory, profile.anim !== false)
  $('actions').inert = pending
  $('aiButton').classList.toggle('linked', !!config)
}
function bot(avatar, remote = false, style = '多种风格', botName = '') {
  return {
    id: 'bot-' + avatar,
    name: botName || pickRandomName(profile.nameTemplate),
    kind: remote ? 'remote' : 'local',
    avatar,
    avatarKey: '',
    style: style === '多种风格' ? styles[(avatar - 1) % styles.length] : style,
  }
}
function stopAI() {
  clearTimeout(aiTimer)
  aiRequest?.abort()
}
function begin(lesson = false) {
  if (room) throw Error('请先离开好友房间')
  if (!config) options.mode = 'local'
  stopAI()
  hide()
  closeSettleOverlay()
  sessionId++
  recordedKey = ''
  overlayKey = ''
  const { size, style, mode, teams, bb, buyIn, buyInMode, nameTemplate, breaker } = lesson
    ? {
        size: 5,
        mode: 'local',
        teams: false,
        bb: 20,
        buyIn: 2000,
        nameTemplate: profile.nameTemplate,
        breaker: { mode: 'zero', maxLoss: 0, maxWin: 0 },
      }
    : options
  const botNames = pickUniqueNames(nameTemplate, size - 1, [profile.name])
  const roster = [{ id: 'me', kind: 'human', name: profile.name, avatar: 0, avatarKey: profile.avatarKey }]
  for (let i = 1; i < size; i++)
    roster.push(bot(i, mode === 'remote' || (mode === 'mixed' && i === 1), style, botNames[i - 1]))
  seat = tab = 0
  game = deal(
    roster.map((p, i) => ({ ...p, team: i % 2 })),
    {
      lesson, teams, bb, buyIn, buyInMode, breaker, dealer: Math.max(0, size - 3),
      tracker: options.tracker, burn: options.burn, continuous: !lesson && options.continuous,
    }
  )
  updated()
}
function updated() {
  stopAI()
  if (room?.host && room.game) {
    room.game = game
    room.sync()
  }
  presentGame()
}

function cancelDeal() {
  currentDeal?.controller.abort()
  currentDeal = null
}

function skipDeal() {
  if (!currentDeal) return
  cancelDeal()
  presentGame(true)
}

function presentGame(skip = false) {
  const tableId = room?.code || 'solo-' + sessionId
  const key = `${tableId}-${game.number}`
  // Network updates can arrive mid-flight. Drain the latest state after this sequence.
  if (currentDeal && lastFrame.key === key) return
  cancelDeal()
  const before = lastFrame
  lastFrame = dealFrame(game, key)
  if (game.continuous && before?.key === `${tableId}-${game.number - 1}` && before.deckNumber < game.deckNumber) {
    toast(`余牌不足，已重新洗牌 · 第 ${game.deckNumber} 副${game.tracker ? ' · 记牌器已清空' : ''}`)
  }
  const canAnimate = !skip && profile.anim && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches
  const steps = canAnimate ? dealPlan(game, before, lastFrame) : []
  if (steps.length) {
    if (!overlayIsDemo) closeSettleOverlay()
    const controller = new AbortController()
    const preview = previewDeal(game, before, steps)
    currentDeal = { controller, preview }
    paint(preview, seat, room?.game ? room : null, profile.tips, tab, matchHistory, false)
    animateDeal(game, seat, steps, controller.signal, (step) => {
      if (step.type === 'board') preview.board.push(game.board[step.index])
      else preview.players[seat].hole.push(game.players[seat].hole[step.index])
      if (tab === 3) paintFeed(preview, seat, tab, matchHistory)
    })
      .catch((err) => {
        if (!controller.signal.aborted) console.warn('跳过发牌动画', err.name)
      })
      .finally(() => {
        if (controller.signal.aborted) return
        currentDeal = null
        presentGame()
      })
    return
  }
  const verdict = game.result ? evaluateTitle(game, seat) : null
  if (game.result) recordHand()
  playGameSounds(game, seat, verdict)
  refresh()
  if (game?.result) maybeShowSettlement(game, seat, verdict)
  else if (!overlayIsDemo) closeSettleOverlay()
  if (!game.result && (!room || (room.host && room.game)) && game.players[game.actor].kind !== 'human') {
    aiTimer = setTimeout(runAI, profile.pace)
  }
}
async function runAI() {
  const p = game.players[game.actor]
  const request = (aiRequest = new AbortController())
  let move
  if (p.kind === 'remote' && config) {
    try {
      move = await remoteMove(game, config, { signal: request.signal })
    } catch (e) {
      if (request.signal.aborted) return
      p.kind = 'local'
      toast(e.message + '，' + p.name + ' 已由内置 AI 接管')
    }
  }
  if (request.signal.aborted) return
  act(game, game.actor, move || localMove(game))
  updated()
}

function play(type) {
  if (currentDeal || seat !== game.actor || pending) return
  const input = $('raiseTotal')
  const move = type === 'raise' ? { type, to: input ? input.valueAsNumber : legal(game).max } : { type }
  if (!room || room.host) {
    act(game, seat, move)
    updated()
    return
  }
  if (!room.submit(move)) {
    room.retryNow?.()
    return toast('连接中断，正在自动重连…')
  }
  clearPendingTimers()
  pending = true
  $('actions').inert = true
  const sent = turn(game)
  pendingTimers.push(
    setTimeout(() => {
      if (pending && turn(game) === sent) room?.submit(move)
    }, 1500),
    setTimeout(() => {
      if (pending && turn(game) === sent) room?.requestSync()
    }, 3500),
    setTimeout(() => {
      if (pending && turn(game) === sent) {
        pending = false
        clearPendingTimers()
        refresh()
        toast('网络较慢，已请求同步，请稍后重试')
      }
    }, 5500)
  )
}

function setupPage() {
  show('setup', '新建练习桌', setup(options))
  sourceNote()
  breakerNote()
}
function parsePct(raw) {
  if (raw === '' || raw === undefined || raw === null) return null
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? n : null
}
function chipDraft() {
  const size = room ? room.roster.length : Number($('size').value)
  const buyInMode = dialog.querySelector('[data-do="buyInMode"][aria-pressed="true"]').dataset.mode
  const buyIn = roundChips($('buyIn').valueAsNumber)
  return {
    size,
    buyInMode,
    buyIn,
    autoBlind: $('autoBlind').checked,
    preset: $('breakerPresets').dataset.selected,
    maxLossPct: parsePct($('maxLoss')?.dataset.pct),
    maxWinPct: parsePct($('maxWin')?.dataset.pct),
  }
}
function draftSettings(draft = chipDraft()) {
  const breaker = normalizeBreaker({
    mode: $('breakerMode')?.value || 'zero',
    maxLoss: $('maxLoss')?.valueAsNumber,
    maxWin: $('maxWin')?.valueAsNumber,
  })
  return chipSettings(draft.size, { ...draft, bb: roundChips($('blind').valueAsNumber), breaker })
}
function ratioNote(editing = '') {
  const draft = chipDraft()
  const { size, buyInMode, buyIn, autoBlind, preset } = draft
  const { bb, base, breaker, maxLossPct, maxWinPct } = draftSettings(draft)
  if (autoBlind && Number.isFinite(bb)) $('blind').value = bb
  if (editing !== 'smallBlind') $('smallBlind').value = bb >= 0.02 ? roundChips(bb / 2) : ''
  if (Number.isFinite(base)) {
    if (preset || maxLossPct !== null) {
      $('maxLoss').value = breaker.maxLoss || ''
      $('maxLoss').dataset.pct = maxLossPct !== null ? String(maxLossPct) : ''
    }
    if (preset || maxWinPct !== null) {
      $('maxWin').value = breaker.maxWin || ''
      $('maxWin').dataset.pct = maxWinPct !== null ? String(maxWinPct) : ''
    }
  }
  const selected = preset || $('breakerMode').value
  for (const el of $('breakerPresets').children)
    el.setAttribute('aria-pressed', String(el.dataset.preset === selected))
  for (const el of dialog.querySelectorAll('[data-do="fillPct"]')) {
    const activePct = el.dataset.target === 'maxLoss' ? maxLossPct : maxWinPct
    el.setAttribute('aria-pressed', String(activePct !== null && Number(el.dataset.pct) === activePct))
  }
  $('buyInPreview').textContent = Number.isFinite(buyIn)
    ? buyInSummary(size, { buyIn, buyInMode })
    : '请填写初始筹码'
  const baseLabel = buyIn ? `人均 ${num(base)}` : `100 倍大盲(${num(base)})`
  const followNote = buyInMode === 'total' && room && size < 2 ? '（随入座人数自动重算）' : ''
  for (const [inputId, hintId, boundPct] of [
    ['maxLoss', 'maxLossRatio', maxLossPct],
    ['maxWin', 'maxWinRatio', maxWinPct],
  ]) {
    const hint = $(hintId)
    const input = $(inputId)
    if (!hint || !input) continue
    const val = Number(input.value)
    if (!Number.isFinite(base) || base <= 0) hint.textContent = ''
    else if (!input.value || !Number.isFinite(val) || val <= 0) {
      hint.textContent = '不限'
    } else {
      const pct = Math.round((val / base) * 1000) / 10
      hint.textContent = `= ${baseLabel} 的 ${pct}%${boundPct !== null ? followNote : ''}`
    }
  }
}
function breakerNote() {
  const modeEl = $('breakerMode')
  const customEl = $('breakerCustom')
  const hintEl = $('breakerHint')
  if (!modeEl || !hintEl) return
  const mode = modeEl.value
  if (customEl) customEl.hidden = mode !== 'custom'
  if (mode === 'zero') {
    hintEl.textContent = '常规模式：筹码最低到 0，归零后下一手自动补齐初始筹码。初始筹码需大于 0。'
  } else if (mode === 'unlimited') {
    hintEl.textContent = '无限制模式：允许初始筹码为 0 或负数，筹码可一直扣成负数，适合记账式对战。'
  } else {
    hintEl.textContent = '保护熔断：单人累计净输达止损线将自动限额全下；净赢达止盈线时超额部分退还输家，触线后提示熔断。'
  }
  ratioNote()
}
function sourceNote() {
  const el = $('sourceNote')
  if (!el) return
  el.textContent =
    $('source').value === 'local'
      ? '内置 AI 独立判断手牌，无需网络。'
      : ($('source').value === 'mixed'
          ? '第一个对手由 DeepSeek 决策，其余使用内置 AI。'
          : '每个 AI 对手都会调用接口。') +
        (config ? '已配置接口，每次行动可能产生费用。' : '请先在 AI 设置中配置接口。')
}
function readRules() {
  const { size, buyIn, buyInMode, autoBlind, preset, maxLossPct, maxWinPct } = chipDraft()
  const rawBb = Number($('blind')?.value)
  if (!Number.isFinite(buyIn)) throw Error('请填写有效的初始筹码')
  if (!Number.isFinite(rawBb) || toCents(rawBb) < 2) throw Error('大盲注至少为 0.02')
  const mode = $('breakerMode')?.value || 'zero'
  const rawLoss = Number($('maxLoss')?.value || 0)
  const rawWin = Number($('maxWin')?.value || 0)
  if (mode === 'custom' && (!Number.isFinite(rawLoss) || rawLoss < 0 || !Number.isFinite(rawWin) || rawWin < 0))
    throw Error('止损 / 止盈金额不能为负数')
  if (mode === 'custom' && toCents(rawLoss) <= 0 && toCents(rawWin) <= 0)
    throw Error('保护熔断模式下请至少设置一项止损或止盈上限')
  const breaker = normalizeBreaker({ mode, maxLoss: rawLoss, maxWin: rawWin })
  const bb = roundChips(rawBb)
  if (breaker.mode === 'zero' && startingStacks(size, buyIn, buyInMode).some((n) => n <= 0))
    throw Error('常规模式下每人至少需要 0.01 筹码，使用 0 或负数请切换为无限制或保护熔断')
  return { buyIn, buyInMode, bb, breaker, autoBlind, preset, maxLossPct, maxWinPct }
}
function readSetup() {
  const rules = readRules()
  return {
    size: Number($('size').value),
    style: $('style').value,
    mode: $('source').value,
    teams: $('teams').checked,
    continuous: $('continuous').checked,
    tracker: $('tracker').checked,
    burn: $('burn').checked,
    nameTemplate: validTemplate($('nameTemplate')?.value),
    ...rules,
  }
}
function openAI() {
  if (room?.game) return toast('联机中由房主在开局前配置 AI')
  previous = panel
  if (panel === 'setup') options = readSetup()
  show('ai', 'AI 设置', aiForm(config))
}
function readConfig() {
  return settings({ url: $('url').value, key: $('key').value, model: $('model').value })
}
async function testAI(button) {
  const cfg = readConfig()
  const status = $('testStatus')
  const request = (testRequest = new AbortController())
  button.disabled = true
  status.textContent = '正在用模拟牌局测试…'
  try {
    await remoteMove(deal([bot(1), bot(2)]), cfg, { signal: request.signal })
    status.textContent = '连接成功，模型返回了合法行动'
  } catch (e) {
    status.textContent = e.message
  } finally {
    button.disabled = false
  }
}
function applyAI(clear = false) {
  config = clear ? null : readConfig()
  if (clear) {
    options.mode = 'local'
    for (const p of room?.roster || game.players) if (p.kind === 'remote') p.kind = 'local'
    if (!room) updated()
  } else if (previous !== 'lobby' && options.mode === 'local') options.mode = 'mixed'
  $('aiButton').classList.toggle('linked', !!config)
  hide()
  if (previous === 'lobby') room.sync()
  else setupPage()
  toast(clear ? '接口配置已清除' : '配置仅当前页面有效')
}

function learn(index = course, answer = null) {
  course = index
  quizAnswer = answer
  if (answer === lessons[index].answer && !profile.progress.includes(index)) {
    profile.progress.push(index)
    save()
  }
  show('learn', '新手学堂', lessonPage(index, profile.progress, answer))
}
function guide(step = guideStep, choice = '') {
  guideStep = step
  guideChoice = choice
  show('guide', '新手学堂', guidePage(step, choice, !solo()))
  dialog.querySelector('h3').focus({ preventScroll: true })
}
function updateLobbyStatus() {
  const el = $('lobbyNetStatus')
  if (el && room) el.innerHTML = netStatusHtml(room)
}
function syncDraftLobbyRules(publish = false) {
  if (panel !== 'lobby' || !room?.host || !$('buyIn')) return
  const draft = chipDraft()
  const { buyIn, buyInMode, autoBlind, preset, maxLossPct, maxWinPct } = draft
  const resolved = draftSettings(draft)
  options.buyInMode = buyInMode
  options.autoBlind = autoBlind
  options.preset = preset
  options.maxLossPct = maxLossPct
  options.maxWinPct = maxWinPct
  if (Number.isFinite(buyIn)) options.buyIn = buyIn
  if (Number.isFinite(resolved.bb) && toCents(resolved.bb) >= 2) options.bb = resolved.bb
  options.breaker = resolved.breaker
  room.setChipRules(options)
  if (publish) room.sync({ refresh: false })
}
function displayLobby() {
  if (room && !room.game) {
    syncDraftLobbyRules()
    show('lobby', '好友房间', lobby(room, config, room.chipRules))
    breakerNote()
    updateLobbyStatus()
  }
}
function joinRoom(host) {
  $('toast').hidden = true
  const code = host ? '' : $('code').value.trim()
  if (!host && !/^\d{4}$/.test(code)) throw Error('请输入四位数字房间码')
  const name = nickname($('nickname').value) || '玩家'
  const tpl = validTemplate($('nameTemplate')?.value || profile.nameTemplate)
  const rawWss = ($('customWss')?.value || '').trim()
  const forceRelay = !!$('forceRelay')?.checked
  if (rawWss) normalizeBrokerUrl(rawWss)
  netConfig = { customWss: rawWss, forceRelay }
  saveNetConfig()
  profile.name = name
  profile.nameTemplate = tpl
  options.nameTemplate = tpl
  save()
  stopAI()
  cancelDeal()
  clearPendingTimers()
  practiceGame = game
  recordedKey = ''
  show('connecting', '好友组队', '<p>正在连接房间…</p>')
  const useLocal = localSignal && !netConfig.customWss && !netConfig.forceRelay ? localSignal : null
  room = new Room({
    repoId,
    localSignal: useLocal,
    brokerUrl: netConfig.customWss || undefined,
    forceRelay: netConfig.forceRelay,
    uid: profile.uid,
    name,
    avatarKey: profile.avatarKey,
    nameTemplate: profile.nameTemplate,
    autoName: profile.autoName || name === '玩家',
    code,
    notice: (message) => toast(message),
    status: () => {
      if (panel === 'lobby') updateLobbyStatus()
      else if (room?.game) refresh()
    },
    error: (message) => {
      leave()
      toast(message)
    },
    update: () => {
      if (room?.code && !room.host) {
        const u = new URL(location.href)
        if (u.searchParams.get('room') !== room.code) {
          u.searchParams.set('room', room.code)
          if (netConfig.customWss.trim()) u.searchParams.set('wss', netConfig.customWss.trim())
          if (netConfig.forceRelay) u.searchParams.set('relay', '1')
          history.replaceState(null, '', u.pathname + u.search)
          invite = room.code
        }
      }
      if (!room.game) {
        if (!room.host && room.name && room.name !== profile.name) {
          profile.name = room.name
          save()
        }
        if (panel !== 'ai') displayLobby()
        return
      }
      if (room.host) {
        game = room.game
        updated()
        return
      }
      const first = !game || game.players[seat]?.id !== room.id
      if (first) tab = 0
      game = room.game
      seat = game.players.findIndex((p) => p.id === room.id)
      pending = false
      clearPendingTimers()
      if (first || panel === 'result') hide()
      presentGame()
    },
    action: (move) => {
      act(game, game.actor, move)
      updated()
    },
    replace: (index) => {
      const p = game.players[index]
      p.kind = 'local'
      p.style = '均衡'
      p.autoPilot = true
      toast(p.name + ' 离线超时，暂由内置 AI 托管（重连可接回）')
      if (game.actor === index) updated()
      else {
        room.sync()
        refresh()
      }
    },
  })
  if (host) room.setChipRules(options)
  room.connect()
}
function leave() {
  room?.close(true)
  room = null
  pending = false
  clearPendingTimers()
  hide()
  if (invite || inviteWss || inviteRelay) {
    history.replaceState(null, '', location.pathname)
    invite = ''
  }
  game = practiceGame
  practiceGame = null
  seat = 0
  if (!config) for (const p of game.players) if (p.kind === 'remote') p.kind = 'local'
  updated()
}
function checkTeams(size, teams) {
  if (teams && ![4, 6].includes(size)) throw Error('组队请使用 4 人或 6 人桌')
  if (size < 2) throw Error('请邀请好友或添加 AI')
}
function startRoom() {
  if (!room?.host || room.game) return
  if (room.roster.length < 2) throw Error('请邀请好友或添加 AI')
  const rosterWithTeams = room.roster.map((p, i) => ({
    ...p,
    team: p.team === 0 || p.team === 1 ? p.team : i % 2,
  }))
  if (room.teams) {
    const red = rosterWithTeams.filter((p) => p.team === 0).length
    const blue = rosterWithTeams.filter((p) => p.team === 1).length
    if (!red || !blue) throw Error('分队模式下红队和蓝队都至少需要 1 名玩家')
  }
  const rules = readRules()
  options = { ...options, ...rules }
  seat = tab = 0
  recordedKey = ''
  game = room.game = deal(rosterWithTeams, {
    ...rules, teams: !!room.teams, tracker: room.tracker, burn: room.burn, continuous: room.continuous,
  })
  hide()
  updated()
}
async function share() {
  const url = new URL('./', location.href)
  const lanHost = document.querySelector('meta[name="lan-host"]')?.content
  if (lanHost && !netConfig.customWss && !netConfig.forceRelay && ['localhost', '127.0.0.1'].includes(url.hostname))
    url.hostname = lanHost
  url.searchParams.set('room', room.code)
  if (netConfig.customWss.trim()) url.searchParams.set('wss', netConfig.customWss.trim())
  if (netConfig.forceRelay) url.searchParams.set('relay', '1')
  try {
    await navigator.clipboard.writeText(url.href)
    toast('邀请链接已复制（含跨网配置）')
  } catch {
    const box = $('inviteUrl') || document.createElement('input')
    box.id = 'inviteUrl'
    box.readOnly = true
    box.value = url.href
    dialog.querySelector('.room-code').after(box)
    box.select()
    toast('请复制已选中的链接')
  }
}
function backup() {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([store.exportJSON(profile)], { type: 'application/json' }))
  link.download = 'river-club.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

const commands = {
  skipDeal,
  buyInMode: (_, button) => {
    for (const el of dialog.querySelectorAll('[data-do="buyInMode"]'))
      el.setAttribute('aria-pressed', String(el === button))
    $('buyInLabel').textContent = button.dataset.mode === 'total' ? '筹码总额' : '每人筹码'
    ratioNote()
    syncDraftLobbyRules(true)
  },
  table: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
  close: closePanel,
  setup: setupPage,
  start: () => {
    const next = readSetup()
    checkTeams(next.size, next.teams)
    if (next.mode !== 'local' && !config) return openAI()
    options = next
    profile.nameTemplate = next.nameTemplate
    profile.visited = true
    save()
    begin()
  },
  practice: () => {
    if (!solo()) throw Error('请先离开好友房间再开始练习')
    profile.tips = true
    save()
    begin(true)
  },
  result: () => show('result', '本手结算', summary(game, game.players[seat], room)),
  historyDetail: (i) => {
    const rec = matchHistory[i]
    if (rec) show('historyDetail', '历史对局详情', historyDetail(rec))
  },
  clearHistory: () => {
    if (!matchHistory.length) return
    show(
      'clearHistory',
      '清空历史对局',
      `<p>确定清空本机保存的 ${matchHistory.length} 手历史对局记录吗？此操作无法撤销。</p>
      <div class="dialog-actions">
        <button class="secondary" data-do="close">取消</button>
        <button class="primary" data-do="confirmClearHistory">确认清空</button>
      </div>`
    )
  },
  confirmClearHistory: () => {
    matchHistory = []
    saveHistory()
    hide()
    refresh()
    toast('历史对局记录已清空')
  },
  randomName: () => {
    const input = $('nickname')
    if (!input) return
    const tpl = validTemplate($('nameTemplate')?.value || profile.nameTemplate)
    input.value = pickRandomName(tpl, [input.value.trim()])
    profile.autoName = true
    input.focus()
  },
  toggleSound: () => {
    profile.sound = !(profile.sound !== false)
    save()
    applyPrefs()
    if (profile.sound) sound.play('deal')
    toast(profile.sound ? '声音反馈已开启' : '声音反馈已静音')
  },
  testSound: () => {
    sound.setEnabled(true)
    sound.unlock()
    sound.play('deal')
    setTimeout(() => sound.play('chip'), 260)
    setTimeout(() => sound.play('fanfare_legend'), 520)
    toast('正在试听发牌、筹码与结算音效…')
  },
  titles: () => {
    closeSettleOverlay()
    show('titles', '称号图鉴与动画预览', titleGalleryPage())
  },
  previewTitle: (_, button) => {
    const id = button.dataset.id || 'god'
    const scene = buildDemoScene(id, profile.name, profile.avatarKey)
    hide()
    sound.play(scene.verdict.rule.sound || 'fanfare_legend')
    openSettleOverlay(scene.game, 0, null, scene.verdict, { demo: true })
  },
  replayDemoTitle: (_, button) => {
    const id = button.dataset.id || 'god'
    const scene = buildDemoScene(id, profile.name, profile.avatarKey)
    sound.play(scene.verdict.rule.sound || 'fanfare_legend')
    openSettleOverlay(scene.game, 0, null, scene.verdict, { demo: true })
  },
  skipSettleAnim: () => skipSettleOverlayAnim(),
  closeSettle: () => closeSettleOverlay(),
  openResultFromOverlay: () => {
    closeSettleOverlay()
    if (game?.result) commands.result()
  },
  nextFromOverlay: () => {
    closeSettleOverlay()
    commands.next()
  },
  nextContinueFromOverlay: () => {
    closeSettleOverlay()
    commands.nextContinue()
  },
  copyBill: async (_, button) => {
    if (!game?.result) return
    const text = formatBreakerBill(game, room?.game ? room : null, seat)
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      toast('全员筹码账单已复制')
    } catch {
      const container = button?.closest('.breaker-ledger') || dialog
      let box = container.querySelector('.bill-copy-box')
      if (!box) {
        box = document.createElement('textarea')
        box.className = 'bill-copy-box'
        box.readOnly = true
        box.rows = Math.min(10, text.split('\n').length)
        container.append(box)
      }
      box.value = text
      box.select()
      toast('请复制已选中的全员账单')
    }
  },
  playerInfo: (i) => {
    const p = game?.players?.[i]
    if (!p) return
    const stats = playerLocalStats({ name: p.name, isMe: i === seat }, matchHistory)
    show('playerInfo', '玩家档案', playerInfoPage(p, stats, i === seat, !!game.teams))
  },
  pickSettingsAvatar: (_, button) => {
    const key = button.dataset.key || ''
    const input = $('avatarKey')
    if (input) input.value = key
    const name = nickname($('nickname')?.value) || profile.name
    const preview = $('settingsAvatarPreview')
    if (preview) preview.innerHTML = pixelAvatar(name, 'md', key)
    const label = $('settingsAvatarLabel')
    if (label) label.textContent = key ? '自定义 · ' + key : '跟随昵称自动匹配'
    dialog.querySelectorAll('.avatar-opt').forEach((el) => el.classList.toggle('chosen', el.dataset.key === key))
  },
  randomAvatar: () => {
    const cur = $('avatarKey')?.value || ''
    const pool = FEATURED_AVATARS.filter((k) => k !== cur)
    const next = pool[Math.floor(Math.random() * pool.length)] || FEATURED_AVATARS[0]
    commands.pickSettingsAvatar(0, { dataset: { key: next } })
  },
  applyLobbyName: () => {
    if (!room || room.game) return
    const clean = nickname($('lobbyName')?.value)
    if (!clean) throw Error('昵称不能为空')
    profile.name = clean
    profile.autoName = false
    save()
    room.updateProfile({ name: clean })
    toast('昵称已更新')
  },
  lobbyRandomName: () => {
    if (!room || room.game) return
    const taken = room.roster.map((p) => p.name)
    const next = pickRandomName(profile.nameTemplate, taken)
    if ($('lobbyName')) $('lobbyName').value = next
    profile.name = next
    profile.autoName = true
    save()
    room.updateProfile({ name: next })
  },
  pickLobbyAvatar: (_, button) => {
    if (!room || room.game) return
    const key = button.dataset.key || ''
    profile.avatarKey = key
    save()
    room.updateProfile({ avatarKey: key })
  },
  cycleLobbyAvatar: () => {
    if (!room || room.game) return
    const cur = room.avatarKey || profile.avatarKey || ''
    const pool = FEATURED_AVATARS.filter((k) => k !== cur)
    const next = pool[Math.floor(Math.random() * pool.length)] || FEATURED_AVATARS[0]
    profile.avatarKey = next
    save()
    room.updateProfile({ avatarKey: next })
  },
  toggleMemberTeam: (i) => {
    if (!room || room.game) return
    const member = room.roster[i]
    if (!member) return
    if (!room.host && member.id !== room.id) return
    const curTeam = member.team === 0 || member.team === 1 ? member.team : i % 2
    const nextTeam = curTeam ? 0 : 1
    room.updateProfile({ team: nextTeam, targetIndex: i })
  },
  next: () => {
    if (!game.result || (room && !room.host)) return
    profile.visited = true
    save()
    game = nextHand(game)
    updated()
  },
  nextContinue: () => {
    if (!game.result || (room && !room.host)) return
    profile.visited = true
    save()
    game = nextHand(game, { continueUnlimited: true })
    updated()
    toast('已自动切换为无限制模式，保留全员筹码继续下一手')
  },
  fillPct: (_, button) => {
    const target = button.dataset.target
    const input = $(target)
    if (!input) return
    const pct = Number(button.dataset.pct)
    $('breakerPresets').dataset.selected = ''
    input.dataset.pct = String(pct)
    ratioNote()
    syncDraftLobbyRules(true)
  },
  breakerPreset: (_, button) => {
    const modeEl = $('breakerMode')
    if (!modeEl) return
    const key = button.dataset.preset
    const custom = !['zero', 'unlimited'].includes(key)
    modeEl.value = custom ? 'custom' : key
    $('breakerPresets').dataset.selected = custom ? key : ''
    if (!custom) {
      $('maxLoss').value = $('maxWin').value = ''
      $('maxLoss').dataset.pct = $('maxWin').dataset.pct = ''
    }
    breakerNote()
    syncDraftLobbyRules(true)
  },
  tips: () => {
    profile.tips = !profile.tips
    save()
    refresh()
    if (!profile.tips) toast('新手提示已关闭，可在右上角设置中重新开启')
  },
  tab: (i) => {
    tab = i
    $('feedBody').scrollTop = 0
    paintFeed(currentDeal?.preview || game, seat, tab, matchHistory)
  },
  ai: openAI,
  test: (_, b) => testAI(b),
  saveAI: () => applyAI(),
  forget: () => applyAI(true),
  settings: () => show('settings', '偏好设置', settingsPage(profile)),
  savePrefs: () => {
    const newName = nickname($('nickname').value) || '玩家'
    if (newName !== profile.name) profile.autoName = false
    profile.name = newName
    profile.avatarKey = ($('avatarKey')?.value || '').trim().slice(0, 16)
    profile.nameTemplate = validTemplate($('nameTemplate')?.value || profile.nameTemplate)
    options.nameTemplate = profile.nameTemplate
    profile.pace = Number($('pace').value)
    if ($('prefTips')) profile.tips = $('prefTips').checked
    if ($('prefSound')) profile.sound = $('prefSound').checked
    if ($('prefAnim')) profile.anim = $('prefAnim').checked
    save()
    if (solo() && game?.players?.[0]) {
      game.players[0].name = profile.name
      game.players[0].avatarKey = profile.avatarKey
    }
    hide()
    refresh()
    toast('设置已保存')
  },
  export: backup,
  import: () => $('backup').click(),
  learn: () => guide(guideStep, guideChoice),
  guide: (i) => guide(i),
  pick: (i) => guide(2, pickCard(i)),
  tryMove: (i) => (i === 1 ? guide(4) : guide(3, i === 0 ? 'fold' : 'raise')),
  quiz: () => learn(course, quizAnswer),
  lesson: (i) => learn(i),
  answer: (i) => learn(course, i),
  ranking: () => {
    rankOrigin = panel
    show('ranking', '牌型速查', rankPage())
  },
  backToCourse: () => (rankOrigin === 'guide' ? commands.learn() : commands.quiz()),
  friends: () =>
    room
      ? commands.roomInfo()
      : show(
          'friends',
          '好友组队',
          friendsPage(profile.name, invite, localSignal, profile.nameTemplate, netConfig)
        ),
  retryRoom: () => {
    room?.retryNow()
    toast('正在尝试重新连接房主…')
  },
  host: () => joinRoom(true),
  join: () => joinRoom(false),
  deal: startRoom,
  copy: share,
  leave: () => {
    if (!room?.game) return leave()
    show(
      'leave',
      '离开房间',
      `<p>${
        room.host ? '房主离开会结束所有人的牌局。' : '离开后本局将由内置 AI 接替你。'
      }</p><div class="dialog-actions"><button class="secondary" data-do="close">取消</button><button class="primary" data-do="confirmLeave">离开房间</button></div>`
    )
  },
  confirmLeave: leave,
  roomInfo: () =>
    show(
      'roomInfo',
      '房间 ' + room.code,
      `
    <div class="net-status-bar">${netStatusHtml(room)}</div>
    <p>${room.host ? '你是房主' : '好友对局'}${
        netConfig.customWss ? ' · 自建 WSS：' + escape(netConfig.customWss) : ''
      }</p>
    <p class="note">${cardRules(game)}<br>${buyInSummary(game.players.length, game)}</p>
    ${game.teams ? '<div class="scores">' + scores(game) + '</div>' : ''}
    ${game.players
      .map(
        (p, i) =>
          `<div class="member">${pixelAvatar(p.name, '', p.avatarKey)}<span class="member-name">${escape(p.name)}${meTag(
            i === seat
          )}</span>${game.teams ? team(p) : ''}<small>${
            p.autoPilot
              ? 'AI 托管'
              : p.kind === 'human'
              ? p.online === false
                ? '重连中'
                : '真人'
              : p.kind === 'remote'
              ? 'DeepSeek'
              : '内置 AI'
          }</small> 净胜 ${p.net}</div>`
      )
      .join('')}
    <button class="secondary full" data-do="leave">离开房间</button>`
    ),
  bot: () => addBot(false),
  deepBot: () => (config ? addBot(true) : openAI()),
  remove: (i) => {
    room.roster.splice(i, 1)
    room.sync()
  },
  swap: (i) => {
    const a = room.roster
    ;[a[i - 1], a[i]] = [a[i], a[i - 1]]
    room.sync()
  },
}
function addBot(remote) {
  if (!room.host || room.roster.length >= 6) return
  const taken = room.roster.map((p) => p.name)
  const name = pickRandomName(profile.nameTemplate, taken)
  const redCount = room.roster.filter((p, i) => (p.team ?? (i % 2)) === 0).length
  const blueCount = room.roster.length - redCount
  room.roster.push({
    ...bot(room.freeAvatar(), remote, '多种风格', name),
    team: redCount <= blueCount ? 0 : 1,
  })
  room.sync()
}

// Synchronously unlock Web Audio on the very first user gesture (required by Chrome/Safari/iOS).
for (const evt of ['pointerdown', 'touchstart', 'click', 'keydown']) {
  document.addEventListener(
    evt,
    () => {
      if (profile.sound !== false) sound.unlock()
    },
    { capture: true, passive: true }
  )
}

document.addEventListener('click', async (e) => {
  if (e.target.id === 'settlementOverlay') {
    closeSettleOverlay()
    return
  }
  const target = e.target.closest('[data-do]')
  if (!target || target.disabled) return
  const action = target.dataset.do
  if (!action) return
  try {
    if (['fold', 'call', 'check', 'raise'].includes(action)) return play(action)
    if (commands[action]) await commands[action](Number(target.dataset.index), target)
  } catch (error) {
    toast(error.message)
  }
})
document.addEventListener('keydown', (e) => {
  const overlay = $('settlementOverlay')
  if (overlay && !overlay.hidden) {
    if (e.key === 'Escape') {
      e.preventDefault()
      closeSettleOverlay()
      return
    }
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      skipSettleOverlayAnim()
      return
    }
  }
  if (e.key !== 'Enter' && e.key !== ' ') return
  const target = e.target.closest('[role="button"][data-do]')
  if (!target) return
  e.preventDefault()
  target.click()
})
document.addEventListener('input', (e) => {
  // A key entered for one provider must not follow an edit to a different origin.
  if (e.target.id === 'url' && config) {
    try {
      if (new URL(e.target.value).origin !== new URL(config.url).origin) $('key').value = ''
    } catch {
      $('key').value = ''
    }
  }
  if (e.target.id === 'nickname') {
    profile.autoName = false
    if (panel === 'settings' && !($('avatarKey')?.value || '')) {
      const preview = $('settingsAvatarPreview')
      if (preview) preview.innerHTML = pixelAvatar(nickname(e.target.value) || '玩家', 'md', '')
    }
  }
  if (e.target.id === 'range' || e.target.id === 'raiseTotal') setAmount(game, e.target)
  const id = e.target.id
  if (['buyIn', 'maxLoss', 'maxWin', 'blind', 'smallBlind'].includes(id)) {
    if (id === 'blind' || id === 'smallBlind') $('autoBlind').checked = false
    if (id === 'smallBlind') {
      const sb = roundChips(e.target.valueAsNumber)
      $('blind').value = Number.isFinite(sb) ? roundChips(sb * 2) : ''
    }
    if (id === 'maxLoss' || id === 'maxWin') {
      $('breakerPresets').dataset.selected = ''
      e.target.dataset.pct = ''
    }
    ratioNote(id)
    syncDraftLobbyRules()
  }
})
document.addEventListener('change', async (e) => {
  if (e.target.id === 'source') sourceNote()
  if (['size', 'autoBlind', 'smallBlind', 'blind'].includes(e.target.id)) ratioNote()
  if (e.target.id === 'breakerMode') {
    $('breakerPresets').dataset.selected = ''
    if (e.target.value !== 'custom') {
      $('maxLoss').dataset.pct = $('maxWin').dataset.pct = ''
    }
    breakerNote()
  }
  if (['buyIn', 'maxLoss', 'maxWin', 'blind', 'smallBlind', 'autoBlind', 'breakerMode'].includes(e.target.id)) syncDraftLobbyRules(true)
  if (room?.host && !room.game && ['group', 'continuous', 'tracker', 'burn'].includes(e.target.id)) {
    room[e.target.id === 'group' ? 'teams' : e.target.id] = e.target.checked
    room.sync()
  }
  if (e.target.id === 'backup' && e.target.files.length) {
    try {
      const file = e.target.files[0]
      if (file.size > 65536) throw Error()
      profile = restore(store.parseImportJSON(await file.text()))
      options.nameTemplate = profile.nameTemplate
      save()
      hide()
      refresh()
      toast('学习进度已恢复')
    } catch {
      toast('无法导入，请检查备份文件和游戏名称')
    }
  }
})
dialog.addEventListener('cancel', (e) => {
  e.preventDefault()
  closePanel()
})
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) closePanel()
})
window.addEventListener('online', () => {
  if (!room) return
  if (room.reconnecting) room.retryNow()
  else if (!room.host && room.game) room.requestSync()
  else room.peer?.pingNow?.()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) skipDeal()
  if (document.visibilityState !== 'visible' || !room) return
  if (room.reconnecting) room.retryNow()
  else if (!room.host && room.game) room.requestSync()
  else room.peer?.pingNow?.()
})
window.addEventListener('pagehide', () => {
  cancelDeal()
  room?.close(false)
  stopAI()
})
window.addEventListener('pageshow', (e) => {
  if (!e.persisted) return
  if (room) leave()
  else updated()
})
document
  .querySelectorAll('[data-icon]')
  .forEach((el) => (el.outerHTML = icon(el.dataset.icon, el.dataset.icon === 'settings' ? 21 : 18)))
applyPrefs()
begin(!profile.visited)
if (/^\d{4}$/.test(invite)) commands.friends()
