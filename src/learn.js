import { card } from './art.js'
import { ranking } from './table.js'

export const lessons = [
  {
    title: '两张底牌，五张公共牌',
    body: '从庄家左手边开始，每人发一张，顺时针发两圈。你收到的两张底牌只有自己能看。摊牌时，从底牌和五张公共牌里选出最强的五张，可以用两张、一张，甚至零张底牌。',
    board: 'Qh 8s 4c',
    pocket: 'As Qs',
    question: '你的黑桃 Q 能和桌上的红桃 Q 凑成一对吗？',
    choices: ['不能，花色不同', '能，点数相同就行'],
    answer: 1,
    why: '一对只看点数。两张 Q 来自哪里、是什么花色都没关系。比如手上有两张 8，也是一对。',
  },
  {
    title: '一手牌的四轮行动',
    body: '先看底牌，决定要不要继续。之后依次发三张翻牌、一张转牌和一张河牌。开启烧牌时，每轮发公共牌前，先把牌堆最上面的一张盖着放进废牌堆。它不会参与比牌。只剩一个人时，这个人直接赢。',
    board: 'Qh 8s 4c',
    pocket: 'As Qs',
    question: '翻牌前下注完成，桌面一次发出三张公共牌。下一张叫什么？',
    choices: ['转牌', '河牌', '大盲'],
    answer: 0,
    why: '翻牌发三张，转牌发第四张，河牌发第五张。每次发牌后均有一轮行动。其他人都弃牌时会直接结束。',
  },
  {
    title: '过牌、跟注与加注',
    body: '过牌是先不出筹码，保留手里的牌。有人下注后，想继续就得跟到对方的数额，或者放更多，叫加注。如果不想再出筹码，可以弃牌，退出这一手。',
    question: '你已下大盲 20，对手加注至 60。你还要补多少才能跟注？',
    choices: ['20', '40', '60'],
    answer: 1,
    why: '这轮已经放的 20 也算在内。对手放了 60，你只差 60 − 20 = 40。进入下一轮后，重新从 0 算。',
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
  return `<div class="guide-nav"><button data-do="learn">动画带练</button><b>分课练习</b><button data-do="ranking">牌型速查</button></div>
    <div class="learn-top">入门课程 · 已完成 ${progress.length} / ${lessons.length}</div>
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
  '<p>越靠上越强。先比牌型，再比点数。点数从大到小是 A、K、Q、J、10 到 2。花色不分大小。A 也能和 2、3、4、5 连成顺子。</p>' +
  ranking(true) +
  '<button class="secondary full" data-do="backToCourse">返回课程</button>'
