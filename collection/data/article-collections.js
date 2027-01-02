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
//     什么都没标的落到最后的「未归类文章」（这一项由代码自动补，不用写在这里）。
//   · 行尾注释是文章标题，只为方便手改，可以随便删。
//
// 折叠：想在某一行里把同系列的几篇收起来，需要在那几篇的 readme 上都写同一个
//   group（显示名就是它）+ groupOrder（组内顺序，通常用年份）。同组 ≥2 篇才会折叠，
//   且只作用于同一个分类路径下的文章；有搜索关键词时一律展开。
//
// ⚠️ 同一份正文被多个品种引用时（冬奥钞冰上/雪上共用一篇公告），只写一次。
//
window.ARTICLE_COLLECTIONS = [
  {
    id: 'release',
    name: '发行公告',
    articles: [
      'readmes/2019_taishan_release.html',   // 2019 世界文化和自然遗产——泰山普通纪念币
      'readmes/2021_cpc100years_release.html',   // 2021 中国共产党成立100周年纪念币
      'readmes/2021_beijing2022_coins_release.html',   // 2021 第24届冬季奥林匹克运动会纪念币
      'readmes/2021_beijing2022_notes_release.html',   // 2021 第24届冬季奥林匹克运动会纪念钞
      'readmes/2023_sanjiangyuan_giantpanda_release.html',   // 2023 三江源国家公园纪念币
      'readmes/2023_jingju_sheng_release.html',   // 2023 中国京剧艺术——生角纪念币
      'readmes/dragon_release.html',   // 2024 龙年贺岁纪念钞
      'readmes/2024_northeast_tiger_leopard_release.html',   // 2024 东北虎豹国家公园纪念币
      'readmes/2024_jingju_dan_release.html',   // 2024 中国京剧艺术——旦角纪念币
      'readmes/snake_release.html',   // 2025 蛇年贺岁纪念钞
      'readmes/2025_hainan_rainforest_release.html',   // 2025 海南热带雨林国家公园纪念币
      'readmes/2025_kangri80_release.html',   // 2025 中国人民抗日战争暨世界反法西斯战争胜利80周年纪念币
      'readmes/2025_jingju_jing_release.html',   // 2025 中国京剧艺术——净角纪念币
      'readmes/horse_release.html',   // 2026 马年贺岁纪念钞
      'readmes/2026_wuyishan_release.html',   // 2026 武夷山国家公园纪念币
      'readmes/2026_jiangzemin100_release.html',   // 2026 江泽民诞辰100周年纪念币
      'readmes/2026_jingju_chou_release.html',   // 2026 中国京剧艺术——丑角纪念币
      'readmes/2027_dingwei_goat_release.html',   // 2027 羊年贺岁纪念钞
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
      'readmes/japan_military_east_asia_zhihu.html',   // 战争白条——日本军票1（东亚战场篇）
      'readmes/japan_military_southeast_asia_and_the_pacific_zhihu.html',   // 战争白条——日本军票2（东南亚及太平洋战场篇）
      'readmes/albania_zhihu_Haneda_Leonn.html',   // 中国代印之阿尔巴尼亚列克
      'readmes/fec_history_paper.html',   // 一篇浅薄的论文：从外汇兑换券看我国改革开放初期的制度转型
      'readmes/2nd_Series_RMB_Taiwan_Counterfeit_Money_zhihu.html',   // 台湾当局的人民币伪钞计划
      'readmes/republic_1914_5_yuan_fake_note_zhihu_lee.html',   // 民国三年版交通银行伍圆券精制版假钞分析
      'readmes/spb_fake_banknote.txt',   // 买到低仿假币，遗憾离场
    ]
  },
  {
    id: 'catalog',
    name: '图鉴',
    articles: [
      'readmes/mo_boc_0000.html',   // 新时期中国银行纸币——澳门币
      'readmes/mo_boc_1995.html',   // 中国银行1995版澳门元钞票
      'readmes/mo_boc_1995_10.html',   // 中国银行1995版澳门元钞票（10元面值，不流通）
      'readmes/mo_boc_1996.html',   // 中国银行1996版澳门元钞票
      'readmes/mo_boc_1997.html',   // 中国银行1997版澳门元钞票
      'readmes/mo_boc_1999.html',   // 中国银行1999版澳门元钞票
      'readmes/mo_boc_2001.html',   // 中国银行2001版澳门元钞票
      'readmes/mo_boc_2002.html',   // 中国银行2002版澳门元钞票
      'readmes/mo_boc_2003.html',   // 中国银行2003版澳门元钞票
      'readmes/mo_boc_2008.html',   // 中国银行2008版澳门元钞票
      'readmes/mo_boc_2020.html',   // 中国银行2020版澳门元钞票
      'readmes/hk_boc_1994.html',   // 新时期中国银行纸币——港币
      'readmes/macau_boc100years.html',   // 纪念中国银行成立一百周年澳门币
      'readmes/macau_aoyun2008.html',   // 奥林匹克运动会澳门元纪念钞
      'readmes/macau_huigui20.html',   // 庆祝澳门回归祖国二十周年主题钞票
      'readmes/macau_dongao.html',   // 庆祝第24届冬季奥林匹克运动会主题钞票
      'readmes/republic_signatures_on_notes.html',   // 民国纸币签名人物图鉴 | 中央银行篇
      'readmes/republic_signatures_on_notes_editions.html',   // 民国纸币签名版别图鉴 | 中央银行篇
      'readmes/republic_signatures_on_notes_editions_boc.html',   // 民国纸币签名版别图鉴 | 中国银行篇
      'readmes/republic_signatures_on_notes_editions_communications.html',   // 民国纸币签名版别图鉴 | 交通银行篇
      'readmes/republic_signatures_on_notes_editions_crbc.html',   // 民国纸币签名版别图鉴 | 中央储备银行篇
      'readmes/republic_signatures_on_notes_editions_fbc.html',   // 民国纸币签名版别图鉴 | 中国农民银行篇
      'readmes/republic_signatures_on_notes_editions_kpb.html',   // 民国纸币签名版别图鉴 | 广东省银行篇
      'readmes/republic_signatures_on_notes_editions_cibc.html',   // 民国纸币签名版别图鉴 | 震义银行篇
      'readmes/taiwan_index_of_taiwan_dollar.html',   // 台钞图录
      'readmes/banknote_size_rmb.html',   // 中国纸币尺寸 | 人民币
      'readmes/banknote_size_commemorative.html',   // 中国纸币尺寸 | 纪念钞
      'readmes/banknote_size_uncut.html',   // 中国纸币尺寸 | 连体钞
      'readmes/banknote_size_hk.html',   // 中国纸币尺寸 | 港币
      'readmes/banknote_size_macau.html',   // 中国纸币尺寸 | 澳门币（澳门元）
      'readmes/banknote_size_republic_central.html',   // 中国纸币尺寸 | 民国纸币 - 中央银行
      'readmes/banknote_size_republic_boc.html',   // 中国纸币尺寸 | 民国纸币 - 中国银行
      'readmes/banknote_size_republic_comm.html',   // 中国纸币尺寸 | 民国纸币 - 交通银行
      'readmes/banknote_size_republic_abc.html',   // 中国纸币尺寸 | 民国纸币 - 中国农民银行
      'readmes/banknote_size_republic_provincial.html',   // 中国纸币尺寸 | 民国纸币 - 地方省银行
      'readmes/banknote_size_republic_local.html',   // 中国纸币尺寸 | 民国纸币 - 官银钱号与商业银行
      'readmes/banknote_size_republic_soviet.html',   // 中国纸币尺寸 | 民国纸币 - 边区与解放区银行
      'readmes/banknote_size_republic_puppet.html'   // 中国纸币尺寸 | 民国纸币 - 伪政权与日伪银行
    ]
  },
  {
    id: 'research',
    name: '研究文章',
    articles: [
      'readmes/gkq_1.html',   // 浅谈国库券 | 一、概述和市场情况
      'readmes/gkq_2.html',   // 浅谈国库券 | 二、早期的分析（1981-1984）
      'readmes/gkq_3.html',   // 浅谈国库券 | 三、中期的分析（1985-1989）
      'readmes/gkq_4.html',   // 浅谈国库券 | 四、后期（1990-1991）
      'readmes/gkq_5.html',   // 浅谈国库券 | 五、大面值国库券（1992-1994）
      'readmes/gkq_6.html',   // 浅谈国库券 | 六、最后的国库券（1995-1997）
      'readmes/1960_fujianlocaldebt_1yuan.html',   // 福建省1960年地方经济建设公债1元券赏析
      'readmes/mfrc_1919_1yuan_grading.html',   // 同号段纸币评级得分情况
      'readmes/2nd_Series_RMB_About_Its_History_zhihu.html',   // 第二套人民币发行历史相关
      'readmes/2nd_Series_RMB_time_of_release_of_the_fen_note.html',   // 新中国一、二、五分纸币发行时间及背景
      'readmes/2nd_Series_RMB_Secret_Marks_Summary.html',   // 第二套人民币纸币暗记汇总
      'readmes/3rd_Series_RMB_Secret_Marks_Summary.html',   // 第三套人民币纸币暗记汇总
    ]
  },
  {
    id: 'ordinance',
    name: '法规条例',
    articles: [
      'readmes/pvpb_ordinance.txt',   // 一九五〇年第一期人民胜利折实公债条例
      'readmes/nedb_1954_ordinance.html',   // 一九五四年国家经济建设公债条例
      'readmes/nedb_1955_ordinance.html',   // 一九五五年国家经济建设公债条例
      'readmes/nedb_1956_ordinance.html',   // 一九五六年国家经济建设公债条例
      'readmes/nedb_1957_ordinance.html',   // 一九五七年国家经济建设公债条例
      'readmes/nedb_1958_ordinance.html',   // 一九五八年国家经济建设公债条例
      'readmes/lecb_ordinance.html',   // 中华人民共和国地方经济建设公债条例
      'readmes/lecb_sichuan_1959_ordinance.html',   // 四川省一九五九年地方经济建设公债发行办法
      'readmes/lecb_fujian_ordinance.html',   // 福建省地方经济建设公债条例
      'readmes/gkq_1982_ordinance.html',   // 中华人民共和国一九八二年国库券条例
      'readmes/mfrc_ibtn.html',   // 定期有利国库券章程
      'readmes/dscc_ordinance.txt',   // 兑取规则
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
