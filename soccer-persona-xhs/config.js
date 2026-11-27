/* 球场人格 · 配置
 * 上线后只需要改这里：把你部署好的地址填进 SHARE_BASE，
 * 分享链接、海报二维码就会统一指向它，手机一点就能打开。
 */
window.PITCH_CONFIG = {
  /* 例：'https://pitch-persona.netlify.app/'（结尾带斜杠） */
    SHARE_BASE: 'file:///C:/Users/haloc/Desktop/soccer-persona-xhs/index.html',

  /* 分享链接格式：'query' = index.html?p=result&r=...（推荐，手机端最稳）
   *             'hash'  = index.html#/result?r=...（旧格式兼容） */
  LINK_STYLE: 'query',

  /* 海报尺寸：true = 1080×1440（3:4，小红书封面比例）
   *           false = 1080×1920（9:16，适合朋友圈/群） */
  POSTER_34: true,

  /* 结果页“转发”时默认带上的一句话 */
  SHARE_TEMPLATE: '我测出来是「{type}」{percent}%，{archetype}，稀有度 {rarity}%。\n你像谁？测完 @ 我看是不是同一队。'
};
