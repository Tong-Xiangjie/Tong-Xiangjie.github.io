// data/nedb.js
const nedbData = {
    name: "国家经济建设公债",
    icon: null,
    desc: "State Economic Construction Bonds",
    detailFields: [
        { key: "version", label: "冠字号码" },
        { key: "bank", label: "发行方" },
        { key: "year", label: "发行年份" },
        { key: "size", label: "标准尺寸" },
        { key: "actualSize", label: "实际尺寸" },
        { key: "copyId", label: "评级证书编号" },
        { key: "condition", label: "评级分数" },
        { key: "price", label: "购入价格" },
        { key: "purchaseDate", label: "购入日期" },
        { key: "krause", label: "纸币目录编号" }
    ],

    series: [
        // ==================== 1954年版 ====================
        {
            seriesName: "1954年",
            year: "1954",
            // 新增 readme：显示在品种列表页（与各个面值并列，在上方）
            readme: {
                title: "一九五四年国家经济建设公债条例",
                content: "file:readmes/nedb_1954_ordinance.html"
            },
            varieties: [
                {
                    varietyName: "10000元 联合收割机",
                    copies: [
                        {
                            copyId: 26992545,
                            year: 1954,
                            version: "00000000 08241",
                            bank: "中央人民政府财政部",
                            condition: "ACG 60",
                            price: "347元",
                            purchaseDate: "2026年5月29日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1954-10000-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1954-10000-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "20000元 汽车运输",
                    copies: [
                        {
                            copyId: 26992549,
                            year: 1954,
                            version: "41497032",
                            bank: "中央人民政府财政部",
                            condition: "ACG 60E",
                            price: "620元",
                            purchaseDate: "2026年6月1日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/41497032-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/41497032-2.jpg"
                        },{
                            copyId: 26992548,
                            year: 1954,
                            version: "00000000 08241",
                            bank: "中央人民政府财政部",
                            condition: "ACG 64E",
                            price: "293元",
                            purchaseDate: "2026年5月29日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1954-20000-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1954-20000-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "50000元 铁路与工厂",
                    copies: [
                        {
                            copyId: 26992561,
                            year: 1954,
                            version: "37985231",
                            bank: "中央人民政府财政部",
                            condition: "ACG 62E",
                            price: "744元",
                            purchaseDate: "2026年6月1日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/37985231-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/37985231-2.jpg"
                        },{
                            copyId: 26992560,
                            year: 1954,
                            version: "00000000 08241",
                            bank: "中央人民政府财政部",
                            condition: "ACG 64E",
                            price: "347元",
                            purchaseDate: "2026年5月29日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1954-50000-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1954-50000-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "100000元 机械打谷场",
                    copies: [
                        {
                            copyId: 26992562,
                            year: 1954,
                            version: "〈ⅠⅡⅢ〉0000000 08241",
                            bank: "中央人民政府财政部",
                            condition: "ACG 53",
                            price: "347元",
                            purchaseDate: "2026年5月29日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1954-100000-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1954-100000-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "500000元 火车与工厂",
                    copies: [
                        {
                            copyId: 26992563,
                            year: 1954,
                            version: "〈ⅠⅡⅢ〉0000000 08241",
                            bank: "中央人民政府财政部",
                            condition: "ACG 55",
                            price: "347元",
                            purchaseDate: "2026年5月29日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1954-500000-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1954-500000-2.jpg"
                        }
                    ]
                }
            ]
        },
        // ==================== 1955年版 ====================
        {
            seriesName: "1955年",
            year: "1955",
            // 新增 readme：显示在品种列表页（与各个面值并列，在上方）
            readme: {
                title: "一九五五年国家经济建设公债条例",
                content: "file:readmes/nedb_1955_ordinance.html"
            },
            varieties: [
                {
                    varietyName: "10000元",
                    copies: [
                        {
                            copyId: 26992546,
                            year: 1955,
                            version: "00000000 00887",
                            bank: "中华人民共和国财政部",
                            condition: "ACG 53E",
                            price: "192元",
                            purchaseDate: "2026年4月30日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-10000-1-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-10000-1-2.jpg"
                        },
                        {
                            copyId: 26992547,
                            year: 1955,
                            version: "00887",
                            bank: "中华人民共和国财政部",
                            condition: "ACG 53",
                            price: "192元",
                            purchaseDate: "2026年4月30日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-10000-2-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-10000-2-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "20000元",
                    copies: [
                        {
                            copyId: 26992550,
                            year: 1955,
                            version: "00000000 00887",
                            bank: "中华人民共和国财政部",
                            condition: "ACG 53E",
                            price: "192元",
                            purchaseDate: "2026年4月30日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-20000-1-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-20000-1-2.jpg"
                        },
                        {
                            copyId: 26992551,
                            year: 1955,
                            version: "00887",
                            bank: "中华人民共和国财政部",
                            condition: "ACG 40E",
                            price: "192元",
                            purchaseDate: "2026年4月30日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-20000-2-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-20000-2-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "50000元",
                    copies: [
                        {
                            copyId: 26992552,
                            year: 1955,
                            version: "00000000 00887",
                            bank: "中华人民共和国财政部",
                            condition: "ACG 53E",
                            price: "192元",
                            purchaseDate: "2026年4月30日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-50000-1-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-50000-1-2.jpg"
                        },
                        {
                            copyId: 26992553,
                            year: 1955,
                            version: "00887",
                            bank: "中华人民共和国财政部",
                            condition: "ACG 45E",
                            price: "192元",
                            purchaseDate: "2026年4月30日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-50000-2-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-50000-2-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "100000元 挖土机",
                    copies: [
                        {
                            copyId: 26992554,
                            year: 1955,
                            version: "〈123〉00000000 00887",
                            bank: "中华人民共和国财政部",
                            condition: "ACG 53E",
                            price: "192元",
                            purchaseDate: "2026年4月30日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-100000-1-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-100000-1-2.jpg"
                        },
                        {
                            copyId: 26992555,
                            year: 1955,
                            version: "00887",
                            bank: "中华人民共和国财政部",
                            condition: "ACG 45E",
                            price: "192元",
                            purchaseDate: "2026年4月30日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-100000-2-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-100000-2-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "500000元 联合收割机",
                    copies: [
                        {
                            copyId: 26992556,
                            year: 1955,
                            version: "〈123〉00000000 00887",
                            bank: "中华人民共和国财政部",
                            condition: "ACG 50E",
                            price: "192元",
                            purchaseDate: "2026年4月30日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-500000-1-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-500000-1-2.jpg"
                        },
                        {
                            copyId: 26992557,
                            year: 1955,
                            version: "00887",
                            bank: "中华人民共和国财政部",
                            condition: "ACG 45E",
                            price: "192元",
                            purchaseDate: "2026年4月30日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-500000-2-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-500000-2-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "1000000元 炼钢厂",
                    copies: [
                        {
                            copyId: 26992558,
                            year: 1955,
                            version: "〈123〉00000000 00887",
                            bank: "中华人民共和国财政部",
                            condition: "ACG 50E",
                            price: "192元",
                            purchaseDate: "2026年4月30日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-1000000-1-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-1000000-1-2.jpg"
                        },
                        {
                            copyId: 26992559,
                            year: 1955,
                            version: "00887",
                            bank: "中华人民共和国财政部",
                            condition: "ACG 53E",
                            price: "192元",
                            purchaseDate: "2026年4月30日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-1000000-2-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/1955-1000000-2-2.jpg"
                        }
                    ]
                }
            ]
        },
        // ==================== 1956年版 ====================
        {
            seriesName: "1956年",
            year: "1956",
            // 新增 readme：显示在品种列表页（与各个面值并列，在上方）
            readme: {
                title: "一九五六年国家经济建设公债条例",
                content: "file:readmes/nedb_1956_ordinance.html"
            },
            varieties: [
                {
                    varietyName: "1元",
                    copies: [
                        
                    ]
                },
                {
                    varietyName: "2元",
                    copies: [
                        
                    ]
                },
                {
                    varietyName: "5元",
                    copies: [
                        
                    ]
                },
                {
                    varietyName: "10元 联合收割机",
                    copies: [
                        
                    ]
                },
                {
                    varietyName: "50元 铁路运输",
                    copies: [
                        
                    ]
                },{
                    varietyName: "100元 挖煤机",
                    copies: [
                        
                    ]
                }
            ]
        },
        // ==================== 1957年版 ====================
        {
            seriesName: "1957年",
            year: "1957",
            // 新增 readme：显示在品种列表页（与各个面值并列，在上方）
            readme: {
                title: "一九五七年国家经济建设公债条例",
                content: "file:readmes/nedb_1957_ordinance.html"
            },
            varieties: [
                {
                    varietyName: "1元 机械打谷场",
                    copies: [
                        {
                            copyId: 19996831,
                            year: 1957,
                            version: "ⅢⅩⅩ3307203",
                            bank: "中华人民共和国财政部",
                            condition: "ACG 63E",
                            price: "587元",
                            purchaseDate: "2026年4月16日",
                            krause: "Unlisted",
                            // 原来的 remark 文件已移到 series 级别的 readme 中
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/300-3307203-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/300-3307203-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "2元 林场伐木",
                    copies: [
                        
                    ]
                },
                {
                    varietyName: "5元 勘探队员",
                    copies: [
                        
                    ]
                },
                {
                    varietyName: "10元 康藏公路运输队",
                    copies: [
                        
                    ]
                },
                {
                    varietyName: "50元 官厅水库",
                    copies: [
                        
                    ]
                },{
                    varietyName: "100元 现代化洗煤厂",
                    copies: [
                        
                    ]
                }
            ]
        },// ==================== 1958年版 ====================
        {
            seriesName: "1958年",
            year: "1958",
            // 新增 readme：显示在品种列表页（与各个面值并列，在上方）
            readme: {
                title: "一九五八年国家经济建设公债条例",
                content: "file:readmes/nedb_1958_ordinance.html"
            },
            varieties: [
                {
                    varietyName: "1元 机械打谷场",
                    copies: [
                        {
                            copyId: 22513788,
                            year: 1958,
                            actualSize: "光学测量 132.51mm * 80.22mm",
                            version: "ⅩⅠⅩ7361948",
                            bank: "中华人民共和国财政部",
                            condition: "ACG 64E",
                            price: "60元",
                            purchaseDate: "2026年9月28日",
                            krause: "Unlisted",
                            remark: "闲鱼上有一张同号段、同分数、号码ⅩⅠⅩ7361944的同版本公债我收藏了很久都没买，因其标价是198元。虽然我一开始觉得这个价跟市场价差不多，但还是一直犹豫。直到某天我突然刷到这个（和下面那张2元同时买的，卖家两张打包出）……啊幸好当时没买，不然被割惨了……",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/010-7361948-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/010-7361948-2.jpg"
,
                            // 完整八面图：正/背之外的六张（-3/-4 侧光、-5/-6 透光、-7/-8 荧光）
                            imgExtra: {
                                sideLight: ["https://tong-xiangjie.github.io/notecollection/image/nedb/010-7361948-3.jpg", "https://tong-xiangjie.github.io/notecollection/image/nedb/010-7361948-4.jpg"],
                                transmit:  ["https://tong-xiangjie.github.io/notecollection/image/nedb/010-7361948-5.jpg", "https://tong-xiangjie.github.io/notecollection/image/nedb/010-7361948-6.jpg"],
                                uv:        ["https://tong-xiangjie.github.io/notecollection/image/nedb/010-7361948-7.jpg", "https://tong-xiangjie.github.io/notecollection/image/nedb/010-7361948-8.jpg"]
                            },
                        }
                    ]
                },
                {
                    varietyName: "2元 林场伐木",
                    copies: [
                        {
                            copyId: 22513867,
                            year: 1958,
                            actualSize: "光学测量 136.65mm * 84.18mm",
                            version: "ⅡⅩⅩ3121188",
                            bank: "中华人民共和国财政部",
                            condition: "ACG 65E",
                            price: "60元",
                            purchaseDate: "2026年9月28日",
                            krause: "Unlisted",
                            remark: "加盖“现金付讫”——什么，你问我为什么这张盖了章还要买？我就请问，都这个价格了，还要什么自行车？(^ڡ^)票面印章上的“中国人民银行凤台支行黑龙潭办事处”位于今天的安徽省淮南市凤台县。由于“付讫”章只能是在它中签并完成最后一次还本付息时盖上，故合理推断票面上的蓝章是在1968年9月30日至12月31日的兑付窗口内中签并完成最终还本付息时由银行加盖的。——可那个年代的事，谁又能够确定呢？",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/nedb/200-3121188-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/nedb/200-3121188-2.jpg"
,
                            // 完整八面图：正/背之外的六张（-3/-4 侧光、-5/-6 透光、-7/-8 荧光）
                            imgExtra: {
                                sideLight: ["https://tong-xiangjie.github.io/notecollection/image/nedb/200-3121188-3.jpg", "https://tong-xiangjie.github.io/notecollection/image/nedb/200-3121188-4.jpg"],
                                transmit:  ["https://tong-xiangjie.github.io/notecollection/image/nedb/200-3121188-5.jpg", "https://tong-xiangjie.github.io/notecollection/image/nedb/200-3121188-6.jpg"],
                                uv:        ["https://tong-xiangjie.github.io/notecollection/image/nedb/200-3121188-7.jpg", "https://tong-xiangjie.github.io/notecollection/image/nedb/200-3121188-8.jpg"]
                            },
                        }
                    ]
                },
                {
                    varietyName: "5元 勘探队员",
                    copies: [
                        
                    ]
                },
                {
                    varietyName: "10元 康藏公路运输队",
                    copies: [
                        
                    ]
                },
                {
                    varietyName: "50元 官厅水库",
                    copies: [
                        
                    ]
                },
                {
                    varietyName: "100元 现代化洗煤厂",
                    copies: [
                        
                    ]
                }
            ]
        }
    ]
};
