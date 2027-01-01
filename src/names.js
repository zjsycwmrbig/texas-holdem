// Name templates for random player nicknames and AI opponents.
export const NAME_TEMPLATES = [
  {
    id: 'normal',
    label: '普通日常',
    names: [
      '小橘',
      '阿洛',
      '团子',
      '虎仔',
      '阿奇',
      '林川',
      '苏晴',
      '星河',
      '阿泽',
      '可乐',
      '糯米',
      '晚风',
      '七月',
      '青柠',
      '夜猫子',
      '桃子',
    ],
  },
  {
    id: 'jjk',
    label: '咒术回战',
    names: [
      '五条悟',
      '虎杖悠仁',
      '伏黑惠',
      '钉崎野蔷薇',
      '两面宿傩',
      '夏油杰',
      '七海建人',
      '乙骨忧太',
      '禅院真希',
      '狗卷棘',
      '熊猫',
      '东堂葵',
      '伏黑甚尔',
      '胀相',
      '日车宽见',
    ],
  },
  {
    id: 'naruto',
    label: '火影忍者',
    names: [
      '漩涡鸣人',
      '宇智波佐助',
      '春野樱',
      '旗木卡卡西',
      '宇智波鼬',
      '波风水门',
      '自来也',
      '纲手',
      '我爱罗',
      '日向雏田',
      '奈良鹿丸',
      '迈特凯',
      '宇智波斑',
      '佩恩',
      '大蛇丸',
    ],
  },
  {
    id: 'onepiece',
    label: '海贼王',
    names: [
      '路飞',
      '索隆',
      '娜美',
      '山治',
      '乔巴',
      '罗宾',
      '艾斯',
      '红发香克斯',
      '特拉法尔加罗',
      '汉库克',
      '萨博',
      '乌索普',
      '布鲁克',
      '甚平',
      '白胡子',
    ],
  },
  {
    id: 'demonslayer',
    label: '鬼灭之刃',
    names: [
      '灶门炭治郎',
      '灶门祢豆子',
      '我妻善逸',
      '嘴平伊之助',
      '富冈义勇',
      '炼狱杏寿郎',
      '蝴蝶忍',
      '宇髓天元',
      '时透无一郎',
      '甘露寺蜜璃',
      '不死川实弥',
      '伊黑小芭内',
    ],
  },
  {
    id: 'bleach',
    label: '死神',
    names: [
      '黑崎一护',
      '朽木露琪亚',
      '朽木白哉',
      '日番谷冬狮郎',
      '更木剑八',
      '浦原喜助',
      '蓝染惣右介',
      '四枫院夜一',
      '井上织姬',
      '石田雨龙',
      '市丸银',
      '乌尔奇奥拉',
    ],
  },
  {
    id: 'aot',
    label: '进击的巨人',
    names: [
      '艾伦',
      '三笠',
      '阿尔敏',
      '利威尔',
      '埃尔文',
      '韩吉',
      '让',
      '莎夏',
      '莱纳',
      '希斯特利亚',
      '吉克',
      '阿尼',
    ],
  },
  {
    id: 'conan',
    label: '名侦探柯南',
    names: [
      '江户川柯南',
      '工藤新一',
      '毛利兰',
      '灰原哀',
      '怪盗基德',
      '赤井秀一',
      '安室透',
      '服部平次',
      '毛利小五郎',
      '贝尔摩德',
      '琴酒',
      '阿笠博士',
    ],
  },
  {
    id: 'threekingdoms',
    label: '三国演义',
    names: [
      '诸葛亮',
      '赵云',
      '关羽',
      '张飞',
      '曹操',
      '周瑜',
      '吕布',
      '司马懿',
      '貂蝉',
      '孙权',
      '刘备',
      '郭嘉',
      '小乔',
      '夏侯惇',
    ],
  },
  {
    id: 'wuxia',
    label: '武侠江湖',
    names: [
      '令狐冲',
      '东方不败',
      '杨过',
      '小龙女',
      '乔峰',
      '段誉',
      '郭靖',
      '黄蓉',
      '张无忌',
      '赵敏',
      '陆小凤',
      '西门吹雪',
      '李寻欢',
      '楚留香',
    ],
  },
]

export const TEMPLATE_OPTIONS = [
  ...NAME_TEMPLATES.map((t) => [t.id, t.label]),
  ['mixed', '全模板混搭'],
]

export function validTemplate(id) {
  return id === 'mixed' || NAME_TEMPLATES.some((t) => t.id === id) ? id : 'normal'
}

export function poolForTemplate(id) {
  if (id === 'mixed') return NAME_TEMPLATES.flatMap((t) => t.names)
  return (NAME_TEMPLATES.find((t) => t.id === id) || NAME_TEMPLATES[0]).names
}

export function pickRandomName(templateId = 'normal', exclude = [], rng = Math.random) {
  const blocked = new Set(exclude.filter(Boolean))
  const pool = poolForTemplate(templateId)
  const candidates = pool.filter((n) => !blocked.has(n))
  const source = candidates.length ? candidates : pool
  return source[Math.floor(rng() * source.length)]
}

export function pickUniqueNames(templateId = 'normal', count = 1, exclude = [], rng = Math.random) {
  const used = new Set(exclude.filter(Boolean))
  const result = []
  for (let i = 0; i < count; i++) {
    const picked = pickRandomName(templateId, [...used], rng)
    result.push(picked)
    used.add(picked)
  }
  return result
}
