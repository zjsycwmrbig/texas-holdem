import { icon, card } from './art.js'
import { pixelAvatar, FEATURED_AVATARS } from './pixel.js'
import { escape, signed, team, scores, num, who, meTag, deltaTone, stackTone, deltaScale, breakerSummary, bestCardsHtml, settlementNotice } from './table.js'
import { teamTotals } from './room.js'
import { official, defaultModel, styles } from './ai.js'
import { bestFive, handName, pot, roundChips, toCents, startingStacks } from './poker.js'
import { TEMPLATE_OPTIONS } from './names.js'
import { evaluateTitle } from './titles.js'
import { TITLE_RULES, TITLE_TIERS } from './titles.config.js'

export const head = (title, content) =>
  `<div class="dialog-head"><h2 id="title">${title}</h2><button data-do="close" class="icon-btn" aria-label="关闭">${icon(
    'close',
    21
  )}</button></div><div class="dialog-body">${content}</div>`
const options = (entries, value) =>
  entries
    .map(([v, label]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${label}</option>`)
    .join('')

export const inputName = (name, template = 'normal') =>
  `<label>你的昵称
    <div class="name-row">
      <input id="nickname" value="${escape(name)}" maxlength="10" placeholder="输入昵称">
      <button type="button" class="secondary random-btn" data-do="randomName">${icon(
        'dice',
        16
      )}随机</button>
    </div>
  </label>
  <label>随机名字模板<select id="nameTemplate">${options(TEMPLATE_OPTIONS, template)}</select></label>`

function quickPct(targetId, entries) {
  return entries
    .map(
      ([pct, label]) =>
        `<button type="button" class="chip-pick" data-do="fillPct" data-target="${targetId}" data-pct="${pct}">${label}</button>`
    )
    .join('')
}

function breakerFields(
  breaker = { mode: 'zero', maxLoss: 0, maxWin: 0 },
  preset = '',
  { maxLossPct = null, maxWinPct = null } = {}
) {
  const mode = breaker.mode || 'zero'
  const presets = [
    ['zero', '常规到 0'],
    ['unlimited', '无限制'],
    ['lose100', '输光即停'],
    ['soft', '温和局'],
    ['guard', '保护局'],
    ['aa', '德州 AA 制'],
  ]
  const pctList = [
    [25, '25%'],
    [50, '50%'],
    [100, '100%'],
    [200, '200%'],
    [0, '不限'],
  ]
  const lossAttr = typeof maxLossPct === 'number' && Number.isFinite(maxLossPct) ? String(maxLossPct) : ''
  const winAttr = typeof maxWinPct === 'number' && Number.isFinite(maxWinPct) ? String(maxWinPct) : ''
  return `<div class="breaker-box">
    <div class="preset-row" id="breakerPresets" data-selected="${escape(preset)}">${presets
      .map(
        ([key, label]) =>
          `<button type="button" class="chip-pick preset-chip" data-do="breakerPreset" data-preset="${key}">${label}</button>`
      )
      .join('')}</div>
    <label>熔断模式<select id="breakerMode">${options(
      [
        ['zero', '常规模式（归零自动补齐）'],
        ['unlimited', '无限制（筹码可为负数）'],
        ['custom', '保护熔断（限损 / 限赢）'],
      ],
      mode
    )}</select></label>
    <div id="breakerCustom" class="fields" ${mode === 'custom' ? '' : 'hidden'}>
      <label>单人最多输（按人均%）
        <input id="maxLoss" type="number" step="any" min="0" data-pct="${lossAttr}" value="${
          breaker.maxLoss > 0 ? breaker.maxLoss : ''
        }" placeholder="留空或 0 不限">
        <div class="quick-picks">${quickPct('maxLoss', pctList)}</div>
        <small class="ratio-hint" id="maxLossRatio"></small>
      </label>
      <label>单人最多赢（按人均%）
        <input id="maxWin" type="number" step="any" min="0" data-pct="${winAttr}" value="${
          breaker.maxWin > 0 ? breaker.maxWin : ''
        }" placeholder="留空或 0 不限">
        <div class="quick-picks">${quickPct('maxWin', pctList)}</div>
        <small class="ratio-hint" id="maxWinRatio"></small>
      </label>
    </div>
    <p class="breaker-hint" id="breakerHint"></p>
  </div>`
}

const cardOptions = ({ continuous, burn = true, tracker }) =>
  `<label class="toggle"><input id="continuous" type="checkbox" ${continuous ? 'checked' : ''}>连续牌堆</label>
   <p class="note">默认标准模式，每手洗牌。开启后沿用余牌，余牌不够发完下一手才重洗。记牌器开启时会保留本副牌的已见记录。</p>
   <label class="toggle"><input id="burn" type="checkbox" ${burn ? 'checked' : ''}>烧牌（翻牌、转牌、河牌前各盖掉一张）</label>
   <label class="toggle"><input id="tracker" type="checkbox" ${tracker ? 'checked' : ''}>记牌器（每人只标记自己看过的牌）</label>`

export const cardRules = ({ continuous, burn, tracker }) =>
  `${continuous ? '连续牌堆' : '标准模式'} · 烧牌已${burn ? '开启' : '关闭'} · 记牌器已${tracker ? '开启' : '关闭'}`

export function buyInSummary(size, { buyIn, buyInMode }) {
  const stacks = startingStacks(size, buyIn, buyInMode)
  const total = buyInMode === 'total' ? buyIn : roundChips(buyIn) * size
  const count = stacks.findIndex((value) => value !== stacks[0])
  const split = count > 0
    ? `${count === 1 ? '首位' : '前 ' + count + ' 人各'} ${num(stacks[0])}，其余每人 ${num(stacks[count])}`
    : `每人 ${num(stacks[0])}`
  return `${size} 人 · ${split} · 合计 ${num(total)}`
}

function chipFields(size, { buyIn, buyInMode, bb, autoBlind }) {
  const total = buyInMode === 'total'
  return `<div class="chip-heading">初始筹码
    <div class="buy-in-switch" role="group" aria-label="初始筹码分配方式">
      <button type="button" data-do="buyInMode" data-mode="each" aria-pressed="${!total}">每人</button>
      <button type="button" data-do="buyInMode" data-mode="total" aria-pressed="${total}">总额均分</button>
    </div>
  </div>
  <label><span id="buyInLabel">${total ? '筹码总额' : '每人筹码'}</span>
    <input id="buyIn" type="number" step="0.01" value="${buyIn}" aria-describedby="buyInPreview">
  </label>
  <output id="buyInPreview" for="buyIn size">${buyInSummary(size, { buyIn, buyInMode })}</output>
  <div class="chip-heading">盲注
    <label class="toggle"><input id="autoBlind" type="checkbox" ${autoBlind ? 'checked' : ''}>自动 · 人均的 1%</label>
  </div>
  <div class="fields chip-fields">
    <label>小盲注<input id="smallBlind" type="number" step="0.01" min="0.01" value="${roundChips(bb / 2)}"></label>
    <label>大盲注<input id="blind" type="number" step="0.01" min="0.02" value="${bb}"></label>
  </div>`
}

export function setup({
  size,
  style,
  bb,
  autoBlind,
  preset,
  maxLossPct = null,
  maxWinPct = null,
  buyIn = 2000,
  buyInMode = 'each',
  mode,
  teams,
  continuous,
  tracker,
  burn,
  nameTemplate = 'normal',
  breaker = { mode: 'zero', maxLoss: 0, maxWin: 0 },
}) {
  return `<p>自由配置筹码（支持小数与负数）、盲注、熔断规则和 AI 名字模板。开始新牌局会重置当前练习桌。</p>
  <div class="fields">
    <label>对手来源<select id="source">${options(
      [
        ['local', '内置 AI'],
        ['mixed', 'DeepSeek + 内置 AI'],
        ['remote', '全部 DeepSeek'],
      ],
      mode
    )}</select></label>
    <label>内置 AI 风格<select id="style">${options(
      ['多种风格', ...styles].map((s) => [s, s]),
      style
    )}</select></label>
    <label>牌桌人数<select id="size">${options(
      [2, 3, 4, 5, 6].map((n) => [n, n + ' 人（含你）']),
      size
    )}</select></label>
    <label>AI 名字模板<select id="nameTemplate">${options(TEMPLATE_OPTIONS, nameTemplate)}</select></label>
  </div>
  ${chipFields(size, { buyIn, buyInMode, bb, autoBlind })}
  ${breakerFields(breaker, preset, { maxLossPct, maxWinPct })}
  <label class="toggle"><input type="checkbox" id="teams" ${
    teams ? 'checked' : ''
  }>分队计分（4 人或 6 人）</label>
  ${cardOptions({ continuous, burn, tracker })}
  <p class="note" id="sourceNote"></p>
  <div class="dialog-actions"><button class="secondary" data-do="ai">${icon(
    'cpu',
    16
  )}AI 设置</button><button class="primary" data-do="start">开始新牌局</button></div>
  <button class="plain full" data-do="practice">重玩翻牌练习</button>`
}

export function aiForm(config) {
  return `<div class="status">${icon(
    'cpu',
    21
  )}<div>内置 AI<span>无需密钥，直接在浏览器里出牌</span></div><b>可用</b></div>
    <h3>接入 DeepSeek</h3>
    <p>填写可信的 Chat Completions 接口。只发送 AI 自己的底牌和公开局势，每次测试或行动都可能产生 API 费用。</p>
    <label>API URL<input type="url" autocomplete="off" id="url" value="${escape(
      config?.url || official.replace('/chat/completions', '')
    )}" spellcheck="false"></label>
    <label>模型名称<input id="model" value="${escape(
      config?.model || defaultModel
    )}" spellcheck="false"></label>
    <label>API Key<input type="password" id="key" autocomplete="off" value="${escape(
      config?.key || ''
    )}" placeholder="官方接口必填 · 本地代理可留空"></label>
    <p class="note">密钥只在当前页面内存中使用，刷新即清除。接口超时或返回无效行动时，该座位将由内置 AI 接管。</p>
    <div id="testStatus" role="status"></div>
    <div class="dialog-actions">${
      config ? '<button class="plain" data-do="forget">清除</button>' : ''
    }<button class="secondary" data-do="test">测试连接</button><button class="primary" data-do="saveAI">应用配置</button></div>`
}

function avatarGrid(currentKey, action, previewName = '玩家') {
  const opts = [
    ['', '跟随昵称'],
    ...FEATURED_AVATARS.map((k) => [k, k]),
  ]
  return `<div class="avatar-grid">${opts
    .map(
      ([key, label]) =>
        `<button type="button" class="avatar-opt${currentKey === key ? ' chosen' : ''}" data-do="${action}" data-key="${escape(
          key
        )}" title="${escape(label)}">${pixelAvatar(key || previewName, '', key)}<span>${escape(label)}</span></button>`
    )
    .join('')}</div>`
}

export function settingsPage(profile) {
  const curAvatar = profile.avatarKey || ''
  return `${inputName(profile.name, profile.nameTemplate)}
    <div class="avatar-setting">
      <div class="avatar-setting-head">
        <span id="settingsAvatarPreview">${pixelAvatar(profile.name, 'md', curAvatar)}</span>
        <div>
          <strong>像素头像</strong>
          <small id="settingsAvatarLabel">${curAvatar ? '自定义 · ' + escape(curAvatar) : '跟随昵称自动匹配'}</small>
        </div>
        <button type="button" class="secondary random-btn" data-do="randomAvatar">${icon('dice', 15)}换一个</button>
      </div>
      <input type="hidden" id="avatarKey" value="${escape(curAvatar)}">
      <details class="avatar-picker">
        <summary>挑选角色像素头像</summary>
        ${avatarGrid(curAvatar, 'pickSettingsAvatar', profile.name)}
      </details>
    </div>
    <label>内置 AI 出牌节奏<select id="pace">${options(
      [
        [300, '快速'],
        [850, '标准'],
        [1600, '慢速'],
      ],
      profile.pace
    )}</select></label>
    <div class="pref-toggles">
      <label class="toggle"><input type="checkbox" id="prefTips" ${
        profile.tips ? 'checked' : ''
      }>显示新手提示（关闭后隐藏右侧提示区）</label>
      <div class="toggle-with-btn">
        <label class="toggle"><input type="checkbox" id="prefSound" ${
          profile.sound !== false ? 'checked' : ''
        }>开启声音反馈（发牌、下注、结算）</label>
        <button type="button" class="chip-pick" data-do="testSound">🔊 试听</button>
      </div>
      <div class="toggle-with-btn">
        <label class="toggle"><input type="checkbox" id="prefAnim" ${
          profile.anim !== false ? 'checked' : ''
        }>开启发牌、烧牌、亮牌与结算动画</label>
        <button type="button" class="chip-pick" data-do="titles">🏆 称号图鉴</button>
      </div>
    </div>
    <h3>学习进度</h3><p>本机已完成 ${
      profile.progress.length
    } 课。备份包含昵称、偏好和课程进度，不含牌局或 API 配置。</p>
    <input type="file" accept=".json" id="backup" hidden>
    <div class="dialog-actions"><button class="secondary" data-do="export">导出备份</button><button class="secondary" data-do="import">导入</button><button class="primary" data-do="savePrefs">保存设置</button></div>`
}

export function netStatusHtml(room) {
  const diag = room?.diag || {}
  const reconnecting = !!(room?.reconnecting || diag.reconnecting)
  const transport = diag.transport || 'none'
  const pillCls = reconnecting ? 'reconnecting' : transport === 'webrtc' ? 'p2p' : transport === 'relay' ? 'relay' : 'idle'
  const pillText = reconnecting
    ? '重连中…'
    : transport === 'webrtc'
    ? 'P2P 直连'
    : transport === 'relay'
    ? diag.encrypted === false
      ? 'WSS 中继'
      : 'WSS 加密中继'
    : room?.host
    ? '等待加入'
    : '连接中…'
  const rtt = diag.rttMs ? ` · ${diag.rttMs}ms` : ''
  let hostLabel = ''
  if (room?.brokerUrl) {
    try {
      hostLabel = ` · ${new URL(diag.brokerUrl || room.brokerUrl).host}`
    } catch {
      hostLabel = ''
    }
  }
  const note = diag.note ? `<small class="net-note">${escape(diag.note)}</small>` : ''
  return `<span class="net-pill ${pillCls}">${pillText}${rtt}</span><span class="net-meta">${escape(hostLabel.replace(/^ · /, ''))}</span>${note}`
}

export function friendsPage(name, code, local, template = 'normal', netConfig = { customWss: '', forceRelay: false }) {
  const hasCustom = !!(netConfig?.customWss || netConfig?.forceRelay)
  return `<p>和朋友开一桌，支持 2–6 人各自对战，或组成红蓝两队。房主可以添加 AI 补位，支持异地跨网联机。</p>
    ${inputName(name, template)}
    <button class="primary full" data-do="host">${icon('users')}创建房间</button>
    <div class="divider">或输入房间码</div>
    <div class="join"><input id="code" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="4 位数字" aria-label="房间码" value="${escape(
      code
    )}"><button class="secondary" data-do="join">加入房间</button></div>
    <details class="advanced-net"${hasCustom ? ' open' : ''}>
      <summary>高级跨网设置（自建 WSS 主机 · 支持异地联机）</summary>
      <div class="advanced-net-body">
        <label>自定义 WSS 信令主机
          <input id="customWss" type="text" autocomplete="off" spellcheck="false" value="${escape(
            netConfig?.customWss || ''
          )}" placeholder="留空用默认公有 WSS；或填 wss://你的主机:8084/mqtt">
        </label>
        <label class="toggle"><input type="checkbox" id="forceRelay" ${
          netConfig?.forceRelay ? 'checked' : ''
        }>异地/跨网秒连（跳过局域网 P2P 探测，直走 WSS 加密中继）</label>
        <p class="note">支持异地跨网联机：默认 P2P 优先，3.5 秒连不上自动无感切换端到端加密（ECDH + AES-256-GCM）WSS 中继。邀请链接自动携带房间码与自建 WSS 配置；HTTPS 页面下自建站需使用 wss://。</p>
      </div>
    </details>
    <p class="note">${
      local
        ? '当前为本机预览模式：留空自建 WSS 时走本机局域网信令；填写自建 WSS 或勾选跨网秒连则直连公网/自建服务器。'
        : '默认使用公共 WSS 信令并自动建立 P2P 直连或加密中继。'
    }只与信任的人分享房间码，房主负责发牌和结算。</p>`
}

export function lobby(room, connected, rules = { buyIn: 2000, bb: 20, breaker: { mode: 'zero', maxLoss: 0, maxWin: 0 } }) {
  const { roster, host, teams, code } = room
  const bText = breakerSummary(rules.breaker) || '常规（归零自动补齐）'
  const mine = roster.find((p) => p.id === room.id)
  const myName = mine?.name || room.name || '玩家'
  const myAvatarKey = mine?.avatarKey || room.avatarKey || ''
  return `<div class="room-code"><div>房间码<strong>${code}</strong></div><button class="secondary" data-do="copy">${icon(
    'copy',
    16
  )}复制邀请</button></div>
    <div id="lobbyNetStatus" class="net-status-bar">${netStatusHtml(room)}</div>
    <div class="lobby-self">
      <div class="lobby-self-top">
        <div class="lobby-self-avatar">${pixelAvatar(myName, 'md', myAvatarKey)}</div>
        <div class="lobby-self-fields">
          <div class="name-row">
            <input id="lobbyName" value="${escape(myName)}" maxlength="10" placeholder="修改房间内昵称" aria-label="房间内昵称">
            <button type="button" class="secondary random-btn" data-do="applyLobbyName">保存</button>
            <button type="button" class="secondary random-btn" data-do="lobbyRandomName" title="随机昵称（避开房内已有）">${icon(
              'dice',
              15
            )}</button>
          </div>
          <div class="lobby-self-sub">
            <small>头像：${myAvatarKey ? escape(myAvatarKey) : '跟随昵称'}</small>
            <button type="button" class="chip-pick" data-do="cycleLobbyAvatar">${icon('dice', 12)}换头像</button>
          </div>
        </div>
      </div>
      <details class="avatar-picker">
        <summary>自定义像素头像</summary>
        ${avatarGrid(myAvatarKey, 'pickLobbyAvatar', myName)}
      </details>
    </div>
    <div class="learn-top">已入座 ${roster.length} / 6
      ${
        host
          ? `<label class="toggle"><input id="group" type="checkbox" ${
              teams ? 'checked' : ''
            }>分队计分</label>`
          : teams
          ? '分队计分（点击队伍可切换）'
          : '个人对战'
      }</div>
    ${host ? cardOptions(room) : `<p class="note">${cardRules(room)} · 由房主设置</p>`}
    <div class="members">${roster
      .map((p, i) => {
        const pTeam = p.team === 0 || p.team === 1 ? p.team : i % 2
        const canSwitchTeam = teams && (host || p.id === room.id)
        return `<div class="member">${pixelAvatar(p.name, '', p.avatarKey)}<span class="member-name">${escape(p.name)}${
          p.id === room.id ? meTag(true) : ''
        }</span>
      <small>${
        !i ? '房主' : p.kind === 'human' ? (p.online === false ? '重连中' : '真人') : p.kind === 'remote' ? 'DeepSeek' : '内置 AI'
      }</small>
      ${
        canSwitchTeam
          ? `<button type="button" class="team-btn t${pTeam}" data-do="toggleMemberTeam" data-index="${i}" title="点击切换红蓝队">${
              pTeam ? '蓝队' : '红队'
            } ⇄</button>`
          : teams
          ? team({ team: pTeam })
          : ''
      }
      ${
        host && p.kind !== 'human'
          ? `<button data-do="remove" data-index="${i}" aria-label="移除 AI">${icon('close')}</button>`
          : ''
      }</div>`
      })
      .join('')}</div>
    ${
      host
        ? `${chipFields(roster.length, rules)}
          ${breakerFields(rules.breaker, rules.preset, rules)}`
        : `<p class="note">${rules.buyInMode === 'total' ? '总额均分' : '按人设置'} · ${buyInSummary(roster.length, rules)}<br>
            盲注 ${num(roundChips(rules.bb / 2))} / ${num(rules.bb)}，${bText}。</p>`
    }
    <p class="note">${
      teams
        ? '分队模式：点击成员右侧红/蓝队按钮即可自由分队（每队至少 1 人）。队分为队员累计净胜，队友不能看彼此底牌。'
        : ''
    }开局后离开的玩家由内置 AI 接替。</p>
    ${
      host
        ? `<div class="dialog-actions"><button class="secondary" data-do="bot" ${
            roster.length >= 6 ? 'disabled' : ''
          }>+ 内置 AI</button><button class="secondary" data-do="deepBot" ${
            roster.length >= 6 ? 'disabled' : ''
          }>${connected ? '+ DeepSeek' : '配置 DeepSeek'}</button></div>`
        : ''
    }
    <div class="dialog-actions"><button class="plain" data-do="leave">离开房间</button>
      ${
        host ? '<button class="primary" data-do="deal">开始对局</button>' : '<span>等待房主开局…</span>'
      }</div>`
}

function pnlHero(delta, paid, payout, totalPot) {
  const tone = deltaTone(delta)
  const { tier, pct } = deltaScale(delta, totalPot)
  const label = toCents(delta) > 0 ? '本手赢得' : toCents(delta) < 0 ? '本手输掉' : '本手持平'
  return `<div class="pnl-hero ${tone} tier-${tier}">
    <div class="pnl-hero-main">
      <span>${label}</span>
      <strong>${signed(delta)}</strong>
    </div>
    <div class="pnl-hero-bar"><i style="width:${Math.max(toCents(delta) ? 10 : 0, pct)}%"></i></div>
    <div class="pnl-hero-meta">
      <span>投入 ${num(paid)}</span>
      <span>收回 ${num(payout)}</span>
      <span>底池 ${num(totalPot)}（占比 ${pct}%）</span>
    </div>
  </div>`
}

function playerResultRow(item, maxDelta, showTeams) {
  const tone = deltaTone(item.delta)
  const barPct = maxDelta > 0 ? Math.round((Math.abs(item.delta) / maxDelta) * 100) : 0
  const { tier } = deltaScale(item.delta, maxDelta)
  let best = item.best
  if (!best && !item.folded && item.hole?.length === 2) {
    if (item.bestCards?.length === 5) best = bestFive(item.bestCards)
    else if (item.board?.length >= 3) best = bestFive([...item.hole, ...item.board])
  }
  const useBest = !item.folded && best?.cards.length === 5
  const cardsHtml = useBest
    ? bestCardsHtml(best)
    : (item.hole?.length === 2 ? item.hole : ['?', '?']).map((c) => card(c)).join('')
  return `<div class="member result-member">
    ${pixelAvatar(item.name, '', item.avatarKey)}
    <div class="result-info">
      <div class="result-who">
        <span class="member-name">${escape(item.name)}${meTag(item.isMe)}</span>
        ${showTeams ? team(item) : ''}
        <small class="result-hand-label">${escape(item.hand)}</small>
      </div>
      <div class="result-hand">
        <div class="mini${useBest ? ' best-five' : ''}">${cardsHtml}</div>
      </div>
    </div>
    <div class="member-pnl ${tone} tier-${tier}">
      <b>${signed(item.delta)}</b>
      <span class="member-bar"><i style="width:${Math.max(toCents(item.delta) ? 12 : 0, barPct)}%"></i></span>
    </div>
  </div>`
}

function potLine(entry, index, names) {
  const label =
    entry.reason === 'cap'
      ? '止盈退回'
      : entry.refund
      ? '未跟注退回'
      : index
      ? '边池 ' + index
      : '主池'
  const suffix = entry.winners.length > 1 && entry.reason !== 'cap' ? ' 平分' : ''
  return `<p>${label} · ${num(entry.amount)}　${names.join('、')}${suffix}</p>`
}

function titleStyleVars(style) {
  return `--t-bg:${style.bg};--t-border:${style.border};--t-accent:${style.accent};--t-glow:${style.glow};--t-badge-bg:${style.badgeBg};--t-badge-text:${style.badgeText}`
}

export function titleBannerHtml(verdict) {
  if (!verdict?.rule) return ''
  const { rule, tierInfo, insight, tags, ctx } = verdict
  const missedCards =
    (ctx?.missedWin || ctx?.missedSplit || ctx?.foldedStrongHand) && ctx?.myBest?.cards?.length
      ? `<div class="title-missed-compare">
          <small>若未弃牌，你的牌型为${escape(ctx.myBest.name)}</small>
          <div class="mini best-five">${bestCardsHtml(ctx.myBest)}</div>
        </div>`
      : ''
  return `<div class="title-banner fx-${escape(rule.style.fx)}" style="${titleStyleVars(rule.style)}">
    <div class="title-fx-layer" aria-hidden="true"></div>
    <div class="title-banner-top">
      <span class="title-emblem" aria-hidden="true">${rule.emblem}</span>
      <div class="title-heading">
        <div class="title-name-row">
          <strong class="title-name">${escape(rule.name)}</strong>
          <span class="title-tier-pill">${escape(tierInfo.label)}</span>
        </div>
        <p class="title-tagline">${escape(rule.tagline)}</p>
      </div>
    </div>
    ${insight ? `<div class="title-insight">${escape(insight)}</div>` : ''}
    ${
      tags?.length
        ? `<div class="title-tags">${tags.map((t) => `<span>${escape(t)}</span>`).join('')}</div>`
        : ''
    }
    ${missedCards}
  </div>`
}

export function formatBreakerBill(g, room = null, seatIdx = 0) {
  if (!g?.result) return ''
  const ps = g.players
  const triggers = g.result.triggers || []
  const trigBySeat = new Map()
  for (const t of triggers) {
    const arr = trigBySeat.get(t.seat) || []
    arr.push(t.type === 'loss' ? '止损熔断' : '止盈熔断')
    trigBySeat.set(t.seat, arr)
  }
  const modeTitle = room?.code ? `好友房间 ${room.code}` : g.players.some((p) => p.kind === 'remote') ? 'DeepSeek 对战' : 'AI 练习桌'
  const lines = [
    '【河牌社 · 德州扑克 熔断账单】',
    `${modeTitle}｜第 ${g.number} 手｜盲注 ${num(roundChips(g.bb / 2))} / ${num(g.bb)}`,
  ]
  if (triggers.length) {
    const reasons = triggers.map(({ seat, type, limit }) => {
      const p = ps[seat]
      return `${p.name} 累计净${type === 'loss' ? '亏' : '赢'} ${num(Math.abs(p.net))}（${type === 'loss' ? '止损' : '止盈'}线 ${num(limit)}）`
    })
    lines.push(`熔断原因：${reasons.join('；')}`)
  }
  lines.push('------------------------------')
  ps.forEach((p, i) => {
    const show = i === seatIdx || (g.result.showdown && !p.folded)
    const payout = g.result.payouts[i] || 0
    const delta = roundChips(payout - p.paid)
    const hand = p.folded
      ? '弃牌'
      : show && p.hole?.length === 2
      ? handName([...p.hole, ...g.board])
      : '未亮牌'
    const teamPart = g.teams ? `[${p.team ? '蓝队' : '红队'}]` : ''
    const trigPart = trigBySeat.has(i) ? ` [${trigBySeat.get(i).join('/')}]` : ''
    lines.push(
      `${i + 1}. ${p.name}${teamPart}：当前 ${num(p.stack)}｜开局 ${num(p.initialStack)}｜累计 ${signed(p.net)}｜本手 ${signed(delta)}（${hand}）${trigPart}`
    )
  })
  if (g.teams) {
    const [red, blue] = teamTotals(ps)
    lines.push('------------------------------')
    lines.push(`分队累计净胜：红队 ${signed(red)}｜蓝队 ${signed(blue)}`)
  }
  return lines.join('\n')
}

export function breakerLedgerHtml(g, seatIdx = 0) {
  const triggers = g?.result?.triggers || []
  if (!triggers.length) return ''
  const trigBySeat = new Map()
  for (const t of triggers) {
    const arr = trigBySeat.get(t.seat) || []
    arr.push(t.type)
    trigBySeat.set(t.seat, arr)
  }
  const rows = g.players
    .map((p, i) => {
      const sTone = stackTone(p)
      const nTone = deltaTone(p.net)
      const tags = (trigBySeat.get(i) || [])
        .map((type) => `<em class="ledger-trig ${type}">${type === 'loss' ? '止损' : '止盈'}</em>`)
        .join('')
      return `<div class="ledger-row${trigBySeat.has(i) ? ' is-triggered' : ''}">
        <div class="ledger-player">
          ${pixelAvatar(p.name, '', p.avatarKey)}
          <span class="member-name">${escape(p.name)}${meTag(i === seatIdx)}</span>
          ${g.teams ? team(p) : ''}
          ${tags}
        </div>
        <div class="ledger-nums">
          <span class="ledger-cell"><small>开局</small><em>${num(p.initialStack)}</em></span>
          <span class="ledger-cell"><small>当前筹码</small><b class="pnl-text ${sTone}">${num(p.stack)}</b></span>
          <span class="ledger-cell"><small>累计盈亏</small><b class="pnl-text ${nTone}">${signed(p.net)}</b></span>
        </div>
      </div>`
    })
    .join('')
  return `<section class="breaker-ledger" aria-label="全员筹码账单">
    <div class="ledger-head">
      <div>
        <strong>全员筹码账单</strong>
        <small>第 ${g.number} 手熔断时刻</small>
      </div>
      <button type="button" class="secondary ledger-copy-btn" data-do="copyBill">${icon('copy', 15)}复制全员信息</button>
    </div>
    <div class="ledger-list">${rows}</div>
  </section>`
}

export function summary(g, me, room = null) {
  const ps = g.players
  const meIdx = ps.indexOf(me)
  const totalPot = pot(g)
  const myPayout = g.result.payouts[meIdx] || 0
  const myDelta = roundChips(myPayout - me.paid)
  const verdict = evaluateTitle(g, meIdx)
  const rows = ps.map((p, i) => {
    const show = p.id === me.id || (g.result.showdown && !p.folded)
    const payout = g.result.payouts[i] || 0
    const best = show && !p.folded && p.hole?.length === 2 ? bestFive([...p.hole, ...g.board]) : null
    return {
      name: p.name,
      avatar: p.avatar,
      avatarKey: p.avatarKey || '',
      isMe: p.id === me.id,
      team: p.team,
      folded: p.folded,
      hole: show ? p.hole : [],
      best,
      hand: p.folded ? '弃牌' : best ? best.name : show ? handName([...p.hole, ...g.board]) : '未亮牌',
      delta: roundChips(payout - p.paid),
    }
  })
  const maxDelta = Math.max(totalPot, ...rows.map((r) => Math.abs(r.delta)), 0.01)
  return `${settlementNotice(g, meIdx, !!room && !room.host)}
    ${titleBannerHtml(verdict)}
    ${pnlHero(myDelta, me.paid, myPayout, totalPot)}
    ${g.teams ? '<div class="scores">' + scores(g) + '</div>' : ''}
    ${breakerLedgerHtml(g, meIdx)}
    <div class="members">${rows.map((r) => playerResultRow(r, maxDelta, g.teams)).join('')}</div>
    ${g.result.pots
      .map((entry, i) =>
        potLine(
          entry,
          i,
          entry.winners.map((idx) => who(ps[idx], me))
        )
      )
      .join('')}
    <p class="note">金框标出组成牌型的牌，高牌只标最大的一张。其余牌仍参与同牌型比较。橙金色为盈利，红色为亏损。${
      g.breaker?.mode === 'unlimited'
        ? '当前为无限制模式，筹码可累计为负数。'
        : g.breaker?.mode === 'custom'
        ? '当前为保护熔断模式，按累计净胜触发止损/止盈保护。'
        : '筹码归零会在下一手补齐初始筹码，累计净胜保留。'
    }</p>`
}

export function settlementOverlayHtml(g, seatIdx, room, verdict, { demo = false } = {}) {
  const ps = g.players
  const me = ps[seatIdx]
  const totalPot = pot(g)
  const myPayout = g.result.payouts[seatIdx] || 0
  const myDelta = roundChips(myPayout - me.paid)
  const winners = [...new Set(g.result.pots.filter((v) => !v.refund).flatMap((v) => v.winners))]
  const winnerText = winners.map((i) => escape(ps[i].name)).join('、')
  const leadWinner = ps[winners[0]]
  const leadWinDelta = leadWinner ? roundChips((g.result.payouts[winners[0]] || 0) - leadWinner.paid) : 0
  const winBest =
    g.result.showdown && leadWinner?.hole?.length === 2
      ? bestFive([...leadWinner.hole, ...g.board])
      : null
  const winCardsHtml = winBest?.cards?.length
    ? `<div class="mini best-five settle-win-cards">${bestCardsHtml(winBest)}</div>`
    : ''

  const rows = ps.map((p, i) => {
    const show = i === seatIdx || (g.result.showdown && !p.folded)
    const payout = g.result.payouts[i] || 0
    const best = show && !p.folded && p.hole?.length === 2 ? bestFive([...p.hole, ...g.board]) : null
    return {
      name: p.name,
      avatar: p.avatar,
      avatarKey: p.avatarKey || '',
      isMe: i === seatIdx,
      team: p.team,
      folded: p.folded,
      hole: show ? p.hole : [],
      best,
      hand: p.folded ? '弃牌' : best ? best.name : show ? handName([...p.hole, ...g.board]) : '未亮牌',
      delta: roundChips(payout - p.paid),
    }
  })
  const maxDelta = Math.max(totalPot, ...rows.map((r) => Math.abs(r.delta)), 0.01)
  const guest = !!(room && !room.host)
  const triggered = (g.result.triggers || []).length > 0

  return `<div class="settle-card" style="${titleStyleVars(verdict.rule.style)}">
    <div class="settle-topbar">
      <span class="settle-hand-tag">${demo ? '效果预览 · 模拟牌局' : `第 ${g.number} 手结算`}</span>
      <div class="settle-top-btns">
        <button type="button" class="settle-skip-btn" data-do="skipSettleAnim">跳过动画 ⏭</button>
        <button type="button" class="icon-btn" data-do="closeSettle" aria-label="关闭结算">${icon('close', 20)}</button>
      </div>
    </div>
    <div class="settle-scroll">
      ${demo ? '' : settlementNotice(g, seatIdx, guest)}
      <div class="settle-stage st-1">
        ${titleBannerHtml(verdict)}
      </div>
      <div class="settle-stage st-2 settle-spotlight">
        <div class="settle-winner-box">
          <div class="settle-winner-head">
            ${leadWinner ? pixelAvatar(leadWinner.name, '', leadWinner.avatarKey) : ''}
            <div>
              <small>本手赢家</small>
              <strong>${winnerText} 获胜</strong>
              <span>${winBest ? `以「${escape(winBest.name)}」赢下底池 ${num(totalPot)}（净赢 ${signed(leadWinDelta)}）` : `对手全部弃牌，收下底池 ${num(totalPot)}（净赢 ${signed(leadWinDelta)}）`}</span>
            </div>
          </div>
          ${winCardsHtml}
        </div>
        ${pnlHero(myDelta, me.paid, myPayout, totalPot)}
      </div>
      <div class="settle-stage st-3">
        ${demo ? '' : breakerLedgerHtml(g, seatIdx)}
        <div class="settle-section-title">全员牌型与盈亏详情</div>
        <div class="members">${rows.map((r) => playerResultRow(r, maxDelta, g.teams)).join('')}</div>
      </div>
    </div>
    <div class="${triggered ? '' : 'settle-stage st-4 '}settle-footer">
      ${
        demo
          ? `<button type="button" class="secondary" data-do="replayDemoTitle" data-id="${escape(
              verdict.rule.id
            )}">重播动画</button>
             <button type="button" class="secondary" data-do="titles">返回图鉴</button>
             <button type="button" class="primary" data-do="closeSettle">关闭预览</button>`
          : `<button type="button" class="secondary" data-do="closeSettle">回牌桌</button>
             ${
               guest
                 ? '<button type="button" class="primary" data-do="openResultFromOverlay">完整详情</button>'
                 : triggered
                 ? '<button type="button" class="primary" data-do="nextContinueFromOverlay">继续玩</button>'
                 : '<button type="button" class="primary" data-do="nextFromOverlay">下一手 ' + icon('right', 16) + '</button>'
             }`
      }
    </div>
  </div>`
}

export function titleGalleryPage() {
  const cards = TITLE_RULES.map((rule) => {
    const tierInfo = TITLE_TIERS[rule.tier] || TITLE_TIERS.steady
    return `<div class="gallery-card fx-${escape(rule.style.fx)}" style="${titleStyleVars(rule.style)}">
      <div class="gallery-card-head">
        <span class="gallery-emblem">${rule.emblem}</span>
        <div class="gallery-meta">
          <div class="title-name-row">
            <strong>${escape(rule.name)}</strong>
            <span class="title-tier-pill">${escape(tierInfo.label)}</span>
          </div>
          <small class="gallery-fx">动效：${escape(rule.style.fx)} · 优先级 ${rule.priority}</small>
        </div>
        <button type="button" class="chip-pick gallery-preview-btn" data-do="previewTitle" data-id="${escape(
          rule.id
        )}">▶ 预览</button>
      </div>
      <p class="gallery-cond"><b>触发条件：</b>${escape(rule.condition)}</p>
      <p class="gallery-quote">“${escape(rule.tagline)}”</p>
    </div>`
  }).join('')
  return `<p>所有结算称号、触发条件与视觉动效均独立配置于 <code>src/titles.config.js</code>，严格基于当前玩家本地可见牌面判定。点击任意称号右侧「▶ 预览」即可现场体验对应结算动画与音效。</p>
    <div class="title-gallery">${cards}</div>`
}

export function historyDetail(rec) {
  const d = new Date(rec.ts)
  const timeStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const maxDelta = Math.max(rec.pot, ...rec.players.map((p) => Math.abs(p.delta)), 0.01)
  return `<div class="history-detail-meta">
      <span>${escape(rec.mode)} · 第 ${rec.handNumber} 手</span>
      <span>盲注 ${num(roundChips(rec.bb / 2))} / ${num(rec.bb)} · ${timeStr}</span>
    </div>
    ${pnlHero(rec.delta, rec.paid, rec.payout, rec.pot)}
    <div class="history-board">
      <small>公共牌</small>
      <div class="mini">${
        rec.board.length
          ? rec.board.map((c) => card(c)).join('')
          : '<span class="muted-text">翻牌前结束</span>'
      }</div>
    </div>
    <div class="members">${rec.players
      .map((p) => playerResultRow({ ...p, board: rec.board }, maxDelta, rec.teams))
      .join('')}</div>
    ${(rec.pots || [])
      .map((entry, i) =>
        potLine(
          entry,
          i,
          entry.winners.map((w) => escape(w))
        )
      )
      .join('')}`
}

function fmtShortTime(ts) {
  const d = new Date(ts)
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function playerInfoPage(player, stats, isMe, showTeams) {
  const roleLabel = player.autoPilot
    ? '离线 · AI 托管'
    : player.kind === 'human'
    ? player.online === false
      ? '真人（重连中）'
      : '真人玩家'
    : player.kind === 'remote'
    ? 'DeepSeek AI'
    : '内置 AI · ' + (player.style || '均衡')
  const tableNetTone = deltaTone(player.net || 0)
  const histNetTone = deltaTone(stats.net || 0)
  const recentHtml = stats.recent.length
    ? `<div class="player-recent">${stats.recent
        .map((m) => {
          const t = deltaTone(m.delta)
          return `<button type="button" class="recent-row ${t}" data-do="historyDetail" data-index="${m.historyIndex}">
            <div class="recent-meta">
              <strong>${escape(m.hand)}</strong>
              <small>${escape(m.mode)} · 第 ${m.handNumber} 手 · ${fmtShortTime(m.ts)}</small>
            </div>
            <b class="pnl-text ${t}">${signed(m.delta)}</b>
          </button>`
        })
        .join('')}</div>`
    : '<div class="player-recent-empty">本机暂无该玩家的历史对局记录，打完一手牌后会自动累计。</div>'

  return `<div class="player-card-head">
      <div class="player-card-avatar">${pixelAvatar(player.name, 'lg', player.avatarKey)}</div>
      <div class="player-card-meta">
        <h3>${escape(player.name)}${meTag(isMe)}${showTeams ? team(player) : ''}</h3>
        <p>${escape(roleLabel)}</p>
      </div>
    </div>
    <div class="player-stats-grid">
      <div class="stat-tile"><span>当前筹码</span><b class="pnl-text ${stackTone(player)}">${num(
    player.stack
  )}</b><small>开局 ${num(player.initialStack)} · 变化 ${signed(player.stack - player.initialStack)}</small></div>
      <div class="stat-tile"><span>本桌累计盈亏</span><b class="pnl-text ${tableNetTone}">${signed(
    player.net || 0
  )}</b></div>
      <div class="stat-tile"><span>本地对局手数</span><b>${stats.total}</b><small>赢 ${stats.wins} / 输 ${
    stats.losses
  }</small></div>
      <div class="stat-tile"><span>本地盈利局率</span><b>${stats.winRate}%</b><small>历史累计 ${signed(
    stats.net
  )}</small></div>
      <div class="stat-tile"><span>单手最高盈利</span><b class="pnl-text ${
        stats.bestWin > 0 ? 'gain' : 'flat'
      }">${stats.bestWin > 0 ? '+' + num(stats.bestWin) : '0'}</b></div>
      <div class="stat-tile"><span>单手最大亏损</span><b class="pnl-text ${
        stats.worstLoss < 0 ? 'loss' : 'flat'
      }">${stats.worstLoss < 0 ? num(stats.worstLoss) : '0'}</b></div>
    </div>
    <h3>最近交手记录（本地）</h3>
    ${recentHtml}
    <p class="note">以上历史战绩与盈亏仅根据当前浏览器本地保存的对局记录统计，不会与其他玩家同步。</p>`
}
