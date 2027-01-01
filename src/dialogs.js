import { icon, avatar, card } from './art.js'
import { escape, signed, team, scores, num, who } from './table.js'
import { official, defaultModel, styles } from './ai.js'
import { handName } from './poker.js'

export const head = (title, content) =>
  `<div class="dialog-head"><h2 id="title">${title}</h2><button data-do="close" class="icon-btn" aria-label="关闭">${icon(
    'close',
    21
  )}</button></div><div class="dialog-body">${content}</div>`
const options = (entries, value) =>
  entries
    .map(([v, label]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${label}</option>`)
    .join('')
export const inputName = (name) =>
  `<label>你的昵称<input id="nickname" value="${escape(name)}" maxlength="10" placeholder="输入昵称"></label>`

export function setup({ size, style, bb, mode, teams }) {
  return `<p>选择对手和盲注。开始新牌局会重置当前练习桌的筹码。</p>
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
  return `${inputName(profile.name)}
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

export function friendsPage(name, code, local) {
  return `<p>和朋友开一桌，支持 2–6 人各自对战，或组成红蓝两队。房主可以添加 AI 补位。</p>
    ${inputName(name)}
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

export function summary(g, me) {
  const ps = g.players
  return `${g.teams ? '<div class="scores">' + scores(g) + '</div>' : ''}
    <div class="members">${ps
      .map((p, i) => {
        const show = p.id === me.id || (g.result.showdown && !p.folded)
        return `<div class="member">${avatar(p.avatar)}<span>${who(p, me)}</span>
        ${g.teams ? team(p) : ''}<div class="mini">${(show ? p.hole : ['?', '?'])
          .map((c) => card(c))
          .join('')}</div>
        <small>${p.folded ? '弃牌' : show ? handName([...p.hole, ...g.board]) : '未亮牌'}</small>
        <b>${signed(g.result.payouts[i] - p.paid)}</b></div>`
      })
      .join('')}</div>
    ${g.result.pots
      .map(
        ({ amount, winners, refund }, i) =>
          `<p>${refund ? '未跟注退回' : i ? '边池 ' + i : '主池'} · ${num(amount)}　${winners
            .map((i) => who(ps[i], me))
            .join('、')}${winners.length > 1 ? ' 平分' : ''}</p>`
      )
      .join('')}
    <p class="note">净胜按本手收回减去投入计算。筹码归零会在下一手补齐初始筹码，累计净胜保留。</p>`
}
