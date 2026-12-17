export const characterParts = { face: '脸部', hair: '发型', outfit: '服装与配饰' } as const
export const characterEras = { modern: '现代', historical: '古风', fantasy: '仙侠' } as const
export type CharacterPart = keyof typeof characterParts
export type CharacterEra = keyof typeof characterEras
export type CharacterFeatures = Record<CharacterPart, string>

export type ReferenceLook = {
  id: string
  title: string
  eras?: readonly CharacterEra[]
  features: CharacterFeatures
}

export function referenceLookEras(look: ReferenceLook): readonly CharacterEra[] {
  return look.eras ?? ['modern']
}

// Appearance descriptions serve as both reusable text and the inputs to the sample renders.
export const referenceLooks: readonly ReferenceLook[] = [
  {
    id: 'beige-waistcoat', title: '长椭圆脸 · 细框眼镜',
    features: {
      face: '偏长的椭圆脸，颧部平顺，下颌向窄而圆钝的下巴收拢。深色平眉外段略扬，横向细长的眼形，鼻梁笔直，唇线平缓、下唇略厚。',
      hair: '黑色侧分短发，头顶斜向梳起，发根蓬松，一侧的长碎发斜落到眉上，鬓角和后颈收短。',
      outfit: '米灰单排扣马甲配同色直筒西裤，内搭珍珠白翻领长袖衬衣，深浅拼色皮鞋，细银色近方形眼镜。',
    },
  },
  {
    id: 'rose-ribbon', title: '窄下颌 · 粉缎带半扎长发',
    features: {
      face: '上宽下窄的脸部轮廓，颧颊柔和，下巴小而收尖。外眼角轻微上扬的杏眼，鼻尖小巧偏圆，上唇唇峰清楚，下唇圆润。',
      hair: '深黑及腰直长发，头顶半扎、下层顺肩背垂落，额前轻薄碎刘海，两颊细发贴脸，半扎处系粉色长尾缎带。',
      outfit: '灰粉短款皮质翻领外套，白色细带内搭，粉色不对称叠襟短裙，白色系带厚底短靴，花形银色耳坠和粉色颈饰。',
    },
  },
  {
    id: 'blue-knit', title: '柔圆脸 · 松侧辫',
    features: {
      face: '短椭圆脸，面颊饱满，下颌弧线圆润，下巴圆小。眼睛较圆，外眼角接近平直，鼻梁细短，鼻尖微圆，唇部自然饱满。',
      hair: '黑褐长发从低处编成一条松粗侧辫，搭在一侧肩前，发顶自然饱满，轻薄刘海和耳前碎发散落，辫子系米白蕾丝结。',
      outfit: '浅蓝麻花针织开衫配白色蕾丝内搭，粉白格纹高腰宽腿裤、浅蓝帆布鞋和米白帆布包，搭配小花耳饰。',
    },
  },
  {
    id: 'white-shirt', title: '眼下小痣 · 黑碎发',
    features: {
      face: '清瘦的窄椭圆脸，下颌明显收束，颏尖圆。偏长杏眼，上眼睑轮廓清晰，左眼外下方一颗细小深痣。鼻梁细直，唇缘清楚而柔和。',
      hair: '黑色蓬松碎短发，近中分，细长碎发交错搭在眉眼上方，耳旁发束轻贴、后颈保留几缕略长碎发。',
      outfit: '白色宽松翻领衬衫领口微敞，黑色高腰长裤配窄腰带和垂落银链，黑色厚底皮鞋，细银项链与垂坠耳饰。',
    },
  },
  {
    id: 'charcoal-glasses', title: '转角下颌 · 金边方镜',
    features: {
      face: '中庭偏长，眉骨和鼻梁立体，浓眉尾端有折线，眼窝略深。下颌从耳下到下巴有清楚转折，下巴窄实，唇线偏平。',
      hair: '黑色蓬松微卷短发，侧分后向上梳起，额前留一束弯落长发，头顶与后脑保留层次和体积。',
      outfit: '炭灰西装三件套，黑衬衫、黑领带、同色口袋巾和亮面黑皮鞋，细金属方框眼镜。',
    },
  },
  {
    id: 'ash-hoodie', title: '下垂眼尾 · 灰色碎短发',
    features: {
      face: '脸颊略瘦，下颌较窄，下巴圆钝。上眼睑线较直，眼尾微垂，眼下自然浅阴影。鼻头偏小，嘴唇细而轮廓清楚。',
      hair: '低饱和灰褐碎短发，发根比发梢略深，头顶短束向不同方向散开，额前较厚的碎刘海靠近眉线。',
      outfit: '黑色落肩宽松连帽衫，深灰水洗宽腿牛仔裤，膝部大破口和毛边，磨旧深色低帮帆布鞋。',
    },
  },
  {
    id: 'sandy-street', title: '上挑窄眼 · 沙金乱卷',
    features: {
      face: '颧部略开，下颌收窄，下巴短尖。眼形较窄且眼尾微挑，眉头浓、眉尾收细，鼻梁直，唇峰浅而嘴角收敛。',
      hair: '沙金色厚短发，发根稍深，中间微分，顶部蓬松向外卷翘，耳旁层次向后翻，碎刘海落到眉上。',
      outfit: '黑色宽松印花连帽衫，深灰破洞牛仔裤、银色裤链与粗项链，黑白厚底运动鞋和小黑圆耳钉。',
    },
  },
  {
    id: 'black-suit', title: '直浓眉 · 黑西装胸针',
    features: {
      face: '长椭圆轮廓，颧颊平整，下颌线清楚，下巴窄而微圆。粗直深眉，眼形横长，鼻梁挺直。嘴角平，唇色自然偏淡。',
      hair: '黑色近中分层次短发，发根抬起，两侧向外翻开，一束长刘海沿额侧斜垂，后颈轮廓贴合。',
      outfit: '通体黑色修身西装、黑衬衫和黑领带，黑色正装皮鞋，西装左襟别小型银色胸针。',
    },
  },
  {
    id: 'gothic-chains', title: '暗黑哥特 · 银白挑染',
    features: {
      face: '偏长的窄脸，颧部线条利落，鼻梁高直，下巴收窄。眼形细长、外眼角略抬，虹膜偏灰，眉尾收尖。嘴唇薄，唇峰窄，唇色低饱和。',
      hair: '乌黑分层短发，后颈留到发尾，顶部碎束蓬起并向两侧分散。一侧额前有一束清晰的银白挑染，从发根延伸到眉眼下方，其余头发保留乌黑。',
      outfit: '暗黑哥特男装。带硬领、肩饰和细银链的黑色亮面长外套，灯光下可见皮革纹理。白色敞领衬衫、松垂黑领带、修身黑裤和厚底系带长靴。后背银链呈弧形垂落，衣摆两侧的不对称灰白薄纱分层延伸至小腿。金属耳坠及银色链式胸饰。',
    },
  },
  {
    id: 'red-gold-court', title: '华丽古风 · 红金花冠', eras: ['historical', 'fantasy'],
    features: {
      face: '轮廓柔和的鹅蛋脸，苹果颊饱满后收向细巧圆下巴。深棕杏眼，上眼尾柔长微抬，眉间距舒展，眉线细柔。鼻尖小圆，唇峰柔和，浅暖胭脂与朱红淡唇。',
      hair: '深褐及腰长发，中央分线，上层盘成有体积的高髻，两鬓留细长发束，其余发丝垂到背后。高髻外绕金丝红金花冠，点缀珍珠、红宝石和沿侧后垂下的红色流苏。额前细金链中央垂一颗红色水滴坠。',
      outfit: '象牙白与朱红叠层的华丽古风长礼裙，胸口与长裙绣牡丹、金线与金色叶枝。腰束红底金纹宽带，前方垂下珠串与红流苏。宽袖罩着轻透暖白薄纱，裙边红纱拖曳成柔软长摆。配成对红金珍珠长耳坠。',
    },
  },
  {
    id: 'silver-casual', title: '银灰碎发 · 浅灰休闲青年',
    features: {
      face: '清瘦的长椭圆脸，颧部平滑，下颌收束成偏尖而柔和的下巴。灰蓝虹膜，眼形长而略圆，深色直眉，鼻梁细直，唇峰浅、下唇略饱满。',
      hair: '整体银灰色的蓬松层次短发，发根微深，细碎发尾有浅银光。厚刘海分成数绺，斜垂在眉眼之间，两侧露出部分耳朵，颈后保留薄碎发束。',
      outfit: '浅灰米色针织翻领短袖，衣摆自然收在浅蓝水洗直筒牛仔裤腰间，深棕厚底皮鞋。深棕皮质邮差包用宽单肩带斜挎到侧后方，领口有细银链与小矩形吊坠。',
    },
  },
]

export type CharacterFeaturePreset = { id: string; part: CharacterPart; title: string; text: string; eras?: readonly CharacterEra[]; referenceLookId?: string }

export const characterFeaturePresets: readonly CharacterFeaturePreset[] = [
  { id: 'square-broad', part: 'face', title: '宽方脸 · 短厚下巴', text: '脸部横向较宽，太阳穴与下颌宽度接近，耳下颌角方正，下巴短而有厚度。眉骨厚，眼裂偏短，鼻翼略宽。' },
  { id: 'round-wide-eyes', part: 'face', title: '圆颊 · 宽眼距与短鼻', text: '圆中带方的脸型，面颊厚实，颏部宽圆。双眼间距偏宽，眼形偏圆，鼻梁低缓、鼻尖钝圆，嘴角自然略不对称。' },
  { id: 'high-cheek', part: 'face', title: '高颧 · 薄颊与宽鼻梁', text: '颧骨位置偏高，颧弓突出，颊部向内收，下颌窄而底缘平。鼻梁宽直，眼皮较薄，唇线薄；保留轻微的自然眉高差。' },
  { id: 'weathered', part: 'face', title: '成熟宽额 · 眼角纹与胡茬', text: '宽额、宽下颌，颏部圆厚。眉间浅纹、眼尾细纹与鼻唇沟自然可见，鼻尖略宽，下巴和唇周留短胡茬。' },
  { id: 'samurai-ponytail', part: 'hair', title: '露额高束长发', text: '黑色长发向后梳拢，头顶扎高马尾，露出完整额头和两侧鬓角，发尾顺背垂落，使用朴素深色发带。', eras: ['historical', 'fantasy'] },
  { id: 'low-bun', part: 'hair', title: '中分低髻', text: '黑色长发中分，贴着耳侧梳向后颈，收成低髻，以素簪固定，两侧发面平整，耳前只留少量碎发。', eras: ['historical', 'fantasy'] },
  { id: 'half-tied-black', part: 'hair', title: '墨色半束长发', text: '墨黑披肩长发，取上层发束以素扣固定在后脑，下层直发垂于肩背，额侧留两束较短发丝，整体发色一致。', eras: ['historical', 'fantasy'] },
  { id: 'silver-wrap', part: 'hair', title: '银灰长发 · 发冠束顶', text: '银灰长发，从额前向后梳至顶侧束冠，耳后长发披到背部，发根稍深，发尾渐浅，发冠简洁无垂坠装饰。', eras: ['fantasy'] },
  { id: 'cropped-temples', part: 'hair', title: '利落短寸 · 露额', text: '近黑短寸，头顶比鬓角略长，发线和双耳完整露出，发面贴合头形，后颈收短。', eras: ['modern'] },
  { id: 'chin-bob', part: 'hair', title: '齐下巴短波波', text: '黑褐短发，发尾齐到下颌，略向内扣，一边别在耳后，侧分额前发线利落可见。', eras: ['modern'] },
  { id: 'plain-cross-collar', part: 'outfit', title: '黛青交领劲装', text: '黛青棉麻交领窄袖上衣，腰间系深色布带，深灰直裤，磨旧布靴，袖口与下襟略见使用痕迹。', eras: ['historical', 'fantasy'] },
  { id: 'ivory-robe', part: 'outfit', title: '月白外袍 · 青灰中衣', text: '月白长外袍叠青灰交领中衣，袖口用低对比细纹收边，素色腰封，浅灰布靴，布料随身体自然垂坠。', eras: ['historical', 'fantasy'] },
  { id: 'dark-bracers', part: 'outfit', title: '玄色行装 · 旧皮护腕', text: '玄色窄袖外袍叠暗褐中衣，耐磨皮护腕和素扣腰带，下摆便于行动，深色软底靴。', eras: ['historical', 'fantasy'] },
  ...referenceLooks.flatMap(look => (Object.keys(characterParts) as CharacterPart[]).map(part => ({
    id: `${look.id}-${part}`, part, title: look.title, text: look.features[part],
    referenceLookId: look.id,
    ...(part === 'face' ? {} : { eras: referenceLookEras(look) }),
  }))),
]
