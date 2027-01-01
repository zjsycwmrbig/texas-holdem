import { card, icon } from './art.js'
import { ranking } from './table.js'

export const lessons = [
  {
    title: '两张底牌，五张公共牌',
    body: '你会收到两张只有自己能看的底牌。桌面会陆续出现五张大家共用的公共牌。摊牌时，从这七张牌中选出最强的五张，可以用两张、一张，甚至零张底牌。',
    board: 'As Ks Qs Js Ts',
    pocket: '2h 4c',
    question: '公共牌已经是皇家同花顺。你可以只用公共牌吗？',
    choices: ['不行，至少要用一张底牌', '可以，所有留到摊牌的人平分'],
    answer: 1,
    why: '五张公共牌就是最好的组合。花色不分高低，同样的五张牌不会再比第六张。',
  },
  {
    title: '一手牌的四轮行动',
    body: 'D 是庄家位置，每手顺时针移动。多人桌上，左边两位依次下小盲和大盲。翻牌前从大盲左边开始，之后从庄家左边第一位仍能行动的人开始。单挑时庄家下小盲，翻牌前先行动。',
    board: 'Qh 8s 4c',
    pocket: 'As Qs',
    question: '翻牌前下注完成，桌面一次发出三张公共牌。下一张叫什么？',
    choices: ['转牌', '河牌', '大盲'],
    answer: 0,
    why: '翻牌发三张，转牌发第四张，河牌发第五张。每次发牌后均有一轮行动。其他人都弃牌时会直接结束。',
  },
  {
    title: '过牌、跟注与加注',
    body: '无人下注时，可以过牌或主动下注。有人下注后，可以弃牌、跟到同样的数额或加注。加注按钮上的数字表示本轮投入的总额。常规最小加注幅度等于上一笔完整的加注幅度。',
    question: '你已下大盲 20，对手加注至 60。你还要补多少才能跟注？',
    choices: ['20', '40', '60'],
    answer: 1,
    why: '60 减去本轮已投入的 20 等于 40。若想再加注，常规最小总额是 60 加 40，即 100。',
  },
  {
    title: '认牌型与踢脚牌',
    body: '先比牌型，再比较组成牌型的点数，最后看五张中剩余的高牌，也叫踢脚牌。A 最大，在 A、2、3、4、5 的顺子里也可以当作 1。',
    board: 'Qh 8s 4c 6d 2s',
    pocket: 'As Qs',
    question: '对方的底牌是 K♦ Q♣。双方都是一对 Q，谁赢？',
    choices: ['对方', '平分', '我'],
    answer: 2,
    why: '你的五张是 Q、Q、A、8、6，对方是 Q、Q、K、8、6。A 比 K 大，你的踢脚牌胜出。',
  },
  {
    title: '全下、边池与组队',
    body: '全下是投入全部剩余筹码。筹码少时，只能争夺自己投入所覆盖的底池。超过这部分的筹码组成边池，多出的无人跟注部分会退回。组队时也独立出牌，队分是成员累计净胜之和。',
    question: '甲全下 50，乙和丙各投入 100，三人都摊牌。甲最多能拿回多少？',
    choices: ['150', '200', '250'],
    answer: 0,
    why: '主池是 50 × 3，甲最多拿回 150。剩余的 100 是乙、丙之间的边池。',
  },
]

export function lessonPage(index, progress, chosen) {
  const item = lessons[index]
  const solved = chosen === item.answer
  const cards = (s) =>
    s
      .split(' ')
      .map((c) => card(c))
      .join('')
  return `<div class="learn-top">入门课程 · 已完成 ${progress.length} / ${
    lessons.length
  }<button class="plain" data-do="ranking">牌型速查 ${icon('right', 14)}</button></div>
    <div class="steps">${lessons
      .map(
        (l, i) =>
          `<button class="${i === index ? 'on' : ''} ${
            progress.includes(i) ? 'done' : ''
          }" data-do="lesson" data-index="${i}" title="${l.title}">${i + 1}</button>`
      )
      .join('')}</div>
    <h3>${item.title}</h3><p>${item.body}</p>
    ${
      item.board
        ? `<div class="example"><div>公共牌<div>${cards(item.board)}</div></div><div>你的底牌<div>${cards(
            item.pocket
          )}</div></div></div>`
        : ''
    }
    <div class="quiz"><strong>${item.question}</strong>
      ${item.choices
        .map(
          (c, i) =>
            `<button class="${
              i === chosen ? (solved ? 'correct' : 'incorrect') : ''
            }" data-do="answer" data-index="${i}">${'ABC'[i]}　${c}</button>`
        )
        .join('')}
      ${chosen != null ? `<p aria-live="polite">${solved ? '答对了！' : '再试试。'}${item.why}</p>` : ''}
    </div>
    <div class="dialog-actions">${
      index ? `<button class="secondary" data-do="lesson" data-index="${index - 1}">上一课</button>` : ''
    }
      ${
        index < lessons.length - 1
          ? `<button class="primary" data-do="lesson" data-index="${index + 1}">下一课</button>`
          : '<button class="primary" data-do="practice">进入翻牌练习</button>'
      }
    </div>`
}

export const rankPage = () =>
  '<p>从强到弱排列。点数相同的情况下，四种花色平等。</p>' +
  ranking() +
  '<button class="secondary full" data-do="learn">返回课程</button>'
