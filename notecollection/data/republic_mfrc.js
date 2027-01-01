// data/republic_mfrc.js
const republic_mfrcData = {
    name: "民国财政部",
    icon: null,
    desc: "Ministry of Finance of the Republic of China",
    detailFields: [
        { key: "version", label: "冠字号码" },
        { key: "bank", label: "发行方" },
        { key: "print", label: "印刷机构" },
        { key: "year", label: "发行年份" },
        { key: "issueDate", label: "发行日期" },
        { key: "withdrawnDate", label: "停止流通日期" },
        { key: "size", label: "标准尺寸" },
        { key: "actualSize", label: "实际尺寸" },
        { key: "copyId", label: "评级证书编号" },
        { key: "condition", label: "评级分数" },
        { key: "price", label: "购入价格" },
        { key: "purchaseDate", label: "购入日期" },
        { key: "krause", label: "纸币目录编号" }
    ],

    series: [
        {
            seriesName: "中华民国八年（1919年） 财政部定期有利国库券",
            year: "1919",
            readme: {
                title: "定期有利国库券章程",
                content: "file:readmes/mfrc_ibtn.html"
            },
            varieties: [
                {
                    varietyName: "1919年 ½元",
                    copies: [
                        {
                            copyId: 27104092,
                            year: 1919,
                            version: "1479029",
                            bank: "中华民国财政部",
                            print: "财政部印刷局/BEPP",
                            issueDate: "1919年12月",
                            withdrawnDate: "1920年6月",
                            size: "",
                            actualSize: "光学测量 179.47mm * 97.51mm",
                            condition: "ACG 60E",
                            price: "575元",
                            purchaseDate: "2026年7月11日",
                            krause: "626a",
                            remark: "印刷机构“BEPP”是Bureau of Engraving and Printing, Peking (China)的缩写；定期有利国库券的英文全称是Interest Bearing Treasury Note",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_mfrc/1479029-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_mfrc/1479029-2.jpg"
,
                            // 完整八面图：正/背之外的六张（-3/-4 侧光、-5/-6 透光、-7/-8 荧光）
                            imgExtra: {
                                sideLight: ["https://tong-xiangjie.github.io/notecollection/image/republic_mfrc/1479029-3.jpg", "https://tong-xiangjie.github.io/notecollection/image/republic_mfrc/1479029-4.jpg"],
                                transmit:  ["https://tong-xiangjie.github.io/notecollection/image/republic_mfrc/1479029-5.jpg", "https://tong-xiangjie.github.io/notecollection/image/republic_mfrc/1479029-6.jpg"],
                                uv:        ["https://tong-xiangjie.github.io/notecollection/image/republic_mfrc/1479029-7.jpg", "https://tong-xiangjie.github.io/notecollection/image/republic_mfrc/1479029-8.jpg"]
                            },
                        }
                    ]
                },{
                    varietyName: "1919年 1元",
                    readme: {
                        title: "同号段纸币评级得分情况",
                        content: "file:readmes/mfrc_1919_1yuan_grading.html"
                    },
                    copies: [
                        {
                            copyId: 27104091,
                            year: 1919,
                            version: "1152926",
                            bank: "中华民国财政部",
                            print: "财政部印刷局/BEPP",
                            issueDate: "1919年12月",
                            withdrawnDate: "1920年6月",
                            size: "",
                            actualSize: "光学测量 180.70mm * 98.62mm",
                            condition: "ACG 62E",
                            price: "575元",
                            purchaseDate: "2026年7月11日",
                            krause: "627a",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_mfrc/1152926-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_mfrc/1152926-2.jpg"
,
                            // 完整八面图：正/背之外的六张（-3/-4 侧光、-5/-6 透光、-7/-8 荧光）
                            imgExtra: {
                                sideLight: ["https://tong-xiangjie.github.io/notecollection/image/republic_mfrc/1152926-3.jpg", "https://tong-xiangjie.github.io/notecollection/image/republic_mfrc/1152926-4.jpg"],
                                transmit:  ["https://tong-xiangjie.github.io/notecollection/image/republic_mfrc/1152926-5.jpg", "https://tong-xiangjie.github.io/notecollection/image/republic_mfrc/1152926-6.jpg"],
                                uv:        ["https://tong-xiangjie.github.io/notecollection/image/republic_mfrc/1152926-7.jpg", "https://tong-xiangjie.github.io/notecollection/image/republic_mfrc/1152926-8.jpg"]
                            },
                        }
                    ]
                },{
                    varietyName: "1919年 5元",
                    copies: [
                       
                    ]
                }
            ]
        }
    ]
};
