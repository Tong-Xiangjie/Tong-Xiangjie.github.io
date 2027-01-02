const commemorativeData = {
    name: "纪念钞",
    icon: null,
    desc: "Commemorative Banknotes",
    readmes: [
        { title: "中国纸币尺寸 | 纪念钞", content: "file:readmes/banknote_size_commemorative.html" }
    ],
    // 详情页字段配置
    detailFields: [
        { key: "version", label: "冠字号码" },
        { key: "bank", label: "发行方" },
        { key: "denomination", label: "面值" },
        { key: "year", label: "发行年份" },
        { key: "issueDate", label: "发行日期" },
        { key: "issueQuantity", label: "发行量" },
        { key: "size", label: "标准尺寸" },
        { key: "actualSize", label: "实际尺寸" },
        { key: "wmk", label: "水印" },
        { key: "copyId", label: "评级证书编号" },
        { key: "condition", label: "评级分数" },
        { key: "price", label: "购入价格" },
        { key: "purchaseDate", label: "购入日期" },
        { key: "krause", label: "纸币目录编号" }
    ],
    series: [
        { 
            seriesName: "1988年 澳门格兰披治大奖赛35周年纪念钞",
            year: "1988",
            copies: [
                { 
                    copyId: 26626154, 
                    year: 1988,
                    purchaseDate: "2026年2月19日", 
                    price: "925元", 
                    bank: "大西洋银行", 
                    version: "KP04057", 
                    condition: "ACG 65E", 
                    krause: "64",
                    issueDate: "1988年11月",
                    issueQuantity: "1.2万",
                    size:"135mm * 70mm",
                    actualSize: "光学测量 134.96mm * 69.68mm",
                    remark: "我国纪念钞的鼻祖，发行量最少的一张", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/KP04057-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/KP04057-2.jpg",
                    // 完整八面图：ACG 出图，要拍就 8 张全齐 —— 这里是正/背之外的六张。
                    // ★ 键名以 img 开头是**必须**的：core.js 的 isSearchableField() 会把
                    //   /^img/i 的字段排除在"全字段搜索"之外；若叫 extraImgs 之类，
                    //   这 6 个 URL 会并进全字段匹配，搜 "jpg"/"tong-xiangjie" 会命中几乎全站。
                    // ★ 每类按 [正面, 背面] 排列，对应文件依次是 -3/-4、-5/-6、-7/-8。
                    imgExtra: {
                        sideLight: ["https://tong-xiangjie.github.io/notecollection/image/comm/KP04057-3.jpg",
                                    "https://tong-xiangjie.github.io/notecollection/image/comm/KP04057-4.jpg"],
                        transmit:  ["https://tong-xiangjie.github.io/notecollection/image/comm/KP04057-5.jpg",
                                    "https://tong-xiangjie.github.io/notecollection/image/comm/KP04057-6.jpg"],
                        uv:        ["https://tong-xiangjie.github.io/notecollection/image/comm/KP04057-7.jpg",
                                    "https://tong-xiangjie.github.io/notecollection/image/comm/KP04057-8.jpg"]
                    },
                    denomination: "澳门币10元",
                    wmk: "无水印/Without Watermark"
                }
            ] 
        },
        { 
            seriesName: "1999年 新台币发行五十周年纪念钞",
            year: "1999",
            copies: [
                { 
                    copyId: 26011878, 
                    year: 1999,
                    purchaseDate: "2025年10月2日", 
                    price: "56元", 
                    bank: "台湾银行", 
                    version: "A179021G", 
                    condition: "ACG 67E", 
                    krause: "1990",
                    issueDate: "1999年6月",
                    issueQuantity: "3000万",
                    remark: "", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/A179021G-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/A179021G-2.jpg",
                    denomination: "新台币50元",
                    wmk: "无水印/Without Watermark",
                    size: "166mm * 72mm"
                },
                { 
                    copyId: 27104081, 
                    year: 1999,
                    purchaseDate: "2026年7月17日", 
                    price: "65元", 
                    bank: "台湾银行", 
                    version: "B957417F", 
                    condition: "ACG 68E★", 
                    krause: "1990",
                    issueDate: "1999年6月",
                    issueQuantity: "3000万",
                    remark: "", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/B957417F-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/B957417F-2.jpg",
                    denomination: "新台币50元",
                    wmk: "无水印/Without Watermark",
                    size: "166mm * 72mm"
                },
                { 
                    copyId: 26992535, 
                    year: 1999,
                    purchaseDate: "2026年4月1日", 
                    price: "57元", 
                    bank: "台湾银行", 
                    version: "M698194E", 
                    condition: "ACG 66E", 
                    krause: "1990",
                    issueDate: "1999年6月",
                    issueQuantity: "3000万",
                    remark: "", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/M698194E-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/M698194E-2.jpg",
                    denomination: "新台币50元",
                    wmk: "无水印/Without Watermark",
                    size: "166mm * 72mm"
                }
            ] 
        },
        { 
            seriesName: "1999年 庆祝中华人民共和国成立50周年纪念钞",
            year: "1999",
            copies: [
                { 
                    copyId: 26011873, 
                    year: 1999,
                    purchaseDate: "2025年8月30日", 
                    price: "203元", 
                    bank: "中国人民银行", 
                    version: "J07529257", 
                    condition: "ACG 65E", 
                    krause: "891",
                    issueDate: "1999年9月20日",
                    issueQuantity: "6000万",
                    remark: "刚好是我的生日号", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J07529257-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J07529257-2.jpg",
                    denomination: "50元",
                    wmk: "天安门城楼/Tian'anmen",
                    size: "165mm * 80mm"
                },{ 
                    copyId: 25399800, 
                    year: 1999,
                    purchaseDate: "2026年2月1日", 
                    price: "278元", 
                    bank: "中国人民银行", 
                    version: "J51665987", 
                    condition: "ACG 67E", 
                    krause: "891",
                    issueDate: "1999年9月20日",
                    issueQuantity: "6000万",
                    remark: "顺子号", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J51665987-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J51665987-2.jpg",
                    denomination: "50元",
                    wmk: "天安门城楼/Tian'anmen",
                    size: "165mm * 80mm"
                },{ 
                    copyId: "1843785-048", 
                    year: 1999,
                    purchaseDate: "2026年9月1日", 
                    price: "280元", 
                    bank: "中国人民银行", 
                    version: "J59588448", 
                    condition: "PMG UNC", 
                    krause: "891",
                    issueDate: "1999年9月20日",
                    issueQuantity: "6000万",
                    remark: "签名版本+超级大号", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J59588448-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J59588448-2.jpg",
                    denomination: "50元",
                    wmk: "天安门城楼/Tian'anmen",
                    size: "165mm * 80mm"
                }
            ] 
        },
        { 
            seriesName: "2000年 迎接新世纪纪念钞",
            year: "2000",
            readme: {
                title: "跟着纸币游中国 | 中华世纪坛",
                content: "file:readmes/20260625_zhonghuashijitan.html",
                column: "travel"
            },
            copies: [
                { 
                    copyId: 26011874, 
                    year: 2000,
                    purchaseDate: "2025年9月25日", 
                    price: "1225元", 
                    bank: "中国人民银行", 
                    version: "J00344985", 
                    condition: "ACG 65E", 
                    krause: "902",
                    issueDate: "2000年11月28日",
                    issueQuantity: "1000万",
                    remark: "普通冠号", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J00344985-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J00344985-2.jpg",
                    // 完整八面图：正/背之外的六张（-3/-4 侧光、-5/-6 透光、-7/-8 荧光）
                    imgExtra: {
                        sideLight: ["https://tong-xiangjie.github.io/notecollection/image/comm/J00344985-3.jpg", "https://tong-xiangjie.github.io/notecollection/image/comm/J00344985-4.jpg"],
                        transmit:  ["https://tong-xiangjie.github.io/notecollection/image/comm/J00344985-5.jpg", "https://tong-xiangjie.github.io/notecollection/image/comm/J00344985-6.jpg"],
                        uv:        ["https://tong-xiangjie.github.io/notecollection/image/comm/J00344985-7.jpg", "https://tong-xiangjie.github.io/notecollection/image/comm/J00344985-8.jpg"]
                    },
                    denomination: "100元",
                    wmk: "数字“2000”/2000",
                    size: "165mm * 80mm",
                    actualSize: "光学测量 165.16mm * 80.23mm"
                },
                { 
                    copyId: "2333338-071", 
                    year: 2000,
                    purchaseDate: "2025年11月1日", 
                    price: "2050元", 
                    bank: "中国人民银行", 
                    version: "I00181114", 
                    condition: "PMG 67E", 
                    krause: "902*",
                    issueDate: "2000年11月28日",
                    issueQuantity: "1000万",
                    remark: "补号", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/I00181114-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/I00181114-2.jpg",
                    denomination: "100元",
                    wmk: "数字“2000”/2000",
                    size: "165mm * 80mm"
                }
            ] 
        },
        { 
            seriesName: "2008年 第29届奥林匹克运动会纪念钞",
            year: "2008",
            copies: [
                { 
                    copyId: "2229343-045", 
                    year: 2008,
                    purchaseDate: "2025年10月12日", 
                    price: "2360元", 
                    bank: "中国人民银行", 
                    version: "J04266645", 
                    condition: "PMG 67E", 
                    krause: "908",
                    issueDate: "2008年7月8日",
                    issueQuantity: "600万",
                    remark: "曾经的奥运钞王", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J04266645-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J04266645-2.jpg",
                    denomination: "10元",
                    wmk: "国家体育场（鸟巢）/Stadium",
                    size: "148.5mm * 72mm"
                }
            ] 
        },
        { 
            seriesName: "2008年 第29届奥林匹克运动会纪念钞（香港）",
            year: "2008",
            copies: [
                { 
                    copyId: 26011875, 
                    year: 2008,
                    purchaseDate: "2025年10月7日", 
                    price: "176元", 
                    bank: "中国银行（香港）", 
                    version: "762965", 
                    condition: "ACG 66E", 
                    krause: "340b",
                    issueDate: "2008年7月",
                    issueQuantity: "400万",
                    remark: "", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/762965-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/762965-2.jpg",
                    denomination: "港币20元",
                    wmk: "国家体育场（鸟巢）/Stadium",
                    size: "143mm * 71.5mm"
                }
            ] 
        },
        { 
            seriesName: "2008年 第29届奥林匹克运动会纪念钞（澳门）",
            year: "2008",
            readmes: [
                { title: "奥林匹克运动会澳门元纪念钞", content: "file:readmes/macau_aoyun2008.html" }
            ],
            copies: [
                { 
                    copyId: 26011876, 
                    year: 2008,
                    purchaseDate: "2025年10月7日", 
                    price: "245元", 
                    bank: "中国银行", 
                    version: "MO239989", 
                    condition: "ACG 66E", 
                    krause: "107a",
                    issueDate: "2008年7月",
                    issueQuantity: "400万",
                    remark: "", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/MO239989-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/MO239989-2.jpg",
                    denomination: "澳门币20元",
                    wmk: "国家体育场（鸟巢）/Stadium",
                    size: "143mm * 71.5mm"
                }
            ] 
        },
        { 
            seriesName: "2009年 渣打银行成立150周年纪念钞",
            year: "2009",
            copies: [] 
        },
        { 
            seriesName: "2011年 庆祝中华民国建国一百年纪念钞",
            year: "2011",
            copies: [
                { 
                    copyId: 26011880, 
                    year: 2011,
                    purchaseDate: "2025年10月12日", 
                    price: "61元", 
                    bank: "中央银行", 
                    version: "JP578968ZB", 
                    condition: "ACG 67E", 
                    krause: "1998",
                    issueDate: "2011年1月6日",
                    issueQuantity: "4亿",
                    remark: "", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/JP578968ZB-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/JP578968ZB-2.jpg",
                    denomination: "新台币100元",
                    wmk: "梅花 & 数字“100”/Flowers(Plum Blossom) & 100",
                    size: "145mm * 70mm"
                },
                { 
                    copyId: 27104085, 
                    year: 2011,
                    purchaseDate: "2026年7月18日", 
                    price: "75元", 
                    bank: "中央银行", 
                    version: "CC036193LV", 
                    condition: "ACG 64E", 
                    krause: "1998*",
                    issueDate: "2011年1月6日",
                    issueQuantity: "4亿",
                    remark: "补号", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/CC036193LV-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/CC036193LV-2.jpg",
                    denomination: "新台币100元",
                    wmk: "梅花 & 数字“100”/Flowers(Plum Blossom) & 100",
                    size: "145mm * 70mm"
                }
            ] 
        },
        { 
            seriesName: "2012年 纪念中国银行成立一百周年纪念钞（香港）",
            year: "2012",
            copies: [
                { 
                    copyId: 20342901, 
                    year: 2012,
                    purchaseDate: "2026年1月30日", 
                    price: "198元", 
                    bank: "中国银行（香港）", 
                    version: "357185", 
                    condition: "ACG 67E", 
                    krause: "346",
                    issueDate: "2012年2月",
                    issueQuantity: "200万",
                    remark: "", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/357185-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/357185-2.jpg",
                    denomination: "港币100元",
                    wmk: "紫荆花 & 数字“100”/Flower & 100",
                    size: "153mm * 76.5mm"
                },{ 
                    copyId: "1846872-033", 
                    year: 2012,
                    purchaseDate: "2026年8月27日", 
                    price: "170元", 
                    bank: "中国银行（香港）", 
                    version: "AA102567", 
                    condition: "PMG 66E", 
                    krause: "346",
                    issueDate: "2012年2月",
                    issueQuantity: "200万",
                    remark: "", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/AA102567-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/AA102567-2.jpg",
                    denomination: "港币100元",
                    wmk: "紫荆花 & 数字“100”/Flower & 100",
                    size: "153mm * 76.5mm"
                }
            ] 
        },
        { 
            seriesName: "2012年 纪念中国银行成立一百周年纪念钞（澳门）",
            year: "2012",
            readmes: [
                { title: "纪念中国银行成立一百周年澳门币", content: "file:readmes/macau_boc100years.html" }
            ],
            copies: [
                { 
                    copyId: "2135806-009", 
                    year: 2012,
                    purchaseDate: "2025年12月5日", 
                    price: "458元", 
                    bank: "中国银行", 
                    version: "AA709609", 
                    condition: "PMG 66E", 
                    krause: "114",
                    issueDate: "2012年2月",
                    issueQuantity: "200万",
                    remark: "传说中的最美荷花钞", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/AA709609-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/AA709609-2.jpg",
                    denomination: "澳门币100元",
                    wmk: "莲花/Lotus Blossom",
                    size: "153mm * 76.5mm"
                }
            ] 
        },
        { 
            seriesName: "2012～2023年 澳门生肖贺岁钞",
            year: "2012～2023",
            "varieties": [
                {
                    "varietyName": "2012年 龙年",
                    readmes: [
                        { title: "中国银行龙年生肖贺岁钞", content: "file:readmes/amsx_2012.html", column: "reprint", group: "中国银行生肖贺岁钞（澳门）", groupOrder: 2012 }
                    ],
                    "copies": [
                        
                    ]
                },{
                    "varietyName": "2013年 蛇年",
                    readmes: [
                        { title: "中国银行蛇年生肖贺岁钞", content: "file:readmes/amsx_2013.html", column: "reprint", group: "中国银行生肖贺岁钞（澳门）", groupOrder: 2013 }
                    ],
                    "copies": [
                        
                    ]
                },{
                    "varietyName": "2014年 马年",
                    readmes: [
                        { title: "中国银行马年生肖贺岁钞", content: "file:readmes/amsx_2014.html", column: "reprint", group: "中国银行生肖贺岁钞（澳门）", groupOrder: 2014 }
                    ],
                    "copies": [
                        {
                            "copyId": 22780038,
                            "year": 2014,
                            "purchaseDate": "2026年5月30日",
                            "price": "42元",
                            "bank": "中国银行",
                            "version": "甲午09610321",
                            "condition": "ACG 67E",
                            "krause": "117",
                            "issueDate": "2014年10月8日",
                            "issueQuantity": "2000万对",
                            "size":"138mm * 69mm",
                            "remark": "",
                            "img1": "https://tong-xiangjie.github.io/notecollection/image/comm/09610321-1.jpg",
                            "img2": "https://tong-xiangjie.github.io/notecollection/image/comm/09610321-2.jpg",
                            denomination: "澳门币10元",
                            wmk: "莲花/Lotus Blossom"
                        },
                        {
                            "copyId": 22780039,
                            "year": 2014,
                            "purchaseDate": "2026年5月30日",
                            "price": "42元",
                            "bank": "大西洋银行",
                            "version": "甲午06686321",
                            "condition": "ACG 67E",
                            "krause": "87",
                            "issueDate": "2014年10月8日",
                            "issueQuantity": "2000万对",
                            "size":"138mm * 69mm",
                            "remark": "",
                            "img1": "https://tong-xiangjie.github.io/notecollection/image/comm/06686321-1.jpg",
                            "img2": "https://tong-xiangjie.github.io/notecollection/image/comm/06686321-2.jpg",
                            denomination: "澳门币10元",
                            wmk: "莲花/Lotus Blossom"
                        }
                    ]
                },
                {
                    "varietyName": "2015年 羊年",
                    readmes: [
                        { title: "中国银行羊年生肖贺岁钞", content: "file:readmes/amsx_2015.html", column: "reprint", group: "中国银行生肖贺岁钞（澳门）", groupOrder: 2015 }
                    ],
                    "copies": [
                        {
                            "copyId": 22780040,
                            "year": 2015,
                            "purchaseDate": "2026年5月30日",
                            "price": "42元",
                            "bank": "中国银行",
                            "version": "乙未02265321",
                            "condition": "ACG 67E",
                            "krause": "118",
                            "issueDate": "2015年月日",
                            "issueQuantity": "2000万对",
                            "size":"138mm * 69mm",
                            "remark": "",
                            "img1": "https://tong-xiangjie.github.io/notecollection/image/comm/02265321-1.jpg",
                            "img2": "https://tong-xiangjie.github.io/notecollection/image/comm/02265321-2.jpg",
                            denomination: "澳门币10元",
                            wmk: "莲花/Lotus Blossom"
                        },
                        {
                            "copyId": 22589968,
                            "year": 2015,
                            "purchaseDate": "2026年5月30日",
                            "price": "32元",
                            "bank": "大西洋银行",
                            "version": "乙未11501321",
                            "condition": "ACG 66E",
                            "krause": "88",
                            "issueDate": "2015年月日",
                            "issueQuantity": "2000万对",
                            "size":"138mm * 69mm",
                            "remark": "",
                            "img1": "https://tong-xiangjie.github.io/notecollection/image/comm/11501321-1.jpg",
                            "img2": "https://tong-xiangjie.github.io/notecollection/image/comm/11501321-2.jpg",
                            denomination: "澳门币10元",
                            wmk: "莲花/Lotus Blossom"
                        }
                    ]
                },
                {
                    "varietyName": "2016年 猴年",
                    readmes: [
                        { title: "中国银行猴年生肖贺岁钞", content: "file:readmes/amsx_2016.html", column: "reprint", group: "中国银行生肖贺岁钞（澳门）", groupOrder: 2016 }
                    ],
                    "copies": [
                        {
                            "copyId": 23228984,
                            "year": 2016,
                            "purchaseDate": "2026年5月30日",
                            "price": "42元",
                            "bank": "中国银行",
                            "version": "丙申13298321",
                            "condition": "ACG 67E",
                            "krause": "119",
                            "issueDate": "2016年5月9日",
                            "issueQuantity": "2000万对",
                            "size":"138mm * 69mm",
                            "remark": "",
                            "img1": "https://tong-xiangjie.github.io/notecollection/image/comm/13298321-1.jpg",
                            "img2": "https://tong-xiangjie.github.io/notecollection/image/comm/13298321-2.jpg",
                            denomination: "澳门币10元",
                            wmk: "莲花/Lotus Blossom"
                        },
                        {
                            "copyId": 22780043,
                            "year": 2016,
                            "purchaseDate": "2026年5月30日",
                            "price": "42元",
                            "bank": "大西洋银行",
                            "version": "丙申09608321",
                            "condition": "ACG 67E",
                            "krause": "88A",
                            "issueDate": "2016年5月9日",
                            "issueQuantity": "2000万对",
                            "size":"138mm * 69mm",
                            "remark": "",
                            "img1": "https://tong-xiangjie.github.io/notecollection/image/comm/09608321-1.jpg",
                            "img2": "https://tong-xiangjie.github.io/notecollection/image/comm/09608321-2.jpg",
                            denomination: "澳门币10元",
                            wmk: "莲花/Lotus Blossom"
                        }
                    ]
                },
                {
                    "varietyName": "2017年 鸡年",
                    readmes: [
                        { title: "中国银行鸡年生肖贺岁钞", content: "file:readmes/amsx_2017.html", column: "reprint", group: "中国银行生肖贺岁钞（澳门）", groupOrder: 2017 }
                    ],
                    "copies": [
                        {
                            "copyId": 25393190,
                            "year": 2017,
                            "purchaseDate": "2026年5月30日",
                            "price": "42元",
                            "bank": "中国银行",
                            "version": "丁酉11650321",
                            "condition": "ACG 67E",
                            "krause": "120",
                            "issueDate": "2016年5月9日",
                            "issueQuantity": "2000万对",
                            "size":"138mm * 69mm",
                            "remark": "",
                            "img1": "https://tong-xiangjie.github.io/notecollection/image/comm/11650321-1.jpg",
                            "img2": "https://tong-xiangjie.github.io/notecollection/image/comm/11650321-2.jpg",
                            denomination: "澳门币10元",
                            wmk: "莲花/Lotus Blossom"
                        },{
                            "copyId": 22780044,
                            "year": 2017,
                            "purchaseDate": "2026年5月30日",
                            "price": "42元",
                            "bank": "中国银行",
                            "version": "丁酉16011321",
                            "condition": "ACG 67E",
                            "krause": "120",
                            "issueDate": "2016年5月9日",
                            "issueQuantity": "2000万对",
                            "size":"138mm * 69mm",
                            "remark": "",
                            "img1": "https://tong-xiangjie.github.io/notecollection/image/comm/16011321-1.jpg",
                            "img2": "https://tong-xiangjie.github.io/notecollection/image/comm/16011321-2.jpg",
                            denomination: "澳门币10元",
                            wmk: "莲花/Lotus Blossom"
                        }
                    ]
                },
                {
                    "varietyName": "2018年 狗年",
                    readmes: [
                        { title: "中国银行狗年生肖贺岁钞", content: "file:readmes/amsx_2018.html", column: "reprint", group: "中国银行生肖贺岁钞（澳门）", groupOrder: 2018 }
                    ],
                    "copies": [
                        {
                            "copyId": 25393192,
                            "year": 2018,
                            "purchaseDate": "2026年5月30日",
                            "price": "32元",
                            "bank": "中国银行",
                            "version": "戊戌11860321",
                            "condition": "ACG 66E",
                            "krause": "121",
                            "issueDate": "2018年8月27日",
                            "issueQuantity": "2000万对",
                            "size":"138mm * 69mm",
                            "remark": "",
                            "img1": "https://tong-xiangjie.github.io/notecollection/image/comm/11860321-1.jpg",
                            "img2": "https://tong-xiangjie.github.io/notecollection/image/comm/11860321-2.jpg",
                            denomination: "澳门币10元",
                            wmk: "莲花/Lotus Blossom"
                        },
                        {
                            "copyId": 22589971,
                            "year": 2018,
                            "purchaseDate": "2026年5月30日",
                            "price": "32元",
                            "bank": "大西洋银行",
                            "version": "戊戌00651321",
                            "condition": "ACG 66E★",
                            "krause": "88C",
                            "issueDate": "2018年8月27日",
                            "issueQuantity": "2000万对",
                            "size":"138mm * 69mm",
                            "remark": "",
                            "img1": "https://tong-xiangjie.github.io/notecollection/image/comm/00651321-1.jpg",
                            "img2": "https://tong-xiangjie.github.io/notecollection/image/comm/00651321-2.jpg",
                            denomination: "澳门币10元",
                            wmk: "莲花/Lotus Blossom"
                        }
                    ]
                },
                {
                    "varietyName": "2019年 猪年",
                    readmes: [
                        { title: "中国银行猪年生肖贺岁钞", content: "file:readmes/amsx_2019.html", column: "reprint", group: "中国银行生肖贺岁钞（澳门）", groupOrder: 2019 }
                    ],
                    "copies": [
                        
                    ]
                },{
                    "varietyName": "2020年 鼠年",
                    readmes: [
                        { title: "中国银行鼠年生肖贺岁钞", content: "file:readmes/amsx_2020.html", column: "reprint", group: "中国银行生肖贺岁钞（澳门）", groupOrder: 2020 }
                    ],
                    "copies": [
                        
                    ]
                },{
                    "varietyName": "2021年 牛年",
                    readmes: [
                        { title: "中国银行牛年生肖贺岁钞", content: "file:readmes/amsx_2021.html", column: "reprint", group: "中国银行生肖贺岁钞（澳门）", groupOrder: 2021 }
                    ],
                    "copies": [
                        
                    ]
                },{
                    "varietyName": "2022年 虎年",
                    readmes: [
                        { title: "中国银行虎年生肖贺岁钞", content: "file:readmes/amsx_2022.html", column: "reprint", group: "中国银行生肖贺岁钞（澳门）", groupOrder: 2022 }
                    ],
                    "copies": [
                        
                    ]
                },{
                    "varietyName": "2023年 兔年",
                    readmes: [
                        { title: "中国银行兔年生肖贺岁钞", content: "file:readmes/amsx_2023.html", column: "reprint", group: "中国银行生肖贺岁钞（澳门）", groupOrder: 2023 }
                    ],
                    "copies": [
                        
                    ]
                },
            ]  
        },
        { 
            seriesName: "2015年 中国航天纪念钞",
            year: "2015",
            copies: [
                { 
                    copyId: 11765551, 
                    year: 2015,
                    purchaseDate: "2025年12月1日", 
                    price: "160元", 
                    bank: "中国人民银行", 
                    version: "J8301922333", 
                    condition: "ACG 68E", 
                    krause: "910a",
                    issueDate: "2015年11月26日",
                    issueQuantity: "3亿",
                    remark: "普通荧光", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J8301922333-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J8301922333-2.jpg",
                    denomination: "100元",
                    wmk: "“东方红”卫星/Satellite",
                    size: "155mm * 77mm"
                },
                { 
                    copyId: 25340524, 
                    year: 2015,
                    purchaseDate: "2026年2月18日", 
                    price: "218元", 
                    bank: "中国人民银行", 
                    version: "J5252197777", 
                    condition: "ACG 67E", 
                    krause: "910a",
                    issueDate: "2015年11月26日",
                    issueQuantity: "3亿",
                    remark: "宇宙之眼", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J5252197777-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J5252197777-2.jpg",
                    denomination: "100元",
                    wmk: "“东方红”卫星/Satellite",
                    size: "155mm * 77mm"
                },
                { 
                    copyId: "1837881-028", 
                    year: 2015,
                    purchaseDate: "2025年11月7日",
                    price: "134元", 
                    bank: "中国人民银行", 
                    version: "J9069497791", 
                    condition: "PMG 66E", 
                    krause: "910a",
                    issueDate: "2015年11月26日",
                    issueQuantity: "3亿",
                    remark: "流浪地球", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J9069497791-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J9069497791-2.jpg",
                    denomination: "100元",
                    wmk: "“东方红”卫星/Satellite",
                    size: "155mm * 77mm"
                }
            ] 
        },
        { 
            seriesName: "2015年 汇丰银行成立一百五十周年纪念钞",
            year: "2015",
            copies: [
                { 
                    copyId: 26288342, 
                    year: 2015,
                    purchaseDate: "2026年1月8日", 
                    price: "285元", 
                    bank: "香港上海汇丰银行", 
                    version: "AB140236", 
                    condition: "ACG 67E", 
                    krause: "217d",
                    issueDate: "2015年3月",
                    issueQuantity: "200万",
                    remark: "补号", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/AB140236-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/AB140236-2.jpg",
                    denomination: "港币150元",
                    wmk: "狮子头/Lion's Head",
                    size: "158mm * 79mm"
                }
            ] 
        },
        { 
            seriesName: "2017年 中国银行在港服务一百周年纪念钞",
            year: "2017",
            copies: [
                { 
                    copyId: 26626173, 
                    year: 2017,
                    purchaseDate: "2026年2月18日", 
                    price: "192元", 
                    bank: "中国银行（香港）", 
                    version: "HY583251", 
                    condition: "ACG 67E", 
                    krause: "347",
                    issueDate: "2017年9月",
                    issueQuantity: "500万",
                    remark: "HY = Hundred Years百年", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/HY583251-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/HY583251-2.jpg",
                    denomination: "港币100元",
                    wmk: "长城 & 数字“100”/Great Wall & 100",
                    size: "153mm * 76.5mm"
                }
            ] 
        },
        { 
            seriesName: "2018年 人民币发行七十周年纪念钞",
            year: "2018",
            readme: {
                title: "跟着纸币游中国 | 中国人民银行总行大楼",
                content: "file:readmes/20260718_yanghangdalou.html",
                column: "travel"
            },
            copies: [
                { 
                    copyId: "1840028-029", 
                    year: 2018,
                    purchaseDate: "2025年12月1日", 
                    price: "798元", 
                    bank: "中国人民银行", 
                    version: "J000009987", 
                    condition: "PMG 66E", 
                    krause: "911",
                    issueDate: "2018年11月23日",
                    issueQuantity: "1.2亿",
                    remark: "最引以为傲的一张藏品之一了，大开门号+顺子号，号码清晰漂亮。这也开创了我配号的新思路：尾顺子", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J000009987-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J000009987-2.jpg",
                    denomination: "50元",
                    wmk: "长城/Great Wall",
                    size: "150mm * 70mm"
                },
                { 
                    copyId: 26011871, 
                    year: 2018,
                    purchaseDate: "2025年8月5日", 
                    price: "79元", 
                    bank: "中国人民银行", 
                    version: "J191756567", 
                    condition: "ACG 68E", 
                    krause: "911",
                    issueDate: "2018年11月23日",
                    issueQuantity: "1.2亿",
                    remark: "补号，虽然PMG没有特殊标注", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J191756567-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J191756567-2.jpg",
                    denomination: "50元",
                    wmk: "长城/Great Wall",
                    size: "150mm * 70mm"
                }
            ] 
        },
        {
            "seriesName": "2019年 庆祝澳门回归祖国二十周年纪念钞",
            "year": "2019",
            "varieties": [
                {
                    "varietyName": "中国银行",
                    readmes: [
                        { title: "庆祝澳门回归祖国二十周年主题钞票", content: "file:readmes/macau_huigui20.html" }
                    ],
                    "copies": [
                        {
                            "copyId": 16038132,
                            "year": 2019,
                            "purchaseDate": "2025年12月5日",
                            "price": "34元",
                            "bank": "中国银行",
                            "version": "MA3518209",
                            "condition": "ACG 67E",
                            "krause": "123",
                            "issueDate": "2019年7月",
                            "issueQuantity": "500万对",
                            "remark": "",
                            "img1": "https://tong-xiangjie.github.io/notecollection/image/comm/MA3518209-1.jpg",
                            "img2": "https://tong-xiangjie.github.io/notecollection/image/comm/MA3518209-2.jpg",
                            denomination: "澳门元20元",
                            wmk: "莲花/Lotus Blossom",
                            size: "143mm * 71.5mm"
                        }
                    ]
                },
                {
                    "varietyName": "大西洋银行",
                    "copies": [
                        {
                            "copyId": 16038398,
                            "year": 2019,
                            "purchaseDate": "2025年12月5日",
                            "price": "34元",
                            "bank": "大西洋银行",
                            "version": "MA0500209",
                            "condition": "ACG 67E",
                            "krause": "89",
                            "issueDate": "2019年7月",
                            "issueQuantity": "500万对",
                            "remark": "算不算是半个生日号？总感觉这张与我挺有缘的",
                            "img1": "https://tong-xiangjie.github.io/notecollection/image/comm/MA0500209-1.jpg",
                            "img2": "https://tong-xiangjie.github.io/notecollection/image/comm/MA0500209-2.jpg",
                            denomination: "澳门元20元",
                            wmk: "莲花/Lotus Blossom",
                            size: "143mm * 71.5mm"
                        }
                    ]
                }
            ]
        },
        { 
            seriesName: "2022年 第24届冬季奥林匹克运动会纪念钞（冰上运动）",
            year: "2022",
            readme: {
                title: "第24届冬季奥林匹克运动会纪念钞发行公告",
                content: "file:readmes/2021_beijing2022_notes_release.html",
                column: "release"
            },
            copies: [
                { 
                    copyId: 56515288, 
                    year: 2022,
                    purchaseDate: "2025年11月7日", 
                    price: "40元", 
                    bank: "中国人民银行", 
                    version: "J180000183", 
                    condition: "ACG 68E", 
                    krause: "916a",
                    issueDate: "2021年12月21日",
                    issueQuantity: "2亿对",
                    remark: "", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J180000183-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J180000183-2.jpg",
                    denomination: "20元",
                    wmk: "无水印/Without Watermark",
                    size: "145mm * 70mm"
                }
            ] 
        },
        { 
            seriesName: "2022年 第24届冬季奥林匹克运动会纪念钞（雪上运动）",
            year: "2022",
            readme: {
                title: "第24届冬季奥林匹克运动会纪念钞发行公告",
                content: "file:readmes/2021_beijing2022_notes_release.html",
                column: "release"
            },
            copies: [
                { 
                    copyId: 90099069, 
                    year: 2022,
                    purchaseDate: "2025年11月16日", 
                    price: "120元", 
                    bank: "中国人民银行", 
                    version: "J333686866", 
                    condition: "ACG 68E", 
                    krause: "917a",
                    issueDate: "2021年12月21日",
                    issueQuantity: "2亿对",
                    remark: "普通版本", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J333686866-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J333686866-2.jpg",
                    denomination: "20元",
                    wmk: "冰墩墩/Panda Snowboarding(Panda, Panda & 20)",
                    size: "145mm * 70mm"
                },
                { 
                    copyId: 18505632, 
                    year: 2022,
                    purchaseDate: "2026年3月6日", 
                    price: "32元", 
                    bank: "中国人民银行", 
                    version: "J208213254", 
                    condition: "ACG 68E", 
                    krause: "917a",
                    issueDate: "2021年12月21日",
                    issueQuantity: "2亿对",
                    remark: "绿奥之星", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J208213254-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J208213254-2.jpg",
                    denomination: "20元",
                    wmk: "冰墩墩/Panda Snowboarding(Panda, Panda & 20)",
                    size: "145mm * 70mm"
                },
                { 
                    copyId: 18515928, 
                    year: 2022,
                    purchaseDate: "2025年11月16日",
                    price: "45元", 
                    bank: "中国人民银行", 
                    version: "J207861101", 
                    condition: "ACG 67E", 
                    krause: "917a",
                    issueDate: "2021年12月21日",
                    issueQuantity: "2亿对",
                    remark: "绿奥之王", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J207861101-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J207861101-2.jpg",
                    denomination: "20元",
                    wmk: "冰墩墩/Panda Snowboarding(Panda, Panda & 20)",
                    size: "145mm * 70mm"
                }
            ] 
        },
        { 
            seriesName: "2022年 第24届冬季奥林匹克运动会纪念钞（香港）",
            year: "2022",
            copies: [
                { 
                    copyId: 90077064, 
                    year: 2022,
                    purchaseDate: "2026年2月21日", 
                    price: "170元", 
                    bank: "中国银行（香港）", 
                    version: "545654", 
                    condition: "ACG 68E", 
                    krause: "353a",
                    issueDate: "2021年12月",
                    issueQuantity: "200万",
                    remark: "这张的号码其实非常值得玩味", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/545654-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/545654-2.jpg",
                    denomination: "港币20元",
                    wmk: "雪花 & 数字“20”/Snowflake & 20",
                    size: "143mm * 71.5mm"
                },
                { 
                    copyId: 90077427, 
                    year: 2022,
                    purchaseDate: "2026年2月17日", 
                    price: "188元", 
                    bank: "中国银行（香港）", 
                    version: "AA537379", 
                    condition: "ACG 68E", 
                    krause: "353b",
                    issueDate: "2021年12月",
                    issueQuantity: "200万",
                    remark: "", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/AA537379-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/AA537379-2.jpg",
                    denomination: "港币20元",
                    wmk: "雪花 & 数字“20”/Snowflake & 20",
                    size: "143mm * 71.5mm"
                }
            ] 
        },
        { 
            seriesName: "2022年 第24届冬季奥林匹克运动会纪念钞（澳门）",
            year: "2022",
            readmes: [
                { title: "庆祝第24届冬季奥林匹克运动会主题钞票", content: "file:readmes/macau_dongao.html" }
            ],
            copies: [
                { 
                    copyId: 26011877, 
                    year: 2022,
                    purchaseDate: "2025年10月26日", 
                    price: "69元", 
                    bank: "中国银行", 
                    version: "BC0838287", 
                    condition: "ACG 66E", 
                    krause: "124a",
                    issueDate: "2021年12月",
                    issueQuantity: "200万",
                    remark: "", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/BC0838287-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/BC0838287-2.jpg",
                    denomination: "澳门元20元",
                    wmk: "雪花 & 数字“20”/Snowflake & 20(Snowflake)",
                    size: "143mm * 71.5mm"
                }
            ] 
        },
        { 
            seriesName: "2024年 龙年贺岁纪念钞",
            year: "2024",
            readme: {
                title: "龙年贺岁纪念币、纪念钞发行公告",
                content: "file:readmes/dragon_release.html",
                column: "release"
            },
            copies: [
                { 
                    copyId: 25118321, 
                    year: 2024,
                    purchaseDate: "2026年1月21日", 
                    price: "158元", 
                    bank: "中国人民银行", 
                    version: "J005003567",
                    condition: "ACG 67E", 
                    krause: "920",
                    issueDate: "2024年1月",
                    issueQuantity: "1亿",
                    remark: "", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J005003567-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J005003567-2.jpg",
                    denomination: "20元",
                    wmk: "无水印/Without Watermark",
                    size: "145mm * 70mm"
                },{ 
                    copyId: 25657826, 
                    year: 2024,
                    purchaseDate: "2025年11月16日", 
                    price: "241元", 
                    bank: "中国人民银行", 
                    version: "J090543215",
                    condition: "ACG 68E", 
                    krause: "920",
                    issueDate: "2024年1月",
                    issueQuantity: "1亿",
                    remark: "买这张的时候真的是脑子坏掉了。上头的时候做的任何决定都是错的。", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/25657826-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/25657826-2.jpg",
                    denomination: "20元",
                    wmk: "无水印/Without Watermark",
                    size: "145mm * 70mm"
                }
            ] 
        },
        { 
            seriesName: "2025年 蛇年贺岁纪念钞",
            year: "2025",
            readme: {
                title: "蛇年贺岁纪念币、纪念钞发行公告",
                content: "file:readmes/snake_release.html",
                column: "release"
            },
            copies: [
                { 
                    copyId: 93128994, 
                    year: 2025,
                    purchaseDate: "2026年1月22日", 
                    price: "60元", 
                    bank: "中国人民银行", 
                    version: "J006206654", 
                    condition: "ACG 67E", 
                    krause: "921",
                    issueDate: "2024年12月",
                    issueQuantity: "1亿",
                    remark: "", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J006206654-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J006206654-2.jpg",
                    denomination: "20元",
                    wmk: "无水印/Without Watermark",
                    size: "145mm * 70mm"
                }
            ] 
        },
        { 
            seriesName: "2026年 马年贺岁纪念钞",
            year: "2026",
            readme: {
                title: "马年贺岁纪念币、纪念钞发行公告",
                content: "file:readmes/horse_release.html",
                column: "release"
            },
            copies: [
                { 
                    copyId: 26370888, 
                    year: 2026,
                    purchaseDate: "2026年2月26日", 
                    price: "88元", 
                    bank: "中国人民银行", 
                    version: "J005516765", 
                    condition: "ACG 67E", 
                    krause: "922",
                    issueDate: "2026年1月20日",
                    issueQuantity: "1亿",
                    remark: "就是凑个品种，太丑了", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J005516765-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J005516765-2.jpg",
                    denomination: "20元",
                    wmk: "无水印/Without Watermark",
                    size: "145mm * 70mm"
                },
                { 
                    copyId: 26288329, 
                    year: 2026,
                    purchaseDate: "2026年1月20日",
                    price: "272元", 
                    bank: "中国人民银行",
                    version: "J037241561-70", 
                    condition: "ACG 68E", 
                    krause: "922",
                    issueDate: "2026年1月20日",
                    issueQuantity: "1亿",
                    remark: "约到的另外一组是J037241571-80，同样是爱藏评级68分，不过2026年7月14日最终以290元的价格出手去换更好看的藏品了。", 
                    img1: "https://tong-xiangjie.github.io/notecollection/image/comm/J037241561-70-1.jpg", 
                    img2: "https://tong-xiangjie.github.io/notecollection/image/comm/J037241561-70-2.jpg",
                    denomination: "20元",
                    wmk: "无水印/Without Watermark",
                    size: "145mm * 70mm"
                }
            ] 
        },
        { 
            seriesName: "2027年 羊年贺岁纪念钞",
            year: "2027",
            readme: {
                title: "羊年贺岁纪念币、纪念钞发行公告",
                content: "file:readmes/2027_dingwei_goat_release.html",
                column: "release"
            },
            copies: [] 
        }
    ]
};