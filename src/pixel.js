// Deterministic 16x16 crisp SVG pixel portraits keyed by character name.
// Zero DOM dependencies; safe to import in Node tests.

const escapeAttr = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  )

// Compact spec helper: [bg, skin, hair, eyes, outfit, accent, style, accStr]
const S = (bg, skin, hair, eyes, outfit, accent, style = 'short', acc = '') => ({
  bg,
  skin,
  hair,
  eyes,
  outfit,
  accent,
  style,
  acc: acc ? acc.split(',').filter(Boolean) : [],
})

const W1 = '#f4cfb0'
const W2 = '#eac09d'
const W3 = '#d9a47e'
const W4 = '#fde2cb'
const B1 = '#1f2336'
const B2 = '#2c2538'

export const CHARACTER_SPECS = {
  // —— 普通日常 (16) ——
  小橘: S('#4a2d24', W1, '#e87e2c', '#3c2518', '#f59e0b', '#ffe29a', 'short', 'cat,blush'),
  阿洛: S('#1e324a', W1, '#3b5b92', '#1d3a5f', '#4ea1d3', '#e2f1ff', 'messy', 'bandana'),
  团子: S('#3b2d47', W4, '#f5f0e8', '#2f2438', '#ff9db8', '#ffd8e4', 'bob', 'bear,blush'),
  虎仔: S('#472c1a', W2, '#d97706', '#2c1808', '#f59e0b', '#2b1b12', 'spiky', 'tiger'),
  阿奇: S('#1f3b3b', W1, '#334155', '#1e293b', '#2dd4bf', '#ccfbf1', 'short', 'glasses'),
  林川: S('#1e352d', W1, '#2d3748', '#1f3a32', '#38a169', '#c6f6d5', 'short', 'scarf'),
  苏晴: S('#4a2538', W4, '#5c3a2e', '#4c2638', '#ec4899', '#fbcfe8', 'long', 'ribbon,blush'),
  星河: S('#1e1d4a', W4, '#6d5ce7', '#a5b4fc', '#312e81', '#fde047', 'messy', 'earring'),
  阿泽: S('#232c45', W2, '#1e293b', '#334155', '#64748b', '#93c5fd', 'spiky', ''),
  可乐: S('#4a1f24', W1, '#4a2511', '#2c150c', '#dc2626', '#fef2f2', 'short', 'cap'),
  糯米: S('#3f3548', W4, '#f3ede4', '#5c4b66', '#c4b5fd', '#fde68a', 'twin', 'blush'),
  晚风: S('#1b3344', W4, '#475569', '#38bdf8', '#334155', '#bae6fd', 'ponytail', 'scarf'),
  七月: S('#23384a', W4, '#f59e0b', '#0ea5e9', '#fef08a', '#f97316', 'bob', 'ribbon'),
  青柠: S('#1d3d28', W4, '#65a30d', '#365314', '#a3e635', '#fef9c3', 'twin', 'blush'),
  夜猫子: S('#1a1b33', W1, '#312e81', '#facc15', '#1e1b4b', '#a78bfa', 'messy', 'cat'),
  桃子: S('#4d2436', W4, '#f472b6', '#831843', '#fbcfe8', '#86efac', 'bun', 'blush,ribbon'),

  // —— 咒术回战 (15) ——
  五条悟: S('#1c2a4d', W4, '#f1f5f9', '#38bdf8', '#141726', '#0f172a', 'spiky', 'blindfold'),
  虎杖悠仁: S('#47202b', W1, '#f47288', '#6b4028', '#1f2338', '#e11d48', 'spiky', 'scar'),
  伏黑惠: S('#142336', W4, '#111827', '#1e3a5f', '#1e293b', '#38bdf8', 'spiky', ''),
  钉崎野蔷薇: S('#47241e', W1, '#b45328', '#6b3820', '#1f2338', '#d97706', 'bob', 'blush'),
  两面宿傩: S('#4a1019', W2, '#e8798a', '#dc2626', '#f8fafc', '#18181b', 'spiky', 'marks'),
  夏油杰: S('#261d38', W1, '#111827', '#3f3f46', '#18181b', '#eab308', 'bun', 'earring'),
  七海建人: S('#3b3322', W2, '#d4a84f', '#3f3f46', '#cbb892', '#16a34a', 'short', 'glasses'),
  乙骨忧太: S('#1d283a', W4, '#111827', '#1e293b', '#f8fafc', '#1e293b', 'messy', ''),
  禅院真希: S('#1a3329', W2, '#1f4d3a', '#4d3b1c', '#181826', '#dc2626', 'ponytail', 'glasses'),
  狗卷棘: S('#282542', W4, '#cbd5e1', '#6366f1', '#1e1b33', '#4c1d95', 'short', 'mask'),
  熊猫: S('#2a3629', '#f8fafc', '#111827', '#111827', '#18181b', '#e2e8f0', 'bald', 'panda'),
  东堂葵: S('#3a241b', W3, '#18181b', '#27272a', '#d6c6a5', '#7c2d12', 'bun', 'scar'),
  伏黑甚尔: S('#172121', W2, '#0f172a', '#166534', '#18181b', '#475569', 'messy', 'scar'),
  胀相: S('#3a1426', W4, '#18181b', '#991b1b', '#450a0a', '#fca5a5', 'twin', 'marks'),
  日车宽见: S('#1e222e', W1, '#1e293b', '#334155', '#111827', '#d97706', 'short', 'tie'),

  // —— 火影忍者 (15) ——
  漩涡鸣人: S('#4d2914', W1, '#facc15', '#2563eb', '#f97316', '#38bdf8', 'spiky', 'headband,whiskers'),
  宇智波佐助: S('#161e3d', W4, '#111827', '#dc2626', '#1e3a8a', '#e2e8f0', 'spiky', ''),
  春野樱: S('#4a2135', W4, '#f472b6', '#22c55e', '#be123c', '#fda4af', 'bob', 'headband,blush'),
  旗木卡卡西: S('#1d2a33', W1, '#cbd5e1', '#1e293b', '#334155', '#4d7c0f', 'spiky', 'headband,mask,scar'),
  宇智波鼬: S('#2e0f17', W4, '#111827', '#dc2626', '#111827', '#e11d48', 'ponytail', 'headband'),
  波风水门: S('#1b334f', W1, '#fde047', '#38bdf8', '#f8fafc', '#dc2626', 'spiky', 'headband'),
  自来也: S('#451c1c', W1, '#e2e8f0', '#27272a', '#991b1b', '#15803d', 'spiky', 'marks,headband'),
  纲手: S('#243b24', W4, '#facc15', '#78350f', '#15803d', '#93c5fd', 'twin', 'ribbon'),
  我爱罗: S('#3b1717', W4, '#b91c1c', '#14b8a6', '#7f1d1d', '#e5e7eb', 'short', 'marks'),
  日向雏田: S('#231d42', W4, '#1e1b4b', '#e2e8f0', '#a78bfa', '#ede9fe', 'bob', 'blush'),
  奈良鹿丸: S('#1c3322', W2, '#18181b', '#27272a', '#3f6212', '#d4d4d8', 'ponytail', 'headband'),
  迈特凯: S('#163820', W2, '#111827', '#18181b', '#16a34a', '#f97316', 'bowl', 'headband'),
  宇智波斑: S('#3b1218', W4, '#0f172a', '#ef4444', '#7f1d1d', '#cbd5e1', 'long', ''),
  佩恩: S('#331f16', W1, '#f97316', '#c084fc', '#111827', '#ef4444', 'spiky', 'marks,headband'),
  大蛇丸: S('#261438', '#f1f5f9', '#111827', '#facc15', '#f5f0e1', '#7e22ce', 'long', 'marks'),

  // —— 海贼王 (15) ——
  路飞: S('#4a1919', W1, '#111827', '#18181b', '#dc2626', '#facc15', 'short', 'strawhat,scar'),
  索隆: S('#143822', W1, '#16a34a', '#18181b', '#166534', '#facc15', 'spiky', 'scar,earring'),
  娜美: S('#4a2d14', W4, '#f97316', '#78350f', '#38bdf8', '#fde047', 'long', 'blush'),
  山治: S('#1a243d', W1, '#facc15', '#1e293b', '#111827', '#60a5fa', 'messy', 'cig'),
  乔巴: S('#4d2431', '#a16207', '#78350f', '#18181b', '#ec4899', '#93c5fd', 'bald', 'reindeer,hat'),
  罗宾: S('#2b1c40', W4, '#111827', '#1e3a8a', '#7e22ce', '#f472b6', 'long', 'glasses'),
  艾斯: S('#4a2114', W1, '#18181b', '#27272a', '#292524', '#f97316', 'messy', 'hat,marks'),
  红发香克斯: S('#3f151b', W1, '#b91c1c', '#27272a', '#18181b', '#f8fafc', 'messy', 'scar,beard'),
  特拉法尔加罗: S('#1a2c33', W1, '#111827', '#1e293b', '#facc15', '#111827', 'short', 'hat,beard'),
  汉库克: S('#421629', W4, '#111827', '#1e3a8a', '#be123c', '#facc15', 'long', 'earring'),
  萨博: S('#172a40', W1, '#eab308', '#1e3a8a', '#1e3a8a', '#38bdf8', 'messy', 'hat,scar'),
  乌索普: S('#3d2c14', W3, '#111827', '#18181b', '#65a30d', '#facc15', 'afro', 'bandana,goggles'),
  布鲁克: S('#1e1d2b', '#f8fafc', '#111827', '#111827', '#1e1b4b', '#facc15', 'afro', 'skull,hat'),
  甚平: S('#142d47', '#38bdf8', '#1e293b', '#111827', '#f97316', '#facc15', 'bun', 'beard,scar'),
  白胡子: S('#292018', W2, '#e2e8f0', '#27272a', '#f8fafc', '#18181b', 'bald', 'bandana,mustache'),

  // —— 鬼灭之刃 (12) ——
  灶门炭治郎: S('#16382f', W1, '#7f1d1d', '#991b1b', '#15803d', '#111827', 'spiky', 'scar,earring'),
  灶门祢豆子: S('#4a1f2d', W4, '#18181b', '#f472b6', '#f9a8d4', '#22c55e', 'long', 'bamboo,ribbon'),
  我妻善逸: S('#4a3412', W4, '#facc15', '#b45309', '#f59e0b', '#fef08a', 'short', ''),
  嘴平伊之助: S('#1d2e3d', '#9ca3af', '#475569', '#38bdf8', '#78350f', '#f472b6', 'bald', 'boarmask'),
  富冈义勇: S('#162b42', W4, '#111827', '#1d4ed8', '#991b1b', '#15803d', 'ponytail', ''),
  炼狱杏寿郎: S('#4d1c10', W1, '#facc15', '#ef4444', '#f8fafc', '#f97316', 'spiky', ''),
  蝴蝶忍: S('#2d1b4a', W4, '#1e1b4b', '#a855f7', '#f8fafc', '#c084fc', 'bun', 'ribbon'),
  宇髓天元: S('#2d2240', W2, '#f1f5f9', '#be123c', '#1e293b', '#facc15', 'spiky', 'headband,marks'),
  时透无一郎: S('#183636', W4, '#1e293b', '#2dd4bf', '#111827', '#67e8f9', 'long', ''),
  甘露寺蜜璃: S('#4a2138', W4, '#f472b6', '#22c55e', '#f8fafc', '#86efac', 'twin', 'blush'),
  不死川实弥: S('#1c3329', W1, '#f8fafc', '#4b5563', '#f8fafc', '#16a34a', 'spiky', 'scar'),
  伊黑小芭内: S('#1a2233', W4, '#111827', '#facc15', '#f8fafc', '#111827', 'short', 'mask'),

  // —— 死神 (12) ——
  黑崎一护: S('#472014', W1, '#f97316', '#78350f', '#111827', '#ef4444', 'spiky', ''),
  朽木露琪亚: S('#1c1e38', W4, '#111827', '#4c1d95', '#18181b', '#e2e8f0', 'short', ''),
  朽木白哉: S('#2e1b33', W4, '#0f172a', '#475569', '#111827', '#f1f5f9', 'long', 'scarf'),
  日番谷冬狮郎: S('#183347', W4, '#f8fafc', '#2dd4bf', '#111827', '#22c55e', 'spiky', ''),
  更木剑八: S('#332418', W2, '#111827', '#27272a', '#18181b', '#facc15', 'spiky', 'eyepatch,scar'),
  浦原喜助: S('#193828', W1, '#eab308', '#334155', '#14532d', '#f8fafc', 'messy', 'hat'),
  蓝染惣右介: S('#231d3d', W4, '#451a03', '#78350f', '#f8fafc', '#1e293b', 'short', 'glasses'),
  四枫院夜一: S('#3b1f47', W3, '#6b21a8', '#facc15', '#f97316', '#18181b', 'ponytail', ''),
  井上织姬: S('#4a2d18', W4, '#ea580c', '#7c2d12', '#f8fafc', '#38bdf8', 'long', 'ribbon,blush'),
  石田雨龙: S('#192c47', W4, '#1e3a8a', '#2563eb', '#f8fafc', '#38bdf8', 'short', 'glasses'),
  市丸银: S('#272b3b', W4, '#cbd5e1', '#38bdf8', '#f8fafc', '#18181b', 'short', ''),
  乌尔奇奥拉: S('#152624', '#f1f5f9', '#0f172a', '#22c55e', '#f8fafc', '#111827', 'messy', 'horns,marks'),

  // —— 进击的巨人 (12) ——
  艾伦: S('#2e2618', W1, '#451a03', '#16a34a', '#57534e', '#15803d', 'messy', ''),
  三笠: S('#3b1a1e', W4, '#111827', '#334155', '#57534e', '#dc2626', 'bob', 'scarf'),
  阿尔敏: S('#263042', W4, '#fde047', '#38bdf8', '#78350f', '#15803d', 'bob', ''),
  利威尔: S('#1b242c', W4, '#111827', '#334155', '#15803d', '#f8fafc', 'short', 'scarf'),
  埃尔文: S('#2d291c', W1, '#eab308', '#38bdf8', '#57534e', '#16a34a', 'short', ''),
  韩吉: S('#2c241e', W1, '#5c3a21', '#451a03', '#57534e', '#f8fafc', 'ponytail', 'glasses'),
  让: S('#332b20', W1, '#a16207', '#451a03', '#78350f', '#d6d3d1', 'short', ''),
  莎夏: S('#3b281c', W1, '#78350f', '#451a03', '#57534e', '#b45309', 'ponytail', 'blush'),
  莱纳: S('#2e2d24', W2, '#facc15', '#78350f', '#78350f', '#f8fafc', 'short', ''),
  希斯特利亚: S('#38301c', W4, '#fef08a', '#38bdf8', '#f8fafc', '#3b82f6', 'long', 'ribbon'),
  吉克: S('#2d2c24', W2, '#d4a359', '#451a03', '#57534e', '#facc15', 'short', 'glasses,beard'),
  阿尼: S('#242b38', W4, '#fde68a', '#60a5fa', '#e5e7eb', '#334155', 'bun', ''),

  // —— 名侦探柯南 (12) ——
  江户川柯南: S('#1a2b4d', W4, '#1e293b', '#2563eb', '#1d4ed8', '#ef4444', 'short', 'glasses,bowtie'),
  工藤新一: S('#1c3354', W1, '#111827', '#1e40af', '#1e3a8a', '#f8fafc', 'short', 'tie'),
  毛利兰: S('#3b223b', W4, '#1e293b', '#4338ca', '#1e3a8a', '#eab308', 'long', 'blush'),
  灰原哀: S('#33223b', W4, '#9a4e32', '#0d9488', '#f8fafc', '#64748b', 'bob', ''),
  怪盗基德: S('#1b2a4a', W4, '#1e293b', '#38bdf8', '#f8fafc', '#2563eb', 'short', 'hat,glasses'),
  赤井秀一: S('#1c222e', W4, '#111827', '#15803d', '#18181b', '#e2e8f0', 'short', 'cap'),
  安室透: S('#332918', W3, '#fde047', '#3b82f6', '#e5e7eb', '#f59e0b', 'messy', ''),
  服部平次: S('#1e3326', W3, '#111827', '#166534', '#f8fafc', '#1e293b', 'short', 'cap'),
  毛利小五郎: S('#262836', W2, '#1e293b', '#334155', '#475569', '#dc2626', 'short', 'mustache,tie'),
  贝尔摩德: S('#382033', W4, '#fde68a', '#22c55e', '#18181b', '#be123c', 'long', 'earring'),
  琴酒: S('#141624', W4, '#cbd5e1', '#15803d', '#0f172a', '#475569', 'long', 'hat'),
  阿笠博士: S('#2f2a22', W2, '#cbd5e1', '#334155', '#f8fafc', '#d97706', 'bald', 'glasses,mustache'),

  // —— 三国演义 (14) ——
  诸葛亮: S('#1b3333', W4, '#111827', '#1e293b', '#e2e8f0', '#38bdf8', 'bun', 'hat,beard'),
  赵云: S('#1a2e47', W1, '#111827', '#334155', '#e2e8f0', '#38bdf8', 'ponytail', 'crown'),
  关羽: S('#143822', '#dc6b6b', '#111827', '#18181b', '#15803d', '#facc15', 'bun', 'bandana,beard'),
  张飞: S('#331c18', W3, '#111827', '#18181b', '#27272a', '#dc2626', 'spiky', 'beard'),
  曹操: S('#1d2038', W2, '#18181b', '#1e293b', '#1e3a8a', '#facc15', 'bun', 'crown,beard'),
  周瑜: S('#3b171b', W4, '#111827', '#7f1d1d', '#b91c1c', '#facc15', 'ponytail', 'crown'),
  吕布: S('#3d141b', W2, '#111827', '#dc2626', '#450a0a', '#facc15', 'ponytail', 'crown,horns'),
  司马懿: S('#261d38', W4, '#334155', '#4c1d95', '#312e81', '#cbd5e1', 'bun', 'beard'),
  貂蝉: S('#4a1f36', W4, '#111827', '#be123c', '#f472b6', '#fde047', 'bun', 'ribbon,blush'),
  孙权: S('#3b2016', W2, '#92400e', '#15803d', '#b91c1c', '#facc15', 'bun', 'crown,beard'),
  刘备: S('#193326', W1, '#18181b', '#334155', '#15803d', '#facc15', 'bun', 'crown,beard'),
  郭嘉: S('#1c2640', W4, '#1e293b', '#38bdf8', '#1e3a8a', '#93c5fd', 'ponytail', ''),
  小乔: S('#47202b', W4, '#5c3a21', '#be123c', '#fb7185', '#fef08a', 'twin', 'ribbon,blush'),
  夏侯惇: S('#1c2438', W2, '#111827', '#1e293b', '#1e3a8a', '#94a3b8', 'short', 'eyepatch,scar'),

  // —— 武侠江湖 (14) ——
  令狐冲: S('#1c2d42', W1, '#111827', '#1e293b', '#3b82f6', '#f8fafc', 'ponytail', 'bandana'),
  东方不败: S('#4a1024', W4, '#111827', '#dc2626', '#be123c', '#facc15', 'long', 'crown'),
  杨过: S('#212633', W1, '#111827', '#334155', '#334155', '#cbd5e1', 'messy', 'scar'),
  小龙女: S('#242c3b', W4, '#111827', '#334155', '#f8fafc', '#e2e8f0', 'long', 'ribbon'),
  乔峰: S('#382314', W3, '#18181b', '#27272a', '#92400e', '#facc15', 'messy', 'beard'),
  段誉: S('#1a3342', W4, '#111827', '#2563eb', '#e2e8f0', '#60a5fa', 'ponytail', 'crown'),
  郭靖: S('#2d251b', W2, '#18181b', '#27272a', '#78350f', '#d6c6a5', 'short', 'bandana'),
  黄蓉: S('#1b382e', W4, '#111827', '#15803d', '#34d399', '#fef08a', 'twin', 'ribbon,blush'),
  张无忌: S('#1d2e2b', W1, '#111827', '#1e293b', '#f8fafc', '#0f766e', 'ponytail', ''),
  赵敏: S('#3d1c24', W4, '#18181b', '#b91c1c', '#e11d48', '#facc15', 'bun', 'crown,blush'),
  陆小凤: S('#3b1824', W1, '#18181b', '#27272a', '#be123c', '#facc15', 'ponytail', 'mustache'),
  西门吹雪: S('#1e2430', W4, '#111827', '#94a3b8', '#f8fafc', '#334155', 'long', ''),
  李寻欢: S('#33261d', W1, '#27272a', '#451a03', '#f5f0e1', '#b45309', 'messy', 'scarf'),
  楚留香: S('#192c40', W1, '#111827', '#1d4ed8', '#f8fafc', '#2563eb', 'ponytail', ''),
}

const FALLBACK_BG = ['#28234a', '#1e334a', '#1d3b32', '#472536', '#452b1c', '#2c2542']
const FALLBACK_HAIR = ['#1e293b', '#451a03', '#b45309', '#6d28d9', '#be123c', '#0f766e', '#cbd5e1', '#eab308']
const FALLBACK_OUTFIT = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#6366f1', '#14b8a6', '#ef4444']
const FALLBACK_STYLES = ['short', 'spiky', 'messy', 'bob', 'ponytail', 'long', 'bun']
const FALLBACK_ACC = ['', '', 'glasses', 'scarf', 'bandana', 'earring', 'blush']

function hashName(name) {
  let h = 2166136261
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function specFor(name) {
  if (Object.hasOwn(CHARACTER_SPECS, name)) return CHARACTER_SPECS[name]
  const h = hashName(String(name || '玩家'))
  const skin = [W1, W2, W4, W3][h % 4]
  return {
    bg: FALLBACK_BG[(h >>> 3) % FALLBACK_BG.length],
    skin,
    hair: FALLBACK_HAIR[(h >>> 6) % FALLBACK_HAIR.length],
    eyes: B1,
    outfit: FALLBACK_OUTFIT[(h >>> 10) % FALLBACK_OUTFIT.length],
    accent: '#fde68a',
    style: FALLBACK_STYLES[(h >>> 14) % FALLBACK_STYLES.length],
    acc: [FALLBACK_ACC[(h >>> 18) % FALLBACK_ACC.length]].filter(Boolean),
  }
}

// 16x16 mutable pixel canvas.
function makeGrid() {
  return Array.from({ length: 16 }, () => Array(16).fill(''))
}
function px(g, x, y, c) {
  if (x >= 0 && x < 16 && y >= 0 && y < 16 && c) g[y][x] = c
}
function rect(g, x, y, w, h, c) {
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) px(g, x + dx, y + dy, c)
}
function rows(g, startY, lines, palette) {
  lines.forEach((line, dy) => {
    for (let x = 0; x < line.length; x++) {
      const ch = line[x]
      if (ch !== '.' && palette[ch]) px(g, x, startY + dy, palette[ch])
    }
  })
}

function drawBase(g, spec) {
  // Shoulders / outfit
  rect(g, 3, 13, 10, 3, spec.outfit)
  rect(g, 2, 14, 12, 2, spec.outfit)
  // Collar V accent
  px(g, 6, 13, spec.accent)
  px(g, 9, 13, spec.accent)
  px(g, 7, 14, spec.accent)
  px(g, 8, 14, spec.accent)
  // Neck
  rect(g, 6, 11, 4, 2, spec.skin)
  rect(g, 6, 11, 4, 1, shadeColor(spec.skin))
  // Ears
  rect(g, 3, 7, 1, 2, spec.skin)
  rect(g, 12, 7, 1, 2, spec.skin)
  // Face (centered cleanly for round avatar mask)
  rect(g, 4, 4, 8, 7, spec.skin)
  rect(g, 5, 11, 6, 1, spec.skin)
  // Eyes & mouth
  px(g, 6, 8, spec.eyes)
  px(g, 9, 8, spec.eyes)
  px(g, 5, 8, '#f8fafc')
  px(g, 10, 8, '#f8fafc')
  px(g, 7, 10, '#a06055')
  px(g, 8, 10, '#a06055')
}

function shadeColor(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex
  const n = parseInt(hex.slice(1), 16)
  const r = Math.max(0, ((n >> 16) & 255) - 24)
  const g = Math.max(0, ((n >> 8) & 255) - 24)
  const b = Math.max(0, (n & 255) - 20)
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)
}

function drawHair(g, spec) {
  const H = spec.hair
  const D = shadeColor(H)
  const p = { H, D }
  if (spec.style === 'bald') return
  if (spec.style === 'spiky') {
    rows(g, 1, [
      '...H..H...H.....',
      '..HH.HHH.HHH....',
      '..HHHHHHHHHH....',
      '..HHHDHHHHHH....',
      '..HH..H..HHH....',
      '...H......H.....',
    ], p)
    return
  }
  if (spec.style === 'short') {
    rows(g, 2, [
      '....HHHHHHHH....',
      '...HHHHHHHHHH...',
      '...HHHDHHHDHH...',
      '...HH..H...HH...',
      '...H........H...',
    ], p)
    return
  }
  if (spec.style === 'bowl') {
    rows(g, 2, [
      '....HHHHHHHH....',
      '...HHHHHHHHHH...',
      '..HHHHHHHHHHHH..',
      '..HHHHHHHHHHHH..',
      '..HH.H....H.HH..',
    ], p)
    return
  }
  if (spec.style === 'messy') {
    rows(g, 1, [
      '.....H...H......',
      '...HHH.HHHH.....',
      '..HHHHHHHHHH....',
      '..HHH.HHHH.HH...',
      '..HH...HH..HH...',
      '...H........H...',
    ], p)
    return
  }
  if (spec.style === 'bob') {
    rows(g, 2, [
      '....HHHHHHHH....',
      '...HHHHHHHHHH...',
      '..HHHHHHHHHHHH..',
      '..HH.HH..HH.HH..',
      '..HH........HH..',
      '..HH........HH..',
      '..HH........HH..',
      '..HH........HH..',
      '..DD........DD..',
    ], p)
    return
  }
  if (spec.style === 'long') {
    rows(g, 2, [
      '....HHHHHHHH....',
      '...HHHHHHHHHH...',
      '..HHHHHHHHHHHH..',
      '..HH.HH..HH.HH..',
      '..HH........HH..',
      '..HH........HH..',
      '..HH........HH..',
      '..HH........HH..',
      '..HD........DH..',
      '..HD........DH..',
      '..DD........DD..',
    ], p)
    return
  }
  if (spec.style === 'ponytail') {
    rows(g, 1, [
      '...........HH...',
      '....HHHHHHHHHH..',
      '...HHHHHHHHHHH..',
      '...HHHDHHHDHH...',
      '...H..H...H.HD..',
      '...H........HD..',
      '.............D..',
    ], p)
    return
  }
  if (spec.style === 'bun') {
    rows(g, 0, [
      '......HHHH......',
      '.....HHDHHH.....',
      '....HHHHHHHH....',
      '...HHHHHHHHHH...',
      '...HHHDHHHDHH...',
      '...H........H...',
    ], p)
    return
  }
  if (spec.style === 'twin') {
    rows(g, 2, [
      '....HHHHHHHH....',
      '...HHHHHHHHHH...',
      '..HHHHHHHHHHHH..',
      '.HH..H....H..HH.',
      '.HH..........HH.',
      '.HD..........DH.',
      '.DD..........DD.',
      '.DD..........DD.',
      '.DD..........DD.',
    ], p)
    return
  }
  if (spec.style === 'afro') {
    rows(g, 1, [
      '...HHHHHHHHHH...',
      '..HHHHHHHHHHHH..',
      '.HHHHHHHHHHHHHH.',
      '.HHHHDHHHHHDHHH.',
      '.HHH........HHH.',
      '..HH........HH..',
      '..DD........DD..',
    ], p)
  }
}

function drawAcc(g, spec) {
  const has = (k) => spec.acc.includes(k)
  if (has('cat')) {
    rect(g, 3, 1, 2, 2, spec.hair)
    px(g, 4, 2, '#f9a8d4')
    rect(g, 11, 1, 2, 2, spec.hair)
    px(g, 11, 2, '#f9a8d4')
  }
  if (has('bear')) {
    rect(g, 3, 1, 2, 2, spec.hair)
    rect(g, 11, 1, 2, 2, spec.hair)
  }
  if (has('tiger')) {
    rect(g, 3, 1, 2, 2, '#f59e0b')
    rect(g, 11, 1, 2, 2, '#f59e0b')
    px(g, 7, 4, '#2b1b12')
    px(g, 8, 4, '#2b1b12')
    px(g, 7, 5, '#2b1b12')
  }
  if (has('reindeer')) {
    px(g, 3, 1, '#92400e')
    px(g, 2, 0, '#92400e')
    px(g, 12, 1, '#92400e')
    px(g, 13, 0, '#92400e')
    px(g, 7, 9, '#2563eb')
    px(g, 8, 9, '#2563eb')
  }
  if (has('panda')) {
    rect(g, 3, 1, 2, 2, '#111827')
    rect(g, 11, 1, 2, 2, '#111827')
    rect(g, 5, 7, 2, 2, '#18181b')
    rect(g, 9, 7, 2, 2, '#18181b')
    px(g, 6, 8, '#f8fafc')
    px(g, 9, 8, '#f8fafc')
    px(g, 7, 9, '#111827')
    px(g, 8, 9, '#111827')
  }
  if (has('boarmask')) {
    rect(g, 4, 4, 8, 6, '#9ca3af')
    rect(g, 3, 5, 1, 3, '#6b7280')
    rect(g, 12, 5, 1, 3, '#6b7280')
    px(g, 5, 7, '#38bdf8')
    px(g, 10, 7, '#38bdf8')
    rect(g, 6, 8, 4, 2, '#f472b6')
    px(g, 6, 10, '#f8fafc')
    px(g, 9, 10, '#f8fafc')
  }
  if (has('skull')) {
    rect(g, 6, 9, 4, 2, '#e2e8f0')
    px(g, 7, 10, '#111827')
    px(g, 8, 10, '#111827')
    rect(g, 5, 7, 2, 2, '#111827')
    rect(g, 9, 7, 2, 2, '#111827')
  }
  if (has('horns')) {
    px(g, 4, 1, spec.accent)
    px(g, 3, 0, spec.accent)
    px(g, 11, 1, spec.accent)
    px(g, 12, 0, spec.accent)
  }
  if (has('crown')) {
    rect(g, 5, 2, 6, 2, spec.accent)
    px(g, 5, 1, spec.accent)
    px(g, 7, 1, spec.accent)
    px(g, 8, 1, spec.accent)
    px(g, 10, 1, spec.accent)
    px(g, 7, 2, '#dc2626')
  }
  if (has('strawhat')) {
    rect(g, 1, 4, 14, 1, '#facc15')
    rect(g, 3, 2, 10, 2, '#facc15')
    rect(g, 4, 1, 8, 1, '#eab308')
    rect(g, 3, 3, 10, 1, '#dc2626')
  }
  if (has('hat')) {
    rect(g, 2, 4, 12, 1, spec.outfit)
    rect(g, 4, 1, 8, 3, spec.outfit)
    rect(g, 4, 3, 8, 1, spec.accent)
  }
  if (has('cap')) {
    rect(g, 3, 3, 10, 2, spec.outfit)
    rect(g, 4, 2, 8, 1, spec.outfit)
    rect(g, 3, 4, 11, 1, shadeColor(spec.outfit))
  }
  if (has('bandana')) {
    rect(g, 4, 4, 8, 1, spec.accent)
    rect(g, 3, 5, 10, 1, spec.accent)
    px(g, 13, 5, spec.accent)
  }
  if (has('headband')) {
    rect(g, 4, 5, 8, 1, '#1e293b')
    rect(g, 6, 5, 4, 1, '#cbd5e1')
    px(g, 7, 5, '#e2e8f0')
  }
  if (has('ribbon')) {
    px(g, 10, 3, spec.accent)
    px(g, 11, 3, spec.accent)
    px(g, 11, 4, spec.accent)
  }
  if (has('blindfold')) {
    rect(g, 3, 7, 10, 2, '#0b0e17')
    px(g, 6, 7, '#1e293b')
    px(g, 9, 7, '#1e293b')
  }
  if (has('eyepatch')) {
    rect(g, 4, 7, 3, 2, '#0b0e17')
    px(g, 7, 7, '#1f2937')
    px(g, 8, 6, '#1f2937')
    px(g, 9, 6, '#1f2937')
    px(g, 10, 5, '#1f2937')
  }
  if (has('glasses')) {
    rect(g, 4, 7, 3, 2, '#38bdf8')
    rect(g, 9, 7, 3, 2, '#38bdf8')
    px(g, 5, 8, spec.eyes)
    px(g, 10, 8, spec.eyes)
    px(g, 7, 7, '#0f172a')
    px(g, 8, 7, '#0f172a')
    px(g, 3, 7, '#0f172a')
    px(g, 12, 7, '#0f172a')
  }
  if (has('goggles')) {
    rect(g, 4, 4, 3, 2, '#facc15')
    rect(g, 9, 4, 3, 2, '#facc15')
    px(g, 5, 4, '#38bdf8')
    px(g, 10, 4, '#38bdf8')
  }
  if (has('mask')) {
    rect(g, 4, 9, 8, 3, spec.outfit)
    rect(g, 5, 11, 6, 1, shadeColor(spec.outfit))
  }
  if (has('bamboo')) {
    rect(g, 5, 9, 6, 2, '#22c55e')
    rect(g, 4, 10, 1, 1, '#dc2626')
    rect(g, 11, 10, 1, 1, '#dc2626')
  }
  if (has('whiskers')) {
    px(g, 4, 9, '#92400e')
    px(g, 5, 9, '#92400e')
    px(g, 10, 9, '#92400e')
    px(g, 11, 9, '#92400e')
  }
  if (has('marks')) {
    px(g, 7, 5, '#7f1d1d')
    px(g, 8, 5, '#7f1d1d')
    px(g, 5, 9, '#1f2336')
    px(g, 10, 9, '#1f2336')
  }
  if (has('scar')) {
    px(g, 10, 6, '#991b1b')
    px(g, 10, 7, '#991b1b')
    px(g, 10, 9, '#991b1b')
  }
  if (has('blush')) {
    px(g, 5, 9, '#f9a8d4')
    px(g, 10, 9, '#f9a8d4')
  }
  if (has('earring')) {
    px(g, 3, 9, '#facc15')
    px(g, 12, 9, '#facc15')
    px(g, 3, 10, '#ef4444')
    px(g, 12, 10, '#ef4444')
  }
  if (has('mustache')) {
    rect(g, 5, 9, 6, 1, spec.hair)
    px(g, 4, 10, spec.hair)
    px(g, 11, 10, spec.hair)
  }
  if (has('beard')) {
    rect(g, 5, 10, 6, 2, spec.hair)
    rect(g, 6, 12, 4, 2, spec.hair)
  }
  if (has('scarf')) {
    rect(g, 4, 12, 8, 2, spec.accent)
    rect(g, 9, 14, 2, 2, spec.accent)
  }
  if (has('bowtie')) {
    px(g, 6, 13, '#ef4444')
    px(g, 7, 13, '#b91c1c')
    px(g, 8, 13, '#b91c1c')
    px(g, 9, 13, '#ef4444')
  }
  if (has('tie')) {
    px(g, 7, 13, spec.accent)
    px(g, 8, 13, spec.accent)
    px(g, 7, 14, spec.accent)
    px(g, 7, 15, spec.accent)
  }
  if (has('cig')) {
    px(g, 9, 10, '#f8fafc')
    px(g, 10, 10, '#f8fafc')
    px(g, 11, 10, '#f97316')
  }
}

// Merge horizontally contiguous pixels of the same color into single <rect> elements.
function gridToRects(g) {
  const out = []
  for (let y = 0; y < 16; y++) {
    let x = 0
    while (x < 16) {
      const c = g[y][x]
      if (!c) {
        x++
        continue
      }
      let w = 1
      while (x + w < 16 && g[y][x + w] === c) w++
      out.push(`<rect x="${x}" y="${y}" width="${w}" height="1" fill="${c}"/>`)
      x += w
    }
  }
  return out.join('')
}

export const FEATURED_AVATARS = [
  '五条悟',
  '两面宿傩',
  '虎杖悠仁',
  '漩涡鸣人',
  '宇智波佐助',
  '旗木卡卡西',
  '路飞',
  '索隆',
  '乔巴',
  '灶门炭治郎',
  '灶门祢豆子',
  '嘴平伊之助',
  '江户川柯南',
  '怪盗基德',
  '黑崎一护',
  '利威尔',
  '关羽',
  '诸葛亮',
  '小橘',
  '熊猫',
]

export function pixelAvatar(name = '玩家', cls = '', avatarKey = '') {
  const label = String(name || '玩家')
  const visualKey = typeof avatarKey === 'string' && avatarKey.trim() ? avatarKey.trim() : label
  const spec = specFor(visualKey)
  const g = makeGrid()
  drawBase(g, spec)
  drawHair(g, spec)
  drawAcc(g, spec)
  const className = cls ? `avatar pixel ${cls}` : 'avatar pixel'
  return `<svg class="${className}" viewBox="0 0 16 16" shape-rendering="crispEdges" role="img" aria-label="${escapeAttr(
    label
  )}头像"><rect width="16" height="16" fill="${spec.bg}"/>${gridToRects(g)}</svg>`
}
