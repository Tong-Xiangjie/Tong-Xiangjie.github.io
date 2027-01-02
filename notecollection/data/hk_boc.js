// data/hk_boc.js
const hk_bocData = {
    name: "香港中国银行",
    icon: null,
    desc: "Bank of China (Hong Kong Limited)",
    readmes: [
        { title: "中国纸币尺寸 | 港币", content: "file:readmes/banknote_size_hk.html" }
    ],
    // 港币板块的详情页字段配置
    detailFields: [
        { key: "version", label: "冠字号码" },
        { key: "bank", label: "发行方" },
        { key: "year", label: "发行年份" },
        { key: "size", label: "标准尺寸" },
        { key: "actualSize", label: "实际尺寸" },
        { key: "signature", label: "签名" },
        { key: "faceDate", label: "票面日期" },
        { key: "copyId", label: "评级证书编号" },
        { key: "condition", label: "评级分数" },
        { key: "price", label: "购入价格" },
        { key: "purchaseDate", label: "购入日期" },
        { key: "krause", label: "纸币目录编号" }
    ],
    series: [
        // ==================== 1994～2001年版 ====================
        {
            seriesName: "1994～2001年版",
            year: "1994～2001",
            readme: {
                title: "新时期中国银行纸币——港币",
                content: "file:readmes/hk_boc_1994.html"
            },
            varieties: [
                {
                    varietyName: "港币20元 中区及湾仔商业楼群",
                    copies: [
                        {
                            copyId: 26214014,
                            year: 1994,
                            version: "AA775221",
                            bank: "中国银行",
                            condition: "ACG 67E",
                            price: "69元",
                            purchaseDate: "2026年2月19日",
                            krause: "329a",
                            signature: "香港分行总经理：周振兴",
                            faceDate: "1994年5月1日",
                            remark: "首发冠",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/AA775221-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/AA775221-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "港币50元 红磡海底隧道",
                    copies: [
                        {
                            copyId: 18708646,
                            year: 1996,
                            version: "AF724347",
                            bank: "中国银行",
                            condition: "ACG 66E",
                            price: "88元",
                            purchaseDate: "2026年2月19日",
                            krause: "330b",
                            signature: "香港分行总经理：羊子林",
                            faceDate: "1996年1月1日",
                            remark: "红磡海底隧道连接九龙红磡与香港岛铜锣湾，于1969年9月动工，历时近3年完成。1972年8月2日，时任香督麦理浩爵士主持了通车典礼，并亲自为隧道剪彩，隧道于当日下午正式向公众开放。红磡海底隧道是香港现代繁华的“起跑线”，它让香港作为一个整体城市而非两个独立的城区来运行。",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/AF724347-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/AF724347-2.jpg"
                        },
                        {
                            copyId: 11645188,
                            year: 1999,
                            version: "AZ261561",
                            bank: "中国银行",
                            condition: "ACG 67E",
                            price: "88元",
                            purchaseDate: "2026年2月19日",
                            krause: "330e",
                            signature: "香港分行总经理：刘金宝",
                            faceDate: "1999年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/AZ261561-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/AZ261561-2.jpg"
                        },
                        {
                            copyId: 11645189,
                            year: 2000,
                            version: "AT691569",
                            bank: "中国银行",
                            condition: "ACG 66E",
                            price: "88元",
                            purchaseDate: "2026年2月19日",
                            krause: "330f",
                            signature: "香港分行总经理：刘金宝",
                            faceDate: "2000年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/AT691569-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/AT691569-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "港币100元 九龙半岛",
                    copies: [
                        {
                            copyId: 11645190,
                            year: 2000,
                            version: "CA253979",
                            bank: "中国银行",
                            condition: "ACG 67E",
                            price: "145元",
                            purchaseDate: "2026年2月19日",
                            krause: "331f",
                            signature: "香港分行总经理：刘金宝",
                            faceDate: "2000年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/CA253979-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/CA253979-2.jpg"
                        }
                    ]
                }
            ]
        },
        // ==================== 2003～2009年版 ====================
        {
            seriesName: "2003～2009年版",
            year: "2003～2009",
            varieties: [
                {
                    varietyName: "港币20元",
                    copies: [
                        {
                            copyId: 26626161,
                            year: 2008,
                            version: "HB778596",
                            bank: "中国银行（香港）",
                            condition: "ACG 68E",
                            price: "51元",
                            purchaseDate: "2026年3月1日",
                            krause: "335e",
                            signature: "总裁：和广北",
                            faceDate: "2008年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/HB778596-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/HB778596-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "港币50元",
                    copies: [
                        {
                            copyId: 23125531,
                            year: 2003,
                            version: "AB920999",
                            bank: "中国银行（香港）",
                            condition: "ACG 66E",
                            price: "95元",
                            purchaseDate: "2026年12月10日",
                            krause: "336a",
                            signature: "总裁：和广北",
                            faceDate: "2003年7月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/23125531-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/23125531-2.jpg"
                        },{
                            copyId: 26626162,
                            year: 2009,
                            version: "DB198972",
                            bank: "中国银行（香港）",
                            condition: "ACG 67E",
                            price: "87元",
                            purchaseDate: "2026年3月1日",
                            krause: "336f",
                            signature: "总裁：和广北",
                            faceDate: "2009年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/DB198972-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/DB198972-2.jpg"
                        }
                    ]
                }
            ]
        },
        // ==================== 2010～2015年版 ====================
        {
            seriesName: "2010～2015年版",
            year: "2010～2015",
            varieties: [
                {
                    varietyName: "港币20元 浅水湾",
                    copies: [
                        {
                            copyId: 26626160,
                            year: 2015,
                            version: "JF775298",
                            bank: "中国银行（香港）",
                            condition: "ACG 68E",
                            price: "49元",
                            purchaseDate: "2026年3月1日",
                            krause: "341e",
                            signature: "总裁：岳毅",
                            faceDate: "2015年7月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/JF775298-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/JF775298-2.jpg"
                        }
                    ]
                }
            ]
        },
        // ==================== 2018～至今版 ====================
        {
            seriesName: "2018～至今版",
            year: "2018～至今",
            varieties: [
                {
                    varietyName: "港币20元",
                    copies: [
                        {
                            copyId: 25560891,
                            year: 2018,
                            version: "AW102222",
                            bank: "中国银行（香港）",
                            condition: "ACG 66E",
                            price: "61元",
                            purchaseDate: "2026年3月31日",
                            krause: "348a",
                            signature: "总裁：高迎欣",
                            faceDate: "2018年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/AW102222-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/AW102222-2.jpg"
                        },
                        {
                            copyId: 25236152,
                            year: 2021,
                            version: "FQ880098",
                            bank: "中国银行（香港）",
                            condition: "ACG 67E",
                            price: "49元",
                            purchaseDate: "2026年4月18日",
                            krause: "348b",
                            signature: "总裁：孙煜",
                            faceDate: "2021年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/FQ880098-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/FQ880098-2.jpg"
                        },
                        {
                            copyId: 26288339,
                            year: 2023,
                            version: "JA601300",
                            bank: "中国银行（香港）",
                            condition: "ACG 66E",
                            price: "52元",
                            purchaseDate: "2026年1月11日",
                            krause: "348c",
                            signature: "总裁：孙煜",
                            faceDate: "2023年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/JA601300-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/JA601300-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "港币50元",
                    copies: [
                        {
                            copyId: 26626165,
                            year: 2023,
                            version: "BR046520",
                            bank: "中国银行（香港）",
                            condition: "ACG 68E",
                            price: "78元",
                            purchaseDate: "2026年2月18日",
                            krause: "349",
                            signature: "总裁：孙煜",
                            faceDate: "2023年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/BR046520-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/BR046520-2.jpg"
                        },{
                            copyId: 25513134,
                            year: 2023,
                            version: "CG818861",
                            bank: "中国银行（香港）",
                            condition: "ACG 66E",
                            price: "68元",
                            purchaseDate: "2026年3月7日",
                            krause: "349",
                            signature: "总裁：孙煜",
                            faceDate: "2023年1月1日",
                            remark: "这张其实是复品，拍卖的时候没发现已经买过一张同版本的裸币了。本来想着不入库了，可最后还是决定自己留着罢┐(´-｀)┌",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/25513134-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/25513134-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "港币100元",
                    copies: [
                        {
                            copyId: 26626170,
                            year: 2018,
                            version: "AA739695",
                            bank: "中国银行（香港）",
                            condition: "ACG 67E",
                            price: "137元",
                            purchaseDate: "2026年3月1日",
                            krause: "350a",
                            signature: "总裁：高迎欣",
                            faceDate: "2018年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/AA739695-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/AA739695-2.jpg"
                        },
                        {
                            copyId: 26626169,
                            year: 2023,
                            version: "EX015191",
                            bank: "中国银行（香港）",
                            condition: "ACG 68E★",
                            price: "123元",
                            purchaseDate: "2026年2月18日",
                            krause: "350",
                            signature: "总裁：孙煜",
                            faceDate: "2023年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/EX015191-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_boc/EX015191-2.jpg"
                        }
                    ]
                }
            ]
        }
    ]
};