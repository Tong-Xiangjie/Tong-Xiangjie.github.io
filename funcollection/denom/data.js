// ==================== funcollection/denom/data.js ====================
// 面额大观数据

const denomItems = [
  { year: 1939, denom: '1分', name: '中央银行1939年法币券（美商永宁版）', krause: 'Pick# 224', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/001-zyyh1939.jpg' },
  { year: 1940, denom: '1分', name: '厦门劝业银行1940年日伪纸币', krause: 'Pick# S1655', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/001-aib1940.jpg' },
  { year: 1949, denom: '1分', name: '广东省银行1949年大洋票（中华书局版）', krause: 'Pick# S2452', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/001-kpb1949.jpg' },
  { year: 1949, denom: '1分', name: '贵州省银行1949年银元辅币券（中央重庆版）', krause: 'Pick# S2461', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/16204290.jpg' },
  
  { year: 1949, denom: '2分', name: '海南银行1949年银元券（香港版）', krause: 'Pick# S1452', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/002-thnb1949.jpg' },
  
  { year: 1939, denom: '5分', name: '中央银行1939年法币券（美商永宁版）', krause: 'Pick# 225', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/005-zyyh1939.jpg' },
  { year: 1949, denom: '5分', name: '贵州省银行1949年银元辅币券（中央重庆版）', krause: 'Pick# S2462', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/16204291.jpg' },
  { year: 1949, denom: '5分', name: '海南银行1949年银元券（香港版）', krause: 'Pick# S1453', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/005-thnb1949.jpg' },
  
  { year: 1924, denom: '1角', name: '中央银行1924年兑换券（美钞版）', krause: 'Pick# 193', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/01-zyyh1924.jpg' },
  { year: 1931, denom: '1角', name: '中央银行1931年兑换券（中华书局版）', krause: 'Pick# 202', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/01-zyyh1931.jpg' },
  { year: 1934, denom: '1角', name: '广东省银行1934年银毫券（新华版）', krause: 'Pick# S2431', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/26835261.jpg' },
  { year: 1940, denom: '1角', name: '中央储备银行1940年中储券', krause: 'Pick# J3', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/01-crbc1940.jpg' },
  { year: 1946, denom: '1角', name: '中央银行1946年金圆券（德纳罗版）', krause: 'Pick# 395', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/01-zyyh1946.jpg' },
  { year: 1949, denom: '1角', name: '贵州省银行1949年银元辅币券（中央重庆版）', krause: 'Pick# S2463', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/16204292.jpg' },
  { year: 1979, denom: '1角', name: '1979年外汇兑换券', krause: 'Pick# FX1', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/01-fec.jpg' },
  
  { year: 1931, denom: '2角', name: '中央银行1931年兑换券（中华书局版）', krause: 'Pick# 203', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/02-zyyh1931.jpg' },
  { year: 1940, denom: '2角', name: '厦门劝业银行1940年日伪纸币', krause: 'Pick# S1657', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/02-aib1940.jpg' },
  { year: 1980, denom: '2角', name: '第四套人民币', krause: 'Pick# 882', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/02-rmb4.jpg' },
  
  { year: 1940, denom: '5角', name: '厦门劝业银行1940年日伪纸币', krause: 'Pick# S1658', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/05-aib1940.jpg' },
  { year: 1949, denom: '5角', name: '广东省银行1949年大洋票（中华书局版）', krause: 'Pick# S2455', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/05-kpb1949.jpg' },
  { year: 1949, denom: '5角', name: '江西省银行1949年银元辅币券（江西合群版）', krause: 'Pick# S1089E', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/2132896-006.jpg' },
  
  { year: 1919, denom: '½元', name: '财政部定期有利国库券', krause: 'Pick# 626', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/27104092.jpg' },
  
  { year: 1919, denom: '1元', name: '财政部定期有利国库券', krause: 'Pick# 627', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/27104091.jpg' },
  { year: 1921, denom: '1元', name: '震义银行1921年兑换券（美钞版）', krause: 'Pick# S253', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/27171407.jpg' },
  { year: 1936, denom: '1元', name: '中央银行1936年法币券（中华书局版）', krause: 'Pick# 211', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/1-zyyh1936-chb.jpg' },
  { year: 1936, denom: '1元', name: '中央银行1936年法币券（德纳罗版）', krause: 'Pick# 212', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/1-zyyh1936-tdlr.jpg' },
  { year: 1941, denom: '1元', name: '中国农民银行1941年法币券（德纳罗版）', krause: 'Pick# 474', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/27104089.jpg' },
  { year: 1943, denom: '1元', name: '中央储备银行1943年中储券', krause: 'Pick# J19', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/1-crbc1943.jpg' },
  { year: 1946, denom: '1元', name: '战后旧台币', krause: 'Pick# 1935', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/tw1-1946.jpg' },
  { year: 1949, denom: '1元', name: '金门地区专用钞券', krause: 'Pick# R101', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/twjm1-1949.jpg' },
  { year: 1949, denom: '1元', name: '广东省银行1949年大洋票（中华书局版）', krause: 'Pick# S2456', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/1-kpb1949.jpg' },
  { year: 1959, denom: '1元', name: '1959年四川省地方经济建设公债', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/1-1959sichuan.jpg' },
  { year: 1960, denom: '1元', name: '第三套人民币', krause: 'Pick# 874', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/1-1960rmb.jpg' },
  { year: 1961, denom: '1元', name: '第一套横式新台币', krause: 'Pick# 1971', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/tw1-1961.jpg' },
  { year: 1982, denom: '1元', name: '1982年国库券', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/1-1982gkq.jpg' },
  
  { year: 1914, denom: '5元', name: '交通银行1914年国币券（美钞版）', krause: 'Pick# 117', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/5-jtyh1914.jpg' },
  { year: 1936, denom: '5元', name: '中央银行1936年法币券（德纳罗版）', krause: 'Pick# 213', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/5-zyyh1936-tdlr.jpg' },
  { year: 1937, denom: '5元', name: '中国银行1937年法币券（德纳罗版）', krause: 'Pick# 80', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/5-boc1937.jpg' },
  { year: 1940, denom: '5元', name: '中央储备银行1940年中储券', krause: 'Pick# J10', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/5-crbc1940.jpg' },
  { year: 1941, denom: '5元', name: '中央银行1941年法币券（德纳罗版背黄鹤楼）', krause: 'Pick# 235', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/5-zyyh1941-tdlr-hhl.jpg' },
  { year: 1946, denom: '5元', name: '战后旧台币', krause: 'Pick# 1936', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/27171408.jpg' },
  { year: 1949, denom: '5元', name: '广东省银行1949年大洋票（中华书局版）', krause: 'Pick# S2457', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/5-kpb1949.jpg' },
  { year: 1961, denom: '5元', name: '第一套横式新台币', krause: 'Pick# 1972', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/tw5-1961.jpg' },
  { year: 1982, denom: '5元', name: '1982年国库券', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/5-1982gkq.jpg' },
  { year: 1983, denom: '5元', name: '1983年国库券', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/5-1983gkq.jpg' },
  { year: 1991, denom: '5元', name: '1991年国库券', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/5-1991gkq.jpg' },
  
  { year: 1914, denom: '10元', name: '交通银行1914年国币券（美钞版）', krause: 'Pick# 118', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/10-jtyh1914.jpg' },
  { year: 1921, denom: '10元', name: '震义银行1921年兑换券（美钞版）', krause: 'Pick# S255', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/10-zhenyi.jpg' },
  { year: 1923, denom: '10元', name: '财政部平市官钱局1923年铜元票', krause: 'Pick# 612', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/21334203.jpg' },
  { year: 1936, denom: '10元', name: '中央银行1936年法币券（华德路版）', krause: 'Pick# 218', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/10-zyyh1936-w&s.jpg' },
  { year: 1937, denom: '10元', name: '中国银行1937年法币券（德纳罗版）', krause: 'Pick# 81', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/10-boc1937.jpg' },
  { year: 1940, denom: '10元', name: '中国银行1940年法币券（美钞版）', krause: 'Pick# 85', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/10-boc1940.jpg' },
  { year: 1940, denom: '10元', name: '中央储备银行1940年中储券', krause: 'Pick# J12', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/10-crbc1940.jpg' },
  { year: 1943, denom: '10元', name: '中央储备银行1943年中储券', krause: 'Pick# J20', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/10-crbc1943.jpg' },
  { year: 1968, denom: '10元', name: '第一套横式新台币', krause: 'Pick# 1970', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/tw10-1968.jpg' },
  { year: 1980, denom: '10元', name: '渣打银行港币（1980年版）', krause: 'Pick# 77', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/hk10-sc1981.jpg' },
  { year: 1981, denom: '10元', name: '大西洋银行澳门币（1981年版）', krause: 'Pick# 59', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/am10-bnu1984.jpg' },
  { year: 1989, denom: '10元', name: '1989年国库券', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/10-1989gkq.jpg' },
  { year: 1991, denom: '10元', name: '1991年国库券', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/10-1991gkq.jpg' },
  { year: 2001, denom: '10元', name: '中国银行澳门币（2001年版）', krause: 'Pick# 101', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/am10-boc2001.jpg' },
  { year: 2001, denom: '10元', name: '大西洋银行澳门币（2001年版）', krause: 'Pick# 76', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/am10-bnu2001.jpg' },
  { year: 2012, denom: '10元', name: '澳门生肖贺岁钞', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/am10-amsx.jpg' },
  
  { year: 1930, denom: '20元', name: '中央银行1930年关金券（美钞版）', krause: 'Pick# 328', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/18542301.jpg' },
  { year: 1990, denom: '20元', name: '大西洋银行澳门币（1990年版）', krause: 'Pick# 66', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/26680031.jpg' },
  { year: 1995, denom: '20元', name: '中国银行澳门币（1995年版）', krause: 'Pick# 103', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/22339799.jpg' },
  
  { year: 1936, denom: '50元', name: '中央银行1936年法币券（华德路版）', krause: 'Pick# 219', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/23632821.jpg' },
  { year: 1972, denom: '50元', name: '第三套横式新台币', krause: 'Pick# 1982', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/tw50-1972.jpg' },
  { year: 1999, denom: '50元', name: '新台币发行五十周年纪念钞', krause: 'Pick# 1990', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/tw50-1999.jpg' },
  { year: 1999, denom: '50元', name: '庆祝中华人民共和国成立50周年纪念钞', krause: 'Pick# 891', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/50-1999jg.jpg' },
  
  { year: 1936, denom: '100元', name: '中央银行1936年法币券（华德路版）', krause: 'Pick# 350', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/100-zyyh1936-w&s.jpg' },
  { year: 1938, denom: '100元', name: '侵华日军军用手票1938年丙号券', krause: 'Pick# M29', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/100-ww2-jp-cn-1938.jpg' },
  { year: 1946, denom: '100元', name: '战后旧台币（中央版）', krause: 'Pick# 1939', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/27171409.jpg' },
  { year: 1949, denom: '100元', name: '广东省银行1949年大洋票（中华书局版）', krause: 'Pick# S2459', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/100-kpb1949.jpg' },
  { year: 1991, denom: '100元', name: '1991年国库券', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/100-1991gkq.jpg' },
  { year: 2000, denom: '100元', name: '第五套横式新台币', krause: 'Pick# 1993', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/tw100-2000.jpg' },
  { year: 2012, denom: '100元', name: '香港纪念中国银行成立一百周年纪念钞', krause: 'Pick# 346', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/hk100-boc2012comm.jpg' },
  
  { year: 1945, denom: '1000元', name: '中央银行1945年法币券（美商保安版）', krause: 'Pick# 290', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/2515511-059.jpg' },
  
  { year: 2001, denom: '2000元', name: '第五套横式新台币', krause: 'Pick# 1995', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/26626180.jpg' },
  
  { year: 1954, denom: '10000元', name: '1954年国家经济建设公债', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/1w-1954.jpg' },
  { year: 1955, denom: '10000元', name: '1955年国家经济建设公债', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/1w-1955.jpg' },
  
  { year: 1954, denom: '20000元', name: '1954年国家经济建设公债', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/2w-1954.jpg' },
  { year: 1955, denom: '20000元', name: '1955年国家经济建设公债', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/2w-1955.jpg' },
  
  { year: 1948, denom: '25000元', name: '中央银行1948年关金券（中央版）', krause: 'Pick# 366', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/22112059.jpg' },
  
  { year: 1954, denom: '50000元', name: '1954年国家经济建设公债', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/5w-1954.jpg' },
  { year: 1955, denom: '50000元', name: '1955年国家经济建设公债', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/5w-1955.jpg' },
  
  { year: 1954, denom: '100000元', name: '1954年国家经济建设公债', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/10w-1954.jpg' },
  { year: 1955, denom: '100000元', name: '1955年国家经济建设公债', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/10w-1955.jpg' },
  
  { year: 1954, denom: '500000元', name: '1954年国家经济建设公债', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/50w-1954.jpg' },
  { year: 1955, denom: '500000元', name: '1955年国家经济建设公债', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/50w-1955.jpg' },
  
  { year: 1955, denom: '1000000元', name: '1955年国家经济建设公债', krause: 'Pick# Unlisted', yearImg: 'https://tong-xiangjie.github.io/funcollection/denom/images/100w-1955.jpg' }
];

const specialDenomMeta = {
    id: 'denom',
    name: '面额大观',
    dataKey: 'denomData',
    slogan: '元角分厘，各载风华',
    groupBy: 'denom'
};
