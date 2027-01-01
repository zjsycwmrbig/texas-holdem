import { icon, avatar, card } from './art.js'
import { escape, signed, team, scores, num, who, deltaTone, deltaScale } from './table.js'
import { official, defaultModel, styles } from './ai.js'
import { handName, pot } from './poker.js'
import { TEMPLATE_OPTIONS } from './names.js'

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

export function setup({ size, style, bb, mode, teams, nameTemplate = 'normal' }) {
  return `<p>选择对手、名字模板和盲注。开始新牌局会重置当前练习桌的筹码。</p>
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
    <label>小盲 / 大盲<select id="blind">${options(
      [10, 20, 50, 100].map((n) => [n, n / 2 + ' / ' + n]),
      bb
    )}</select></label>
  </div>
  <label>AI 名字模板<select id="nameTemplate">${options(TEMPLATE_OPTIONS, nameTemplate)}</select></label>
  <label class="toggle"><input type="checkbox" id="teams" ${
    teams ? 'checked' : ''
  }>分队计分（4 人或 6 人）</label>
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

export function settingsPage(profile) {
  return `${inputName(profile.name, profile.nameTemplate)}
    <label>内置 AI 出牌节奏<select id="pace">${options(
      [
        [300, '快速'],
        [850, '标准'],
        [1600, '慢速'],
      ],
      profile.pace
    )}</select></label>
    <h3>学习进度</h3><p>本机已完成 ${
      profile.progress.length
    } 课。备份包含昵称、偏好和课程进度，不含牌局或 API 配置。</p>
    <input type="file" accept=".json" id="backup" hidden>
    <div class="dialog-actions"><button class="secondary" data-do="export">导出备份</button><button class="secondary" data-do="import">导入</button><button class="primary" data-do="savePrefs">保存设置</button></div>`
}

export function friendsPage(name, code, local, template = 'normal') {
  return `<p>和朋友开一桌，支持 2–6 人各自对战，或组成红蓝两队。房主可以添加 AI 补位。</p>
    ${inputName(name, template)}
    <button class="primary full" data-do="host">${icon('users')}创建房间</button>
    <div class="divider">或输入房间码</div>
    <div class="join"><input id="code" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="4 位数字" aria-label="房间码" value="${escape(
      code
    )}"><button class="secondary" data-do="join">加入房间</button></div>
    <p class="note">${
      local
        ? '请在同一 Wi-Fi 下打开房主的局域网地址。跨设备开桌请用 npm start -- --lan 启动。'
        : '通过公共信令服务建立 WebRTC 直连。请在可直连的网络内游玩。'
    }只与信任的人分享房间码，房主负责发牌和结算。</p>`
}

export function lobby(room, connected) {
  const { roster, host, teams, code } = room
  return `<div class="room-code"><div>房间码<strong>${code}</strong></div><button class="secondary" data-do="copy">${icon(
    'copy',
    16
  )}复制邀请</button></div>
    <div class="learn-top">已入座 ${roster.length} / 6
      ${
        host
          ? `<label class="toggle"><input id="group" type="checkbox" ${
              teams ? 'checked' : ''
            }>分队计分</label>`
          : teams
          ? '分队计分'
          : '个人对战'
      }</div>
    <div class="members">${roster
      .map(
        (p, i) => `<div class="member">${avatar(p.avatar)}${escape(p.name)}
      <small>${
        !i ? '房主' : p.kind === 'human' ? '真人' : p.kind === 'remote' ? 'DeepSeek' : '内置 AI'
      }</small>
      ${teams ? team({ team: i % 2 }) : ''}
      ${
        host && i > 1 && teams
          ? `<button data-do="swap" data-index="${i}" aria-label="与上一位换座">${icon('swap', 16)}</button>`
          : ''
      }
      ${
        host && p.kind !== 'human'
          ? `<button data-do="remove" data-index="${i}" aria-label="移除 AI">${icon('close')}</button>`
          : ''
      }</div>`
      )
      .join('')}</div>
    <p class="note">${
      teams
        ? '两队各 2 或 3 人，可用换座按钮分队。队分为队员累计净胜，队友不能看彼此的底牌。'
        : '每人 2,000 筹码，盲注 10 / 20。'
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
  const label = delta > 0 ? '本手赢得' : delta < 0 ? '本手输掉' : '本手持平'
  return `<div class="pnl-hero ${tone} tier-${tier}">
    <div class="pnl-hero-main">
      <span>${label}</span>
      <strong>${signed(delta)}</strong>
    </div>
    <div class="pnl-hero-bar"><i style="width:${Math.max(delta ? 10 : 0, pct)}%"></i></div>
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
  return `<div class="member result-member">
    ${avatar(item.avatar)}
    <span>${item.isMe ? '我' : escape(item.name)}</span>
    ${showTeams ? team(item) : ''}
    <div class="mini">${(item.hole.length === 2 ? item.hole : ['?', '?'])
      .map((c) => card(c))
      .join('')}</div>
    <small>${escape(item.hand)}</small>
    <div class="member-pnl ${tone} tier-${tier}">
      <b>${signed(item.delta)}</b>
      <span class="member-bar"><i style="width:${Math.max(item.delta ? 12 : 0, barPct)}%"></i></span>
    </div>
  </div>`
}

export function summary(g, me) {
  const ps = g.players
  const meIdx = ps.indexOf(me)
  const totalPot = pot(g)
  const myPayout = g.result.payouts[meIdx] || 0
  const myDelta = myPayout - me.paid
  const rows = ps.map((p, i) => {
    const show = p.id === me.id || (g.result.showdown && !p.folded)
    const payout = g.result.payouts[i] || 0
    return {
      name: p.name,
      avatar: p.avatar,
      isMe: p.id === me.id,
      team: p.team,
      hole: show ? p.hole : [],
      hand: p.folded ? '弃牌' : show ? handName([...p.hole, ...g.board]) : '未亮牌',
      delta: payout - p.paid,
    }
  })
  const maxDelta = Math.max(totalPot, ...rows.map((r) => Math.abs(r.delta)), 1)
  return `${pnlHero(myDelta, me.paid, myPayout, totalPot)}
    ${g.teams ? '<div class="scores">' + scores(g) + '</div>' : ''}
    <div class="members">${rows.map((r) => playerResultRow(r, maxDelta, g.teams)).join('')}</div>
    ${g.result.pots
      .map(
        ({ amount, winners, refund }, i) =>
          `<p>${refund ? '未跟注退回' : i ? '边池 ' + i : '主池'} · ${num(amount)}　${winners
            .map((i) => who(ps[i], me))
            .join('、')}${winners.length > 1 ? ' 平分' : ''}</p>`
      )
      .join('')}
    <p class="note">红色为盈利，绿色为亏损，色条长度表示筹码变动幅度。筹码归零会在下一手补齐初始筹码，累计净胜保留。</p>`
}

export function historyDetail(rec) {
  const d = new Date(rec.ts)
  const timeStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const maxDelta = Math.max(rec.pot, ...rec.players.map((p) => Math.abs(p.delta)), 1)
  return `<div class="history-detail-meta">
      <span>${escape(rec.mode)} · 第 ${rec.handNumber} 手</span>
      <span>盲注 ${rec.bb / 2} / ${rec.bb} · ${timeStr}</span>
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
    <div class="members">${rec.players.map((p) => playerResultRow(p, maxDelta, rec.teams)).join('')}</div>
    ${(rec.pots || [])
      .map(
        ({ amount, winners, refund }, i) =>
          `<p>${refund ? '未跟注退回' : i ? '边池 ' + i : '主池'} · ${num(amount)}　${winners
            .map((w) => escape(w))
            .join('、')}${winners.length > 1 ? ' 平分' : ''}</p>`
      )
      .join('')}`
}
