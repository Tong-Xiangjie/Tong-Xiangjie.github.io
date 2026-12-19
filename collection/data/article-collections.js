// ==================== 文章合集（文集）配置 ====================
//
// 这个文件是**手动维护**文章归类的唯一入口，改完刷新页面就生效。
//
// 规则：
//   · 一个对象 = 一个合集（文集）。**数组顺序就是侧栏顺序**，想调整顺序就整段挪。
//   · articles 里写的是文章正文的文件名（readmes/ 下的那个 .html）。
//     **数组顺序就是列表里的顺序**，想调顺序就挪那一行。
//   · 增：往对应合集里加一行文件名；减：删掉那一行（或整段删掉这个合集）。
//   · 新合集直接在最外层加一个 { id, name, articles: [...] }，id 用英文小写即可。
//   · 没出现在这个文件里的文章不会消失：它仍按 readme 上的 column 归类，
//     什么都没标的落到最后的「未归类文章」。
//   · 行尾注释是文章标题，只为方便手改，可以随便删。
//
// ⚠️ 同一份正文被多个品种引用时（冬奥钞冰上/雪上共用一篇公告），只写一次。
//
window.ARTICLE_COLLECTIONS = [
  {
    id: 'release',
    name: '发行公告',
    articles: [
      'readmes/2019_taishan_release.html',   // 世界文化和自然遗产——泰山普通纪念币发行公告
      'readmes/2021_cpc100years_release.html',   // 中国共产党成立100周年纪念币发行公告
      'readmes/2021_beijing2022_coins_release.html',   // 第24届冬季奥林匹克运动会纪念币发行公告
      'readmes/2023_sanjiangyuan_giantpanda_release.html',   // 三江源国家公园纪念币发行公告
      'readmes/2024_northeast_tiger_leopard_release.html',   // 东北虎豹国家公园纪念币发行公告
      'readmes/2025_hainan_rainforest_release.html',   // 海南热带雨林国家公园纪念币发行公告
      'readmes/2026_wuyishan_release.html',   // 武夷山国家公园纪念币发行公告
      'readmes/2025_kangri80_release.html',   // 中国人民抗日战争暨世界反法西斯战争胜利80周年纪念币发行公告
      'readmes/2021_beijing2022_notes_release.html',   // 第24届冬季奥林匹克运动会纪念钞发行公告
      'readmes/2023_jingju_sheng_release.html',   // 中国京剧艺术——生角纪念币发行公告
      'readmes/dragon_release.html',   // 龙年贺岁纪念钞发行公告
      'readmes/2024_jingju_dan_release.html',   // 中国京剧艺术——旦角纪念币发行公告
      'readmes/snake_release.html',   // 蛇年贺岁纪念钞发行公告
      'readmes/2025_jingju_jing_release.html',   // 中国京剧艺术——净角纪念币发行公告
      'readmes/horse_release.html',   // 马年贺岁纪念钞发行公告
      'readmes/2026_jiangzemin100_release.html',   // 江泽民诞辰100周年纪念币发行公告
      'readmes/2026_jingju_chou_release.html',   // 中国京剧艺术——丑角纪念币发行公告
      'readmes/2027_dingwei_goat_release.html',   // 羊年贺岁纪念钞发行公告
    ]
  },
  {
    id: 'reprint',
    name: '转载文章',
    articles: [
      'readmes/amsx_2012.html',   // 中国银行龙年生肖贺岁钞
      'readmes/amsx_2013.html',   // 中国银行蛇年生肖贺岁钞
      'readmes/amsx_2014.html',   // 中国银行马年生肖贺岁钞
      'readmes/amsx_2015.html',   // 中国银行羊年生肖贺岁钞
      'readmes/amsx_2016.html',   // 中国银行猴年生肖贺岁钞
      'readmes/amsx_2017.html',   // 中国银行鸡年生肖贺岁钞
      'readmes/amsx_2018.html',   // 中国银行狗年生肖贺岁钞
      'readmes/amsx_2019.html',   // 中国银行猪年生肖贺岁钞
      'readmes/amsx_2020.html',   // 中国银行鼠年生肖贺岁钞
      'readmes/amsx_2021.html',   // 中国银行牛年生肖贺岁钞
      'readmes/amsx_2022.html',   // 中国银行虎年生肖贺岁钞
      'readmes/amsx_2023.html',   // 中国银行兔年生肖贺岁钞
    ]
  },
  {
    id: 'travel',
    name: '“跟着纸币游中国”系列',
    articles: [
      'readmes/20260625_zhonghuashijitan.html',   // 跟着纸币游中国 | 中华世纪坛
      'readmes/20260718_yanghangdalou.html',   // 跟着纸币游中国 | 中国人民银行总行大楼
      'readmes/20260807_shenzhenzhan.html',   // 跟着纸币游中国 | 深圳火车站
    ]
  },
];
