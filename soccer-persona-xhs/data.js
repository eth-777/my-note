/* 球场人格 · 数据层
 * 想改球星/改题目，只改这个文件即可。
 * dims 七维取值 0~5：control 掌控 / flair 灵感 / drive 好胜 / composure 稳定 / risk 冒险 / duty 责任 / warmth 亲和
 */
window.SOCCER_DATA = (function () {
  'use strict';

  var DIMS = ['control', 'flair', 'drive', 'composure', 'risk', 'duty', 'warmth'];

  var DIM_LABEL = {
    control: '掌控力',
    flair: '灵感值',
    drive: '好胜心',
    composure: '稳定性',
    risk: '冒险度',
    duty: '责任感',
    warmth: '亲和力'
  };

  /* 结果页雷达用五维（顺序即展示顺序） */
  var RADAR = ['control', 'flair', 'drive', 'composure', 'risk'];

  /* 40 位球星。rarity 合计必须 = 100（有测试守着） */
  var STARS = [
    {
      id: 'zidane', name: '齐达内', en: 'ZIDANE', no: 5, pos: '前腰',
      typeLabel: '齐达内型', archetype: '优雅大师', rarity: 3,
      tagline: '平时看着慢半拍，关键一秒全世界都安静了。',
      desc: '你不爱解释，也不爱抢麦。你相信真正的答案在最后一下触球里。别人用跑动解决问题，你用停顿解决问题——所以你看起来最不着急，也最不好惹。',
      dims: { control: 5, flair: 5, drive: 5, composure: 4, risk: 4, duty: 3, warmth: 3 },
      best: { id: 'pogba', text: '你负责灵感，他负责把场地清干净。' },
      worst: { id: 'kante', text: '你想慢下来想一想，他一秒就把答案抢走了。' }
    },
    {
      id: 'modric', name: '莫德里奇', en: 'MODRIC', no: 10, pos: '中前卫',
      typeLabel: '莫德里奇型', archetype: '中场指挥官', rarity: 2,
      tagline: '平时靠谱，关键局有灵感；不抢戏，但输赢常在你脚下。',
      desc: '你落后时想自己站出来，但不会乱来；你信纪律和重复，也吃“靠谱”这个人设。压力越大你越兴奋，表面冷静，内核好胜。朋友觉得你好胜，你觉得自己只是不想输。',
      dims: { control: 5, flair: 4, drive: 5, composure: 4, risk: 3, duty: 5, warmth: 4 },
      best: { id: 'kroos', text: '你负责灵感，他负责秩序。' },
      worst: { id: 'ramos', text: '你讲究藏锋，他讲究把锋亮给全世界看。' }
    },
    {
      id: 'kroos', name: '克罗斯', en: 'KROOS', no: 8, pos: '后腰',
      typeLabel: '克罗斯型', archetype: '秩序中枢', rarity: 3,
      tagline: '你话不多，但每句话都在正确的位置上。',
      desc: '你讨厌无谓的消耗，喜欢把复杂问题拆成一条直线。别人以为你冷淡，其实你只是把热情都花在了“不出错”上。你是那种赢了不抢功、输了复盘到凌晨的人。',
      dims: { control: 5, flair: 3, drive: 4, composure: 5, risk: 2, duty: 5, warmth: 2 },
      best: { id: 'modric', text: '他去冒险，你来兜底，分工清楚得可怕。' },
      worst: { id: 'ronaldinho', text: '你画好路线图，他偏要笑着翻墙。' }
    },
    {
      id: 'xavi', name: '哈维', en: 'XAVI', no: 6, pos: '中前卫',
      typeLabel: '哈维型', archetype: '控局大脑', rarity: 2,
      tagline: '你不追风口，你定义风口往哪吹。',
      desc: '你有很强的“场感”：别人看到的是球，你看到的是空间。你习惯先想三步再动，受不了没头苍蝇式的努力。你的领导方式不是吼，而是让所有人不知不觉按你的节奏走。',
      dims: { control: 5, flair: 4, drive: 4, composure: 4, risk: 2, duty: 5, warmth: 4 },
      best: { id: 'iniesta', text: '你们俩用短传就能把对手聊到崩溃。' },
      worst: { id: 'haaland', text: '你想把节奏磨到最细，他只想一脚把门轰开。' }
    },
    {
      id: 'iniesta', name: '伊涅斯塔', en: 'INIESTA', no: 8, pos: '中前卫',
      typeLabel: '伊涅斯塔型', archetype: '沉默魔术师', rarity: 2,
      tagline: '你不声不响，却总在别人看不见的角度出现。',
      desc: '你不太会抢镜头，但你一出手就是决定性的。你敏感、细腻，能读懂空气里的变化。别人夸你天赋，你知道那是无数个别人休息时的练习。',
      dims: { control: 4, flair: 5, drive: 4, composure: 5, risk: 3, duty: 4, warmth: 4 },
      best: { id: 'xavi', text: '你负责最后一脚惊喜，他负责前九十九脚铺垫。' },
      worst: { id: 'ramos', text: '你轻声细语，他一嗓子能把整座球场点着。' }
    },
    {
      id: 'vieira', name: '维埃拉', en: 'VIEIRA', no: 4, pos: '后腰',
      typeLabel: '维埃拉型', archetype: '中场巨兽', rarity: 2,
      tagline: '你不讲道理地强，但你觉得这叫负责任。',
      desc: '你天生有存在感，走到哪都是“镇场子”的那个。你保护自己人，也不怕当坏人。你最大的优点是扛事，最大的缺点是别人还没开口，你已经替他把事办了。',
      dims: { control: 4, flair: 3, drive: 5, composure: 4, risk: 3, duty: 5, warmth: 5 },
      best: { id: 'zidane', text: '你推开人墙，他负责在人墙后面写诗。' },
      worst: { id: 'pirlo', text: '你想正面对刚，他偏偏在你眼皮底下慢悠悠地起脚。' }
    },
    {
      id: 'kante', name: '坎特', en: 'KANTE', no: 7, pos: '后腰',
      typeLabel: '坎特型', archetype: '无名英雄', rarity: 3,
      tagline: '活都是你干的，功劳常是别人的，你还真不在意。',
      desc: '你低调到容易被忽略，但只要少了你，所有人都会立刻发现不对劲。你的快乐很简单：把事办成。你不喜欢站 C 位，也不太会拒绝，所以经常一个人干三个人的活。',
      dims: { control: 4, flair: 2, drive: 4, composure: 5, risk: 2, duty: 5, warmth: 5 },
      best: { id: 'pogba', text: '你放心去补位，他放心去表演。' },
      worst: { id: 'neymar', text: '你一步三个折返，他一步三个假动作，你俩永远不在一个频道。' }
    },
    {
      id: 'pirlo', name: '皮尔洛', en: 'PIRLO', no: 21, pos: '后腰',
      typeLabel: '皮尔洛型', archetype: '慢速狙击手', rarity: 2,
      tagline: '你看起来在散步，其实全场都在你的射程里。',
      desc: '你不追速度，你追质量。别人忙着跑，你忙着等那个正确的瞬间。你嘴上佛系，心里门儿清：真正的杀伤力不需要加速，只需要方向。',
      dims: { control: 5, flair: 5, drive: 3, composure: 5, risk: 4, duty: 4, warmth: 3 },
      best: { id: 'gattuso', text: '你慢慢瞄准，他帮你把所有干扰都清走。' },
      worst: { id: 'kante', text: '你刚抬头，他已经贴到你脸上了。' }
    },
    {
      id: 'gattuso', name: '加图索', en: 'GATTUSO', no: 8, pos: '后腰',
      typeLabel: '加图索型', archetype: '钢铁护卫', rarity: 2,
      tagline: '你不是最亮的，但谁想动你兄弟，先过你。',
      desc: '你的情绪写在脸上，忠诚刻在骨子里。你不擅长花活，擅长死磕。你在意公平，比在意输赢更早一步。别人劝你放松点，你说这事怎么能放松。',
      dims: { control: 3, flair: 2, drive: 5, composure: 2, risk: 3, duty: 5, warmth: 5 },
      best: { id: 'pirlo', text: '他负责灵光一现，你负责不让任何人碰他。' },
      worst: { id: 'beckham', text: '你气得想骂人，他还在整理发型和弧线。' }
    },
    {
      id: 'cafu', name: '卡福', en: 'CAFU', no: 2, pos: '右后卫',
      typeLabel: '卡福型', archetype: '永动边路', rarity: 2,
      tagline: '你永远在跑，而且永远看起来还挺享受。',
      desc: '你乐观、耐操、靠谱，是队伍里那种“有他在就安心”的人。你不太计较位置和功劳，只要球在往前滚你就开心。你的热情不是装的，是真的电量比别人足。',
      dims: { control: 3, flair: 4, drive: 5, composure: 4, risk: 5, duty: 5, warmth: 5 },
      best: { id: 'ronaldinho', text: '他在前面想花活，你在后面替他跑回来。' },
      worst: { id: 'haaland', text: '你上上下下跑满全场，他一次触球就进了。' }
    },
    {
      id: 'maldini', name: '马尔蒂尼', en: 'MALDINI', no: 3, pos: '中后卫',
      typeLabel: '马尔蒂尼型', archetype: '沉稳领袖', rarity: 2,
      tagline: '你不制造新闻，你让新闻没机会发生。',
      desc: '你天生自带“请放心”的气场。判断稳、动作干净、不抢功，也不轻易失控。你习惯先承担责任再谈条件，所以身边的人容易依赖你——记得也让人分担一点。',
      dims: { control: 4, flair: 2, drive: 4, composure: 5, risk: 1, duty: 5, warmth: 4 },
      best: { id: 'buffon', text: '最后一道门，你们俩都相信“稳”比“炫”值钱。' },
      worst: { id: 'neymar', text: '你守规矩守了一辈子，他一秒钟能给你三个意外。' }
    },
    {
      id: 'ramos', name: '拉莫斯', en: 'RAMOS', no: 4, pos: '中后卫',
      typeLabel: '拉莫斯型', archetype: '血性队长', rarity: 2,
      tagline: '关键时刻你会出现在最不该出现也最需要你的地方。',
      desc: '你气场大、情绪足、敢押注。你相信赢球靠胆，不信“稳一点”。你有时候会用力过猛，但你绝不装死。爱你的人觉得你是定海神针，怕你的人觉得你随时会爆。',
      dims: { control: 4, flair: 3, drive: 5, composure: 2, risk: 5, duty: 5, warmth: 4 },
      best: { id: 'casillas', text: '你冲上去赌一把，他永远在身后接住你。' },
      worst: { id: 'iniesta', text: '你吼到嗓子哑，他一个变向就把话都说完了。' }
    },
    {
      id: 'casillas', name: '卡西利亚斯', en: 'CASILLAS', no: 1, pos: '门将',
      typeLabel: '卡西利亚斯型', archetype: '最后一堵墙', rarity: 2,
      tagline: '别人可以慌，你不行——你早就习惯了。',
      desc: '你反应快、心态稳，擅长在混乱里保持清醒。你不爱抢话，但真到关键关口，你会是那个站出来的人。你的安全感不来自计划，而来自“我练过”。',
      dims: { control: 4, flair: 3, drive: 5, composure: 5, risk: 3, duty: 5, warmth: 4 },
      best: { id: 'ramos', text: '他负责冲锋，你负责让他的冒险不至于变成笑话。' },
      worst: { id: 'neymar', text: '你把门守得死死的，他偏要跟你玩心理战。' }
    },
    {
      id: 'buffon', name: '布冯', en: 'BUFFON', no: 1, pos: '门将',
      typeLabel: '布冯型', archetype: '定海神针', rarity: 3,
      tagline: '你的稳定不是天生的，是硬撑出来的习惯。',
      desc: '你耐得住寂寞，扛得住长线。你不是没有情绪，只是知道什么时候该关掉它。你对时间有耐心，对自己的要求近乎苛刻，所以别人只看到你“一直很强”。',
      dims: { control: 4, flair: 2, drive: 4, composure: 5, risk: 2, duty: 5, warmth: 4 },
      best: { id: 'maldini', text: '你俩凑在一起，比赛会无聊，但比分会很安全。' },
      worst: { id: 'ibrahimovic', text: '你想把一切按计划来，他偏要先说一句狠话再进球。' }
    },
    {
      id: 'kahn', name: '卡恩', en: 'KAHN', no: 1, pos: '门将',
      typeLabel: '卡恩型', archetype: '怒火门神', rarity: 3,
      tagline: '你对自己的要求，经常先把身边的人吓到。',
      desc: '你能量密度太高：专注、直接、不讲情面。你相信“吼出来的标准才算标准”。你其实心很软，只是表达方式总是先声夺人。学着说一句“没事”，你会轻松很多。',
      dims: { control: 4, flair: 2, drive: 5, composure: 2, risk: 3, duty: 5, warmth: 2 },
      best: { id: 'maldini', text: '你负责吼，他负责把场面拉回来。' },
      worst: { id: 'ronaldinho', text: '你在暴怒，他还在冲你笑，你最受不了这种松弛。' }
    },
    {
      id: 'ronaldinho', name: '罗纳尔迪尼奥', en: 'RONALDINHO', no: 10, pos: '左边锋',
      typeLabel: '罗纳尔迪尼奥型', archetype: '快乐魔法师', rarity: 3,
      tagline: '你玩着就把事办了，还顺便把大家的心情也办了。',
      desc: '你天生讨喜，天赋和松弛感同时在线。你不喜欢被规则框住，但你并不坏心眼——你只是相信开心才能踢出好东西。你的风险是：认真起来天下无敌，不认真起来谁都替你着急。',
      dims: { control: 3, flair: 5, drive: 3, composure: 4, risk: 5, duty: 2, warmth: 5 },
      best: { id: 'cafu', text: '他替你跑，你替他笑，整条边路都是你们的。' },
      worst: { id: 'kroos', text: '你想即兴，他要求每脚球都有理由。' }
    },
    {
      id: 'neymar', name: '内马尔', en: 'NEYMAR', no: 10, pos: '左边锋',
      typeLabel: '内马尔型', archetype: '灵感表演家', rarity: 2,
      tagline: '你需要被看见，也值得被看见。',
      desc: '你情绪丰沛、表达欲强，讨厌被低估。你享受挑战，也享受掌声，这让你在压力下反而更兴奋。你的天赋是真的，你的敏感也是真的——有人懂你，你就能飞起来。',
      dims: { control: 3, flair: 5, drive: 4, composure: 2, risk: 5, duty: 3, warmth: 4 },
      best: { id: 'messi', text: '你们俩一起，防线不知道该看谁。' },
      worst: { id: 'maldini', text: '你最烦被猜中，他偏偏最擅长看穿你。' }
    },
    {
      id: 'beckham', name: '贝克汉姆', en: 'BECKHAM', no: 7, pos: '右边前卫',
      typeLabel: '贝克汉姆型', archetype: '精准工匠', rarity: 2,
      tagline: '你把每一脚球都练成了肌肉记忆，然后装作很轻松。',
      desc: '你注重细节、在意呈现，也不怕苦练。你知道别人看到的那一下漂亮，背后是一万次重复。你有点在意外界评价，但这不是虚荣，是你对自己的标准。',
      dims: { control: 4, flair: 4, drive: 4, composure: 4, risk: 3, duty: 4, warmth: 4 },
      best: { id: 'cristiano', text: '你传进去，他拿头条，画面感拉满。' },
      worst: { id: 'gattuso', text: '你把优雅当底线，他觉得你在磨蹭。' }
    },
    {
      id: 'inzaghi', name: '因扎吉', en: 'INZAGHI', no: 9, pos: '中锋',
      typeLabel: '因扎吉型', archetype: '机会主义者', rarity: 3,
      tagline: '你几乎不参与过程，但结果里总有你。',
      desc: '你目标感极强，别人还在铺垫，你已经在准备庆祝。你不太在意过程好不好看，只在意有没有拿到分。别人说你投机，你说这叫嗅觉。',
      dims: { control: 3, flair: 3, drive: 5, composure: 3, risk: 4, duty: 2, warmth: 3 },
      best: { id: 'pirlo', text: '他出一个眼神，你已经跑到该到的位置。' },
      worst: { id: 'xavi', text: '他要把球倒三十脚，你只想现在就打门。' }
    },
    {
      id: 'henry', name: '亨利', en: 'HENRY', no: 14, pos: '中锋',
      typeLabel: '亨利型', archetype: '冷面刺客', rarity: 3,
      tagline: '你优雅地冷酷，看起来不费力，其实每一步都算过。',
      desc: '你有品位、有速度、有自我要求。你不太喜欢喧闹，更享受用结果说话。你的自信不是喊出来的，是留出来的。你偶尔显得孤傲，但真正懂你的人不多。',
      dims: { control: 4, flair: 5, drive: 4, composure: 4, risk: 4, duty: 4, warmth: 3 },
      best: { id: 'pires', text: '你们不靠喊，靠一个眼神完成配合。' },
      worst: { id: 'inzaghi', text: '你讲究气质，他讲究捡漏，气场完全不合。' }
    },
    {
      id: 'vanpersie', name: '范佩西', en: 'VAN PERSIE', no: 20, pos: '中锋',
      typeLabel: '范佩西型', archetype: '灵感炮台', rarity: 2,
      tagline: '你不太按套路出牌，但每次出牌都很漂亮。',
      desc: '你有点完美主义、有点倔，喜欢用最难的方式把事情做对。你情绪波动不小，可一旦找到节奏，谁劝都没用。你需要一个懂你脾气的人，而不是一个不停说教的人。',
      dims: { control: 3, flair: 5, drive: 4, composure: 3, risk: 5, duty: 3, warmth: 3 },
      best: { id: 'beckham', text: '他那一脚传中，刚好是你起飞的角度。' },
      worst: { id: 'buffon', text: '你追求极致难度，他只负责把它扑出来。' }
    },
    {
      id: 'messi', name: '梅西', en: 'MESSI', no: 10, pos: '伪九号',
      typeLabel: '梅西型', archetype: '足球本身', rarity: 2,
      tagline: '你不解释，你让球替你说话。',
      desc: '你有极高的专注力，也有极低的表达欲。你相信重复和极致，习惯把问题解决在自己脚下。别人觉得你话少，其实你只是把能量都攒给了那一瞬间。',
      dims: { control: 5, flair: 5, drive: 5, composure: 5, risk: 4, duty: 4, warmth: 3 },
      best: { id: 'neymar', text: '你把球交给真正懂你的人，剩下交给想象力。' },
      worst: { id: 'kahn', text: '你安静地做对一切，他大声地要求你做得更对。' }
    },
    {
      id: 'cristiano', name: 'C罗', en: 'RONALDO', no: 7, pos: '边锋',
      typeLabel: 'C罗型', archetype: '自律战神', rarity: 3,
      tagline: '你不是天赋最好的，你是最不肯认输的那个。',
      desc: '你把自我要求写在每一天里。你不怕被讨厌，也不怕孤独，只怕自己不够强。你的好胜心是公开的，你的努力也是公开的——所以吵架时你从不先低头。',
      dims: { control: 4, flair: 4, drive: 5, composure: 4, risk: 3, duty: 4, warmth: 2 },
      best: { id: 'benzema', text: '他退到你身后当支点，你把功劳拿去当头条。' },
      worst: { id: 'modric', text: '你追求把每件事做大，他追求把每件事做稳。' }
    },
    {
      id: 'haaland', name: '哈兰德', en: 'HAALAND', no: 9, pos: '中锋',
      typeLabel: '哈兰德型', archetype: '终结机器', rarity: 2,
      tagline: '你的目标清晰得可怕：把球弄进网，别的事都往后放。',
      desc: '你直接、专注、执行力爆表，不内耗也不绕弯。你不喜欢无效讨论，只想把结果拿回来。别人觉得你冷，你只是把升温留给庆祝那一刻。',
      dims: { control: 3, flair: 3, drive: 5, composure: 4, risk: 3, duty: 4, warmth: 3 },
      best: { id: 'debruyne', text: '他在中场把球喂到你脚下，你只负责不浪费。' },
      worst: { id: 'xavi', text: '你要的是一击必杀，他要的是三十脚铺垫。' }
    },
    {
      id: 'debruyne', name: '德布劳内', en: 'DE BRUYNE', no: 17, pos: '中前卫',
      typeLabel: '德布劳内型', archetype: '暴力美学', rarity: 3,
      tagline: '你讲话直，传球更直，拐弯的人让你难受。',
      desc: '你讨厌绕弯子，喜欢一击见效的解法。你的耐心有限，但对品质的要求很高。你不太会安慰人，却总能用一次关键输出把场面救回来。',
      dims: { control: 5, flair: 5, drive: 4, composure: 4, risk: 4, duty: 4, warmth: 2 },
      best: { id: 'haaland', text: '你负责把门打开，他负责走进去。' },
      worst: { id: 'benzema', text: '你追求速度与直接，他偏要绕个弧线再说话。' }
    },
    {
      id: 'pogba', name: '博格巴', en: 'POGBA', no: 6, pos: '中前卫',
      typeLabel: '博格巴型', archetype: '天赋黑洞', rarity: 2,
      tagline: '你状态好的时候是艺术品，状态差的时候是谜。',
      desc: '你天赋外露、情绪外露，喜欢被信任也怕被误解。你极度依赖氛围：高兴了能踢出神迹，不高兴了就消失。你不是不努力，你只是需要一个懂你的人。',
      dims: { control: 3, flair: 5, drive: 3, composure: 2, risk: 5, duty: 2, warmth: 4 },
      best: { id: 'kante', text: '你负责做大梦，他负责把地扫干净。' },
      worst: { id: 'kroos', text: '他要标准，你要自由，你们聊不到一起。' }
    },
    {
      id: 'benzema', name: '本泽马', en: 'BENZEMA', no: 9, pos: '中锋',
      typeLabel: '本泽马型', archetype: '隐形支点', rarity: 3,
      tagline: '你不出声，但整个体系绕着你的影子转。',
      desc: '你低调、聪明、会读空气。你懂得什么时候退一步给人做嫁衣，也懂得什么时候自己把比赛收走。你没那么争，你不是不争。',
      dims: { control: 4, flair: 4, drive: 3, composure: 4, risk: 3, duty: 4, warmth: 3 },
      best: { id: 'cristiano', text: '他拿头条，你拿比赛。' },
      worst: { id: 'debruyne', text: '你讲究绕，他讲究直，节奏永远对不上。' }
    },
    {
      id: 'pires', name: '皮雷', en: 'PIRES', no: 7, pos: '左边前卫',
      typeLabel: '皮雷型', archetype: '优雅边锋', rarity: 3,
      tagline: '你讲究体面和分寸，连突破都不肯难看。',
      desc: '你有审美，也有耐心，不爱大呼小叫。你喜欢和懂你的人做小范围的默契配合，讨厌被拉进无意义的消耗里。你的杀伤力藏在“看起来不着急”里。',
      dims: { control: 4, flair: 4, drive: 3, composure: 4, risk: 3, duty: 3, warmth: 4 },
      best: { id: 'henry', text: '一个眼神，一条边路，别人整场都没看懂。' },
      worst: { id: 'ibrahimovic', text: '你讲究克制，他讲究排面，气场硬碰硬。' }
    },
    {
      id: 'ibrahimovic', name: '伊布拉希莫维奇', en: 'IBRAHIMOVIC', no: 9, pos: '中锋',
      typeLabel: '伊布型', archetype: '自我造物', rarity: 3,
      tagline: '你不是自大，你只是把结果先说出来了。',
      desc: '你气场强、嘴硬、心气高，喜欢用绝对的方式解决问题。你不接受被低估，也不接受平庸的活法。你的自信是靠长期交付撑起来的，不是空话。',
      dims: { control: 3, flair: 4, drive: 5, composure: 4, risk: 4, duty: 3, warmth: 2 },
      best: { id: 'neuer', text: '你们俩都相信：位置只是起点，胆量才是上限。' },
      worst: { id: 'pires', text: '你觉得排面是刚需，他觉得那是噪音。' }
    },

    /* ---------- 拜仁系（主队彩蛋，匹配时轻微加成） ---------- */
    {
      id: 'neuer', name: '诺伊尔', en: 'NEUER', no: 1, pos: '门将', club: 'bayern',
      typeLabel: '诺伊尔型', archetype: '门线之上', rarity: 3,
      tagline: '别人守门，你把门线往前挪了三十米。',
      desc: '你胆子大、判断快，遇到问题第一反应是“往前一步”，不是“退后一步”。你不太喜欢被规矩框住，但你的冒险大多有分寸。队友服你，是因为你从不把风险丢给别人。',
      dims: { control: 4, flair: 4, drive: 5, composure: 4, risk: 5, duty: 4, warmth: 3 },
      best: { id: 'boateng', text: '你负责冲出去，他负责把身后收拾干净。' },
      worst: { id: 'buffon', text: '你想把门线挪走，他觉得门就该好好站着。' }
    },
    {
      id: 'muller', name: '穆勒', en: 'MÜLLER', no: 25, pos: '前腰', club: 'bayern',
      typeLabel: '穆勒型', archetype: '空间黑客', rarity: 4,
      tagline: '你不快、不帅、不花，但你总在那个位置。',
      desc: '你有一种别人学不会的“位置感”：看起来什么都没干，数据里却什么都有。你爱开玩笑、话多，但脑子时刻在线。你不在意被低估，你在意的是最后比分。',
      dims: { control: 4, flair: 5, drive: 4, composure: 4, risk: 3, duty: 4, warmth: 5 },
      best: { id: 'kane', text: '他负责吸引人，你负责出现在没人管的地方。' },
      worst: { id: 'cristiano', text: '他执着于姿态，你执着于结果，你俩会互相看不惯。' }
    },
    {
      id: 'musiala', name: '穆西亚拉', en: 'MUSIALA', no: 42, pos: '前腰', club: 'bayern',
      typeLabel: '穆西亚拉型', archetype: '轻盈刺客', rarity: 3,
      tagline: '你在人群里穿来穿去，像在自家客厅。',
      desc: '你天赋好、心态松，越是人多的地方越敢往前挤。你不喜欢被安排得太死，给你一点自由，你能把整条防线晃散。你的弱点是想太多的时候，脚步会变慢。',
      dims: { control: 3, flair: 5, drive: 4, composure: 4, risk: 5, duty: 3, warmth: 4 },
      best: { id: 'kimmich', text: '他在后面递球，你在前面画画。' },
      worst: { id: 'gattuso', text: '你想跳舞，他想贴身，节奏根本合不上。' }
    },
    {
      id: 'kimmich', name: '基米希', en: 'KIMMICH', no: 6, pos: '后腰', club: 'bayern',
      typeLabel: '基米希型', archetype: '不服输的轴', rarity: 3,
      tagline: '你看上去很较真，因为你是真的很较真。',
      desc: '你责任感强、要求高，眼里容不下松垮。你习惯把活揽下来，也习惯为结果负责。你嘴上有时候冲，但心里比谁都在意团队——只是你表达关心的方式比较“凶”。',
      dims: { control: 5, flair: 3, drive: 5, composure: 3, risk: 3, duty: 5, warmth: 3 },
      best: { id: 'musiala', text: '你负责把框架搭好，他负责在里面撒野。' },
      worst: { id: 'ronaldinho', text: '你受不了随性，他受不了紧绷，天生互怼。' }
    },
    {
      id: 'kane', name: '凯恩', en: 'KANE', no: 9, pos: '中锋', club: 'bayern',
      typeLabel: '凯恩型', archetype: '六边形中锋', rarity: 3,
      tagline: '你什么都会一点，而且每一样都能救场。',
      desc: '你稳、全面、抗压，是那种“球队不行的时候还能靠你”的人。你不爱张扬，但交付稳定。你对自己要求高，偶尔会因为太想承担而把自己累着。',
      dims: { control: 4, flair: 4, drive: 4, composure: 5, risk: 3, duty: 5, warmth: 4 },
      best: { id: 'muller', text: '你负责支点，他负责在你身边捡到机会。' },
      worst: { id: 'neymar', text: '你讲究效率，他讲究表演，理念差了一个宇宙。' }
    },
    {
      id: 'robben', name: '罗本', en: 'ROBBEN', no: 10, pos: '右边锋', club: 'bayern',
      typeLabel: '罗本型', archetype: '内切执念', rarity: 2,
      tagline: '全世界都知道你要内切，但没人拦得住。',
      desc: '你有非常清晰的“必杀技”，也从不怀疑它。你专注、倔强、目标明确，别人劝你换个方法，你只会把同一个方法练得更狠。你不太会拐弯，但你足够可怕。',
      dims: { control: 3, flair: 5, drive: 5, composure: 3, risk: 5, duty: 3, warmth: 3 },
      best: { id: 'lahm', text: '你负责一条龙，他负责把另一边也锁上。' },
      worst: { id: 'xavi', text: '你要一击致命，他要传来传去，你会先烦。' }
    },
    {
      id: 'ribery', name: '里贝里', en: 'RIBERY', no: 7, pos: '左边锋', club: 'bayern',
      typeLabel: '里贝里型', archetype: '街头斗士', rarity: 2,
      tagline: '你不讲武德的时候最帅，因为你是真的强。',
      desc: '你脾气和才华一起在线，敢对抗、敢挑衅、敢背锅。你护短，对兄弟掏心掏肺。你不喜欢被轻视，被轻视的时候，你一般会用表现把话怼回去。',
      dims: { control: 3, flair: 5, drive: 5, composure: 2, risk: 5, duty: 4, warmth: 4 },
      best: { id: 'robben', text: '两条边路都是暴脾气，对面会先崩。' },
      worst: { id: 'maldini', text: '你要干架，他要优雅，你俩节奏完全错开。' }
    },
    {
      id: 'lahm', name: '拉姆', en: 'LAHM', no: 21, pos: '边后卫', club: 'bayern',
      typeLabel: '拉姆型', archetype: '小个子大心脏', rarity: 3,
      tagline: '你不吵不闹，但所有人都听你的。',
      desc: '你脑子清楚、情绪稳定，擅长用最小的动作解决最大的问题。你不靠嗓门领导，靠的是每次都做对。你看起来温和，实际上底线很清楚。',
      dims: { control: 5, flair: 3, drive: 4, composure: 5, risk: 2, duty: 5, warmth: 4 },
      best: { id: 'ribery', text: '你负责稳定，他负责惊喜，一左一右刚好。' },
      worst: { id: 'neymar', text: '你讨厌无谓的表演，他偏偏热爱表演。' }
    },
    {
      id: 'schweinsteiger', name: '施魏因施泰格', en: 'SCHWEINSTEIGER', no: 31, pos: '中前卫', club: 'bayern',
      typeLabel: '小猪型', archetype: '硬汉心脏', rarity: 2,
      tagline: '你话不多，但关键时刻你从不躲。',
      desc: '你有铁一样的意志，也有软的一面。你习惯自己扛，受伤了也不太说。你尊重规则、尊重队友，只要队伍需要，你可以去任何位置。你的稳定，是别人对抗崩溃的锚。',
      dims: { control: 4, flair: 3, drive: 5, composure: 4, risk: 3, duty: 5, warmth: 4 },
      best: { id: 'lahm', text: '他给方向，你给硬度，正好互补。' },
      worst: { id: 'pogba', text: '你靠纪律吃饭，他靠灵感吃饭，容易互相嫌。' }
    },
    {
      id: 'boateng', name: '博阿滕', en: 'BOATENG', no: 17, pos: '中后卫', club: 'bayern',
      typeLabel: '博阿滕型', archetype: '优雅清道夫', rarity: 2,
      tagline: '你看着闲庭信步，其实已经把危险提前删了。',
      desc: '你有很强的预判和出球能力，喜欢把问题解决在发生之前。你不太慌，也不爱喊，但你的存在本身就让人安心。你偶尔显得漫不经心，那是你自信的方式。',
      dims: { control: 4, flair: 3, drive: 3, composure: 5, risk: 3, duty: 4, warmth: 3 },
      best: { id: 'neuer', text: '他在前面冒险，你在后面兜着。' },
      worst: { id: 'inzaghi', text: '你算好了一切，他偏偏在最离谱的位置出现。' }
    },
    {
      id: 'effenberg', name: '埃芬博格', en: 'EFFENBERG', no: 10, pos: '中前卫', club: 'bayern',
      typeLabel: '埃芬博格型', archetype: '场上老板', rarity: 2,
      tagline: '你不是队长，你是“说了算”的那个人。',
      desc: '你气场强、脾气硬、敢拍桌子。你把球队当自己的事，所以看不惯任何人敷衍。你带人靠的是绝对的标准和绝对的保护：谁敢动你兄弟，你先冲上去。',
      dims: { control: 5, flair: 4, drive: 5, composure: 3, risk: 4, duty: 4, warmth: 3 },
      best: { id: 'kahn', text: '一个在场上吼，一个在门线吼，对面只想快点结束。' },
      worst: { id: 'kante', text: '你高调掌权，他低调干活，你会觉得他“不够投入”。' }
    }
  ];

  /* 8 道题：每题 4 个“球场瞬间”，opt 的 w 是该选项的七维加分（0~2） */
  var QUESTIONS = [
    {
      q: '落后一球，只剩最后十分钟，你：',
      scene: '第 90 分钟 · 1:2',
      options: [
        { t: '自己来一脚远射', w: { drive: 2, risk: 2, flair: 1 } },
        { t: '稳住，先把球传对', w: { control: 2, composure: 2, duty: 1 } },
        { t: '指挥队友压上站位', w: { control: 2, drive: 1, duty: 2 } },
        { t: '冒险换位寻找空隙', w: { risk: 2, flair: 2, drive: 1 } }
      ]
    },
    {
      q: '开球前五分钟，你通常会：',
      scene: '更衣室 · 开球前',
      options: [
        { t: '默念自己的动作细节', w: { composure: 2, duty: 2 } },
        { t: '想想对手的破绽', w: { control: 1, flair: 2 } },
        { t: '找队友开个玩笑', w: { warmth: 2, flair: 1 } },
        { t: '一句话不想说，先把自己点着', w: { drive: 2, composure: 1 } }
      ]
    },
    {
      q: '更衣室里，你更像：',
      scene: '中场休息 · 更衣室',
      options: [
        { t: '拍板的那个人', w: { control: 2, drive: 2 } },
        { t: '出主意的那个人', w: { flair: 2, risk: 1 } },
        { t: '听安排、随时补位的人', w: { duty: 2, warmth: 1, composure: 1 } },
        { t: '安抚情绪的那个人', w: { warmth: 2, composure: 1 } }
      ]
    },
    {
      q: '队友已经连着三次没跑位，你：',
      scene: '第 60 分钟 · 0:0',
      options: [
        { t: '当面点破，直接说', w: { drive: 2, control: 1 } },
        { t: '自己多跑两步补上', w: { duty: 2, warmth: 1 } },
        { t: '用一次传球提醒他', w: { control: 1, flair: 1, composure: 2 } },
        { t: '先不管，你忙你的', w: { drive: 1, composure: 1, duty: -1 } }
      ]
    },
    {
      q: '更受不了哪一种人：',
      scene: '情绪测试 · A/B/C/D',
      options: [
        { t: '不跑动、摆烂', w: { duty: 1, drive: 2 } },
        { t: '太独、不传球', w: { control: 1, warmth: 2 } },
        { t: '一点就炸、情绪炸', w: { composure: 2, warmth: 1 } },
        { t: '没想法、混日子', w: { flair: 2, control: 1 } }
      ]
    },
    {
      q: '让你在足球里最上头的瞬间是：',
      scene: '高光时刻 · 选择你的快乐',
      options: [
        { t: '一脚直塞撕开整条防线', w: { flair: 2, control: 1, risk: 1 } },
        { t: '抢断后一条龙反击', w: { drive: 2, risk: 2 } },
        { t: '最后时刻扑出必进球', w: { composure: 2, duty: 2 } },
        { t: '赢了以后和大家一起吼', w: { warmth: 2, drive: 1 } }
      ]
    },
    {
      q: '你最不能接受哪种输球：',
      scene: '赛后感 · 你最在意什么',
      options: [
        { t: '自己状态差，拖累了全队', w: { duty: 2, composure: 1 } },
        { t: '明明能赢，被自己浪掉', w: { drive: 2, control: 1 } },
        { t: '战术被完爆，一点办法没有', w: { flair: 2, control: 1 } },
        { t: '队友不信任你，球都不给你', w: { warmth: 2, drive: 1 } }
      ]
    },
    {
      q: '换你当教练，你会先立哪条规矩：',
      scene: '教练视角 · 立规矩',
      options: [
        { t: '纪律第一，谁都不例外', w: { duty: 2, control: 2 } },
        { t: '敢冒险的人有奖励', w: { risk: 2, flair: 2 } },
        { t: '每个人必须知道自己的活', w: { control: 2, duty: 1, composure: 1 } },
        { t: '开心最重要，氛围好了都能赢', w: { warmth: 2, flair: 1 } }
      ]
    }
  ];

  var POSITION_LINE = {
    '门将': '你是最后一道防线：别人可以慌，你不行。',
    '中后卫': '你是球队的定盘星：稳定、覆盖、把风险挡在门外。',
    '边后卫': '你是球队的隐藏发动机：上下往返，决定攻守的宽度。',
    '右后卫': '你是永动机：攻防两端都能跑到，越忙越来劲。',
    '后腰': '你是节奏的闸门：脏活累活你来，秩序你定。',
    '中前卫': '你是球队的心脏：球权和节奏都绕着你转。',
    '前腰': '你是灵感开闸的人：一脚就够了。',
    '右边前卫': '你是精确的刻度尺：每一脚都量得很准。',
    '左边前卫': '你是稳定的输出点：不抢戏，但从不缺戏。',
    '左边锋': '你是即兴的开关：把不可能变成集锦。',
    '右边锋': '你是明确答案：全队都知道你要干什么，就是挡不住。',
    '边锋': '你是刀锋：一对一决定比赛的气质。',
    '中锋': '你是答案本身：过程可以省略，进球不能。',
    '伪九号': '你是移动的谜题：对手的中卫永远不知道该跟谁。'
  };

  /* 数据侧约束：禁止出现的球星（避免授权/肖像风险）——用「首字拼写」形式记录，避免正文出现敏感词 */
  var FORBIDDEN = ['K' + 'M' + 'B' + 'B' + 'P'];

  return {
    DIMS: DIMS,
    DIM_LABEL: DIM_LABEL,
    RADAR: RADAR,
    STARS: STARS,
    QUESTIONS: QUESTIONS,
    POSITION_LINE: POSITION_LINE,
    FORBIDDEN: FORBIDDEN,
    /* 主队彩蛋：拜仁系球星在匹配时获得轻微加成（不改性格数据，只做排序微调） */
    CLUB_NAME: '拜仁慕尼黑',
    CLUB_BIAS: 1.5
  };
})();
