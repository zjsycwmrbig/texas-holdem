import { avatar, card, chips, icon } from './art.js'

// The opening matches the practice table. The rest is one possible runout.
const shared = ['Qh', '8s', '4c', '6d', '2s']
const mine = ['As', 'Qs']
const rival = ['Kd', 'Qc']
const scenes = [
  {
    title: '先看你手里的两张牌',
    text: '下方的黑桃 A 和黑桃 Q 是你的<b>底牌</b>，只有你能看。每位对手也有两张。想赢走筹码，你可以在最后比牌时胜出，也可以让其他人都放弃。',
    caption: '底牌只有自己能看',
    next: '看看筹码从哪来',
  },
  {
    title: '桌子中间的 100 是谁的？',
    text: '发牌前有两人先放 10 和 20，叫<b>小盲</b>和<b>大盲</b>。这次大家都补到 20。五个人各出 20，合在一起就是<b>底池</b>，也就是这手牌争夺的筹码。',
    caption: '5 人 × 20 = 100',
    pot: 100,
    next: '翻开三张牌',
  },
  {
    title: '找一找，哪张牌和你的 Q 配对？',
    text: '中间一次翻出三张，叫<b>翻牌</b>。这些是大家都能用的<b>公共牌</b>。点一张和你手里的 Q 点数相同的牌，花色可以不同。',
    caption: '点一张公共牌',
    pot: 100,
    count: 3,
  },
  {
    title: '对手放了 40，你怎么选？',
    text: '对手先放了 40，叫<b>下注</b>。这轮你还没放筹码。想花最少的筹码继续，就跟着放 40，叫<b>跟注</b>。也可以试试另外两个选择。',
    caption: '原有 100 + 对手 40 = 140',
    pot: 140,
    count: 3,
  },
  {
    title: '你跟了 40，底池变成 180',
    text: '跟注后你还留在这一手。假设另外三个人都弃牌，他们之前放的 20 还在底池里。现在只剩你和这位对手，双方这轮都出了 40，可以发下一张了。',
    caption: '140 + 你跟的 40 = 180',
    pot: 180,
    count: 3,
    next: '发第四张牌',
  },
  {
    title: '这次能不能不花筹码？',
    text: '第四张公共牌是方块 6，叫<b>转牌</b>。新一轮从 0 开始。对手没有下注，轮到你，可以<b>过牌</b>，也就是不加筹码，仍然保留手里的牌。',
    caption: '对手已过牌 · 你需补 0',
    pot: 180,
    count: 4,
    next: '过牌，保留手牌',
  },
  {
    title: '最后一张公共牌到了',
    text: '第五张是黑桃 2，叫<b>河牌</b>。你们都过牌，就要亮牌比大小了。系统从两张底牌和五张公共牌里挑出<b>最强的五张</b>。这次灰掉的 4 和 2 没用上。',
    caption: '七张选五张 · 你有一对 Q',
    pot: 180,
    count: 5,
    next: '双方过牌，亮牌比大小',
  },
  {
    title: '都是一对 Q，为什么你赢了？',
    text: '对手亮出 K 和 Q。两人都是一对 Q，就比剩下最大的牌，叫<b>踢脚牌</b>。你的 A 大过 K。拿回 180，减去自己出的 60，<b>净赢 120</b>。练习时后两张牌随机，结果可能不同。',
    caption: '一对 Q 打平，接着比 A 和 K',
    pot: 180,
  },
]

const outcomes = {
  fold: {
    title: '弃牌后，你就退出了这一手',
    text: '你不用再出 40，之前出的 20 留在底池里，也不能再赢回它。其他人继续玩。如果所有对手都弃牌，留下的人不用亮牌就赢了。',
    caption: '你退出本手 · 不再投入',
    pot: 140,
  },
  raise: {
    title: '加注至 80，要放多少？',
    text: '“至 80”指<b>这一轮总共放 80</b>。你这轮已放 0，所以要出 80。原先下注 40 的对手若想跟上，还要补 40，也可以弃牌或再次加注。',
    caption: '140 + 你出的 80 = 220',
    pot: 220,
  },
}

const button = (label, index, cls = 'primary') =>
  `<button class="${cls}" data-do="guide" data-index="${index}">${label}</button>`

function row(name, cards, face, status) {
  return `<div class="demo-player">${avatar(
    face
  )}<span>${name}</span><div class="demo-hand">${cards}</div><strong>${status}</strong></div>`
}

function picture(step, choice, scene) {
  const pot = scene.pot || 0
  const hasBet = step === 3 || step === 4
  const amount = step === 3 && !choice ? 40 : choice === 'raise' ? 80 : step === 4 ? 40 : 0
  const paired = step === 2 && choice === 'Qh'
  const choosing = step === 2 && !paired
  const middle = shared
    .map((c, i) => {
      if (i >= (scene.count || 0)) return card()
      const flip = (step === 2 && !choice) || (step === 5 && i === 3) || (step === 6 && i === 4)
      const style =
        step === 6 && [2, 4].includes(i)
          ? 'unused'
          : !i && (paired || step > 2)
          ? 'paired'
          : choice === c
          ? 'miss'
          : ''
      const face = card(c, style + (flip ? ' flip' : ''))
      return choosing ? `<button class="pick" data-do="pick" data-index="${i}">${face}</button>` : face
    })
    .join('')
  const previousPot = step === 1 ? 0 : pot - amount
  const potLine = !step
    ? '<div class="demo-pot">公共牌的位置</div>'
    : `<div class="demo-pot">${chips()}底池 <b>${
        previousPot !== pot ? `<span class="before-bet" aria-hidden="true">${previousPot}</span>` : ''
      }<span>${pot}</span></b>${
        amount ? `<span class="flying ${step === 3 && !choice ? 'from-top' : ''}">+${amount}</span>` : ''
      }</div>`
  if (step === 7) {
    const best = ([high, queen]) =>
      [queen, shared[0], high, shared[1], shared[3]].map((c, i) => card(c, i === 2 ? 'paired' : '')).join('')
    return `<div class="comparison">${row('对手', best(rival), 4, 'K')}${potLine}${row(
      '你',
      best(mine),
      0,
      'A 胜'
    )}</div>`
  }
  const stake =
    step === 1
      ? `<div class="stakes">${[0, 1, 2, 3, 4]
          .map((i) => `<span style="--offset:${2 - i}">${avatar(i)}<b>20</b></span>`)
          .join('')}</div>`
      : ''
  const down = card('?') + card('?')
  const hand = mine
    .map((c, i) => card(c, !step ? 'deal' : i && (paired || step > 2) ? 'paired' : ''))
    .join('')
  return `${row('对手', down, 4, hasBet ? '下注 40' : step >= 5 ? '过牌' : '底牌保密')}
    ${potLine}<div class="demo-board">${stake || middle}</div>
    ${row(
      '你',
      choice === 'fold' ? `<span class="discard">${down}</span>` : hand,
      0,
      choice === 'fold'
        ? '已弃牌'
        : amount === 80
        ? '加注至 80'
        : step === 4
        ? '跟注 40'
        : step === 3
        ? '轮到你'
        : paired || step >= 5
        ? '一对 Q'
        : '你的底牌'
    )}`
}

export function guidePage(step, choice, inRoom) {
  const branch = outcomes[choice]
  const scene = { ...scenes[step], ...branch }
  const paired = step === 2 && choice === 'Qh'
  if (paired) {
    scene.title = '找到了！两张 Q 就是一对'
    scene.text =
      '你的黑桃 Q 和桌上的红桃 Q 点数一样，合起来叫<b>一对</b>。如果对手没有凑出任何牌型，只能比单张大小（高牌），你的一对就能赢。'
    scene.caption = '黑桃 Q + 红桃 Q = 一对 Q'
  } else if (step === 2 && choice) {
    scene.caption = `这是 ${choice[0]}，再找找左上角写着 Q 的牌`
  }
  const replay = `<button class="plain" data-do="learn">${icon('reload', 16)}重播</button>`
  const previous = step ? button('上一步', step - 1, 'secondary') : ''
  let actions
  if (branch) actions = button('换个选择', 3)
  else if (step === 3)
    actions = ['弃牌', '跟注 40', '加注至 80']
      .map(
        (v, i) =>
          `<button class="${
            i === 1 ? 'primary' : 'secondary'
          }" data-do="tryMove" data-index="${i}">${v}</button>`
      )
      .join('')
  else if (step === 2 && !paired)
    actions = `<button class="secondary" data-do="pick" data-index="0">看答案</button>`
  else if (step === 7)
    actions = inRoom
      ? '<button class="primary" data-do="quiz">分课练习</button>'
      : '<button class="primary" data-do="practice">开始新的翻牌练习</button>'
  else actions = button((paired ? '看看怎么下注' : scene.next) + icon('right', 15), step + 1)
  return `<div class="walkthrough">
    <div class="guide-nav"><b>动画带练</b><button data-do="quiz">分课练习</button><button data-do="ranking">牌型速查</button></div>
    <div class="demo-meta"><span>第 ${step + 1} / ${
    scenes.length
  } 步</span><div class="demo-progress">${scenes
    .map((_, i) => `<i class="${i <= step ? 'lit' : ''}"></i>`)
    .join('')}</div>${replay}</div>
    <div class="demo-felt">${picture(step, choice, scene)}<div class="demo-caption" role="status">${
    scene.caption
  }</div></div>
    <div class="demo-copy"><h3 tabindex="-1" aria-describedby="explanation">${
      scene.title
    }</h3><p id="explanation">${scene.text}</p></div>
    <div class="demo-actions">${step === 3 && !branch ? '' : previous}${actions}</div>
    <div class="demo-foot">${
      step === 3 && !branch ? button('上一步', 2, 'plain') : step ? button('从头看', 0, 'plain') : ''
    }
    <button class="plain" data-do="close">回到牌桌 ${icon('right', 14)}</button></div>
  </div>`
}

export function pickCard(i) {
  return shared[i]
}
