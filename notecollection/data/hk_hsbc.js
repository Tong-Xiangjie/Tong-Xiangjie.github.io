// data/hk_hsbc.js
const hk_hsbcData = {
    name: "香港汇丰银行",
    icon: null,
    desc: "The Hong Kong and Shanghai Banking Corporation",
    readmes: [
        { title: "中国纸币尺寸 | 港币", content: "file:readmes/banknote_size_hk.html" }
    ],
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
        // ==================== 1959～1983年版 ====================
        {
            seriesName: "1959～1983年版",
            year: "1959～1983",
            varieties: [
                {
                    varietyName: "港币5元",
                    copies: [
                        {
                            copyId: 22155885,
                            year: 1975,
                            version: "328397FY",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 66E",
                            price: "54元",
                            purchaseDate: "2026年4月14日",
                            krause: "181f.2",
                            signature: "",
                            faceDate: "1975年3月31日",
                            remark: "咖啡妹",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/328397FY-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/328397FY-2.jpg"
                        }
                    ]
                },{
                    varietyName: "港币10元",
                    copies: [
                        {
                            copyId: 21881799,
                            year: 1972,
                            version: "565837SV",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 63E",
                            price: "60元",
                            purchaseDate: "2026年12月10日",
                            krause: "182g.4",
                            signature: "",
                            faceDate: "1972年10月31日",
                            remark: "1972年10月版（182g.3是1972年3月版）。",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/21881799-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/21881799-2.jpg"
                        },{
                            copyId: 23387281,
                            year: 1982,
                            version: "H/13 001174",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 68E",
                            price: "85元",
                            purchaseDate: "2026年12月10日",
                            krause: "182j.1",
                            signature: "",
                            faceDate: "1982年3月31日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/23387281-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/23387281-2.jpg"
                        }
                    ]
                }
            ]
        },
        // ==================== 1985～1992年版 ====================
        {
            seriesName: "1985～1992年版",
            year: "1985～1992",
            varieties: [
                {
                    varietyName: "港币10元",
                    copies: [
                        {
                            copyId: 26288336,
                            year: 1992,
                            version: "VG198217",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 66E",
                            price: "42元",
                            purchaseDate: "2026年1月11日",
                            krause: "191c.4",
                            signature: "",
                            faceDate: "1992年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/VG198217-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/VG198217-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "港币20元 黑柴",
                    copies: [
                        {
                            copyId: 21885641,
                            year: 1989,
                            version: "BL611954",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 66E",
                            price: "68元",
                            purchaseDate: "2026年3月7日",
                            krause: "192c",
                            signature: "",
                            faceDate: "1989年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/BL611954-2.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/BL611954-1.jpg"
                            // 图片取名的时候写反了，将错就错吧
                        }
                    ]
                }
            ]
        },
        // ==================== 1993～2002年版 ====================
        {
            seriesName: "1993～2002年版",
            year: "1993～2002",
            varieties: [
                {
                    varietyName: "港币20元",
                    copies: [
                        {
                            copyId: 18962305,
                            year: 1999,
                            version: "MD669190",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 67E",
                            price: "50元",
                            purchaseDate: "2026年12月10日",
                            krause: "201d.2",
                            signature: "",
                            faceDate: "1999年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/18962305-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/18962305-2.jpg"
                        },{
                            copyId: 22604622,
                            year: 2001,
                            version: "QG891926",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 66E",
                            price: "40元",
                            purchaseDate: "2026年12月10日",
                            krause: "201d.4",
                            signature: "",
                            faceDate: "2001年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/22604622-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/22604622-2.jpg"
                        },{
                            copyId: 22340013,
                            year: 2002,
                            version: "SC888085",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 67E",
                            price: "55元",
                            purchaseDate: "2026年5月15日",
                            krause: "201d.5",
                            signature: "",
                            faceDate: "2002年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/SC888085-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/SC888085-2.jpg"
                        }
                    ]
                }
            ]
        },
        // ==================== 2010～2016年版 ====================
        {
            seriesName: "2010～2016年版",
            year: "2010～2016",
            varieties: [
                {
                    varietyName: "港币20元 中秋",
                    copies: [
                        {
                            copyId: 26010305,
                            year: 2013,
                            size: "143mm * 71.5mm",
                            version: "LB666960",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 66E",
                            price: "40元",
                            purchaseDate: "2026年3月7日",
                            krause: "212c",
                            signature: "",
                            faceDate: "2013年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/LB666960-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/LB666960-2.jpg"
                        },
                        {
                            copyId: 19765425,
                            year: 2014,
                            size: "",
                            version: "PF188690",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 67E",
                            price: "46元",
                            purchaseDate: "2026年3月11日",
                            krause: "212d",
                            signature: "",
                            faceDate: "2014年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/PF188690-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/PF188690-2.jpg"
                        },
                        {
                            copyId: 26288338,
                            year: 2016,
                            size: "143mm * 71mm",
                            version: "YT555510",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 67E",
                            price: "51元",
                            purchaseDate: "2026年1月11日",
                            krause: "212e",
                            signature: "",
                            faceDate: "2016年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/YT555510-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/YT555510-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "港币50元 元宵",
                    copies: [
                        {
                            copyId: 26626166,
                            year: 2010,
                            version: "BB926286",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 68E",
                            price: "82元",
                            purchaseDate: "2026年2月14日",
                            krause: "213a",
                            signature: "",
                            faceDate: "2010年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/BB926286-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/BB926286-2.jpg"
                        }, {
                            copyId: 19760991,
                            year: 2013,
                            version: "DT006806",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 67E",
                            price: "85元",
                            purchaseDate: "2026年5月13日",
                            krause: "213c",
                            signature: "",
                            faceDate: "2013年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/DT006806-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/DT006806-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "港币100元 回归",
                    copies: [
                        {
                            copyId: 26626168,
                            year: 2010,
                            version: "DC908607",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 67E",
                            price: "142元",
                            purchaseDate: "2026年3月1日",
                            krause: "214a",
                            signature: "",
                            faceDate: "2010年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/DC908607-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/DC908607-2.jpg"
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
                    varietyName: "港币20元 一家茶叙",
                    copies: [
                        {
                            copyId: 26288341,
                            year: 2018,
                            version: "GB308600",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 67E",
                            price: "52元",
                            purchaseDate: "2026年1月11日",
                            krause: "218a",
                            signature: "",
                            faceDate: "2018年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/GB308600-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/GB308600-2.jpg"
                        },
                        {
                            copyId: 99810671,
                            year: 2020,
                            version: "LW669689",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 67E",
                            price: "48元",
                            purchaseDate: "2026年4月7日",
                            krause: "218a",
                            signature: "",
                            faceDate: "2020年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/LW669689-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/LW669689-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "港币50元 蝶舞花间",
                    copies: [
                        {
                            copyId: 26626163,
                            year: 2020,
                            size: "148mm * 74mm",
                            version: "CZ388408",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 66E",
                            price: "78元",
                            purchaseDate: "2026年2月18日",
                            krause: "219b",
                            signature: "",
                            faceDate: "2020年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/CZ388408-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/CZ388408-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "港币100元 梨园粤韵",
                    copies: [
                        {
                            copyId: 26626167,
                            year: 2018,
                            version: "AE102558",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 68E",
                            price: "123元",
                            purchaseDate: "2026年2月18日",
                            krause: "220a",
                            signature: "",
                            faceDate: "2018年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/AE102558-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/AE102558-2.jpg"
                        },
                        {
                            copyId: 25906700,
                            year: 2022,
                            version: "HE180186",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 68E",
                            price: "129元",
                            purchaseDate: "2026年3月31日",
                            krause: "220c",
                            signature: "",
                            faceDate: "2022年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/HE180186-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/HE180186-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "港币500元 六角岩柱",
                    copies: [
                        {
                            copyId: 26626175,
                            year: 2023,
                            size: "158mm * 79mm",
                            version: "LB937620",
                            bank: "香港上海汇丰银行",
                            condition: "ACG 68E",
                            price: "535元",
                            purchaseDate: "2026年3月1日",
                            krause: "221",
                            signature: "",
                            faceDate: "2023年1月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/LB937620-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/hk_hsbc/LB937620-2.jpg"
                        }
                    ]
                }
            ]
        }
    ]
};