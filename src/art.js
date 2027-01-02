// Original, scalable table artwork. Each portrait uses a mirrored half for fur, ears and eyes.
const paths = {
  cards:
    'M7 5H4a2 2 0 0 0-2 2l2 13a2 2 0 0 0 2 2l8-1 M9 4l10-1a2 2 0 0 1 2 2l1 11a2 2 0 0 1-2 2l-10 1a2 2 0 0 1-2-2L7 6a2 2 0 0 1 2-2Z M15 7l-2.5 4 3.2 3 2.3-4Z',
  users:
    'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M8.5 3a4 4 0 1 0 .01 8.01A4 4 0 0 0 8.5 3M16 4a3.5 3.5 0 0 1 0 7m1 3q5 1 5 6',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  cpu: 'M8 3V1m8 2V1M8 23v-2m8 2v-2M3 8H1m2 8H1m22-8h-2m2 8h-2M6 4h12q2 0 2 2v12q0 2-2 2H6q-2 0-2-2V6q0-2 2-2M9 9h6v6H9Z',
  settings:
    'M10 2h4l.7 2.6 2.1 1.2 2.6-.7 2 3.5-1.9 1.9v3l1.9 1.9-2 3.5-2.6-.7-2.1 1.2L14 22h-4l-.7-2.6-2.1-1.2-2.6.7-2-3.5 1.9-1.9v-3L2.6 8.6l2-3.5 2.6.7 2.1-1.2ZM12 8.5a3.5 3.5 0 1 0 .01 7.01A3.5 3.5 0 0 0 12 8.5Z',
  down: 'm6 9 6 6 6-6',
  right: 'm9 6 6 6-6 6',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  bulb: 'M8 16c0-3-3-3-3-8a7 7 0 0 1 14 0c0 5-3 5-3 8ZM9 20h6m-5 3h4m-2-7v-5l-2-2m2 2 2-2',
  chip: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0m4 0a6 6 0 1 0 12 0 6 6 0 1 0-12 0m10 0 M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3',
  reload: 'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  copy: 'M10 8h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2M4 16H3V3h12v1',
  check: 'm4 12 5 5L20 6',
  list: 'M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1',
  raise: 'm5 12 7-7 7 7m-14 7 7-7 7 7',
  play: 'M6 4v16l14-8Z',
  bot: 'M7 7h10q4 0 4 4v6q0 3-3 3H6q-3 0-3-3v-6q0-4 4-4ZM12 7V3m-2 0h4M8 12v2m8-2v2M1 13v2m22-2v2',
  swap: 'M3 7h18l-4-4M21 17H3l4 4',
  trophy: 'M6 3h12v5c0 11-12 11-12 0ZM6 5H2q0 7 5 7M18 5h4q0 7-5 7m-5 4v5m-5 0h10',
  info: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0m10-2v7m0-11v.4',
  spark: 'M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9Zm9-3v6m-3-3h6',
  exit: 'M10 4H3v16h7m-1-8h13l-5-5m5 5-5 5',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2',
  dice: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
  trash: 'M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 11v6m4-6v6',
  volume: 'M11 5 6 9H2v6h4l5 4V5Zm4.5 3.5a5 5 0 0 1 0 7m3-10a9 9 0 0 1 0 13',
  mute: 'M11 5 6 9H2v6h4l5 4V5Zm11 4-6 6m0-6 6 6',
}
export const icon = (name, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`

const colors = [
  ['#937af9', '#40348a', '#293048', '#656286', '#f2f0ff'], // night cat
  ['#ffbd69', '#b63b34', '#c54520', '#f87e29', '#fff2ca'], // fox
  ['#6bbcec', '#234276', '#384561', '#8996b3', '#ecf7ff'], // raccoon
  ['#8ce2cf', '#156966', '#25243a', '#fcf8ed', '#fffefa'], // panda
  ['#ff96b4', '#9d345a', '#bb6322', '#ffb438', '#fff1d1'], // tiger
  ['#6c94f6', '#293076', '#30405b', '#697da5', '#fbfdff'], // husky
]
export const names = ['我', '小橘', '阿洛', '团子', '虎仔', '阿奇']
const mirror = (path) => path + '<g transform="translate(100 0) scale(-1 1)">' + path + '</g>'
export function avatar(index = 0) {
  const i = colors[index] ? Number(index) : 0
  const [bg, shade, dark, mid, light] = colors[i]
  const round = [2, 3, 4].includes(i)
  const path = (d, fill, stroke = 'none', w = 2) =>
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`
  const ears = round
    ? `<circle cx="24" cy="28" r="16" fill="${dark}" stroke="#201934" stroke-width="3"/><circle cx="24" cy="28" r="9" fill="${
        i === 3 ? '#403850' : '#743d40'
      }"/>`
    : path('M15 48Q6 25 12 9Q27 10 40 27', dark, '#201934', 3) +
      path('M18 39Q13 26 16 16L32 29Z', i === 1 ? '#501f29' : '#ed9397')
  const fur = [
    path('M50 26L25 34 38 34 18 52 36 48 50 69', dark) + path('M32 39L20 42 27 35', '#a1a1d2'),
    path('M50 74Q27 44 12 53L16 64 8 62Q20 83 50 84', light) + path('M22 36L36 29 32 38', '#ffa64c'),
    path('M50 65L37 38Q16 41 11 59L20 58 15 63Q30 78 50 78', light) +
      path('M50 57Q37 30 10 55L17 56 13 61Q32 72 50 62', dark),
    path('M43 55C44 40 32 36 23 46C8 64 32 71 43 55', dark),
    path('M12 52L27 58 14 58 26 66 15 64M40 21L45 36 34 25M48 21L50 39 53 21', '#502837') +
      path('M34 45Q24 47 22 52L34 49', light),
    path('M50 68L42 39 26 34 12 53 26 50 18 60Q18 73 50 85', light) + path('M12 47L39 52 23 40', dark),
  ][i]
  const eye = `<ellipse cx="33" cy="53" rx="5.6" ry="6.8" fill="#161326"/><circle cx="34.5" cy="51" r="2.1" fill="white"/>`
  const brow = [1, 4, 5].includes(i)
    ? path('M26 43L38 48', 'none', '#301c2a', 3)
    : path('M26 42Q30 39 34 41', 'none', i === 3 ? '#443846' : light, 2.5)
  return `<svg class="avatar" role="img" aria-label="${
    names[i]
  }头像" viewBox="0 0 100 100" style="background:linear-gradient(145deg,${bg},${shade})">
    <path fill="${dark}" d="M8 106Q15 76 50 71Q85 76 92 106"/>
    <path fill="${light}" d="M28 76H72L50 105Z"/>
    ${mirror(ears)}
    ${path(
      'M50 21Q15 20 13 49L8 60 15 59 12 68Q27 85 50 84Q73 85 88 68L85 59 92 60 87 49Q85 20 50 21Z',
      mid,
      '#201934',
      3
    )}
    ${mirror(fur + brow + eye)}
    ${i === 0 ? path('M44 30L50 21 56 30 50 39', '#e5d2ff') : ''}
    ${mirror(
      `<ellipse cx="42" cy="67" rx="13" ry="10" fill="${light}"/>` +
        path('M50 65Q47 73 42 69', 'none', '#322039', 2)
    )}
    ${path('M43 61Q50 58 57 61Q58 65 50 68Q42 65 43 61', '#231829')}
    ${i === 0 ? mirror(path('M25 62L13 60M26 67L15 69', 'none', '#ede4ff', 2)) : ''}
  </svg>`
}

const suits = {
  s: 'M50 2C44 16 5 34 5 57a23 23 0 0 0 42 13q-2 19-15 26h36Q55 89 53 70a23 23 0 0 0 42-13C95 34 56 16 50 2',
  h: 'M50 96C44 82 3 58 3 30C3 2 37-6 50 22C63-6 97 2 97 30C97 58 56 82 50 96',
  d: 'M50 1Q68 30 90 50Q68 70 50 99Q32 70 10 50Q32 30 50 1',
  c: 'M50 4a24 24 0 0 1 17 41a24 24 0 1 1-13 27q0 14 14 24H32q14-10 14-24A24 24 0 1 1 33 45A24 24 0 0 1 50 4',
}
export function card(code, cls = '') {
  if (!code) return `<span class="playing empty ${cls}"></span>`
  if (code === '?') return `<span class="playing back ${cls}"><i></i></span>`
  const [r, s] = code
  const symbol = `<svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true"><path d="${suits[s]}"/></svg>`
  const value = r === 'T' ? '10' : r
  return `<span class="playing face ${'dh'.includes(s) ? 'red' : ''} ${cls}" role="img" aria-label="${
    { h: '红桃', d: '方块', c: '梅花', s: '黑桃' }[s]
  }${value}"><b>${value}</b>${symbol}${symbol}</span>`
}

export function chips() {
  return (
    '<span class="chips" aria-hidden="true">' +
    [3, 5, 2].map((n) => '<i>' + '<b></b>'.repeat(n) + '</i>').join('') +
    '</span>'
  )
}
