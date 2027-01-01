// data/republic_cibc.js
const republic_cibcData = {
    name: "民国震义银行",
    icon: null,
    desc: "The Chinese Italian Banking Corporation",
    detailFields: [
        { key: "version", label: "冠字号码" },
        { key: "bank", label: "发行方" },
        { key: "print", label: "印刷机构" },
        { key: "signature1", label: "签名1"},
        { key: "signature2", label: "签名2"},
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
    readmes: [
        { title: "民国纸币签名版别图鉴 | 震义银行篇", content: "file:readmes/republic_signatures_on_notes_editions_cibc.html" }
    ],
    series: 
    [
        {
            seriesName: "中华民国十年（1921年） 美钞版 兑换券",
            year: "1921",
            varieties: [
                {
                    varietyName: "1921年 1元 知春亭",
                    copies: [
                        {
                            copyId: 27171407,
                            year: 1921,
                            version: "385166",
                            bank: "震义银行",
                            print: "美国钞票公司/ABNC",
                            signature1: "经理（Manager）：---",
                            signature2: "副总裁（President）：---",
                            issueDate: "民国十年九月十五日（1921年9月15日）",
                            withdrawnDate: "实际未发行",
                            size: "",
                            actualSize: "光学测量 133.24mm * 70.40mm",
                            condition: "ACG 60E",
                            price: "695元",
                            purchaseDate: "2026年11月1日",
                            krause: "S253r",
                            remark: "库存票（Remainder），无签名、印章以及加盖地名。",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_cibc/27171407-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_cibc/27171407-2.jpg",
                            imgExtra: {
                                sideLight: ["https://tong-xiangjie.github.io/notecollection/image/republic_cibc/27171407-3.jpg", "https://tong-xiangjie.github.io/notecollection/image/republic_cibc/27171407-4.jpg"],
                                transmit:  ["https://tong-xiangjie.github.io/notecollection/image/republic_cibc/27171407-5.jpg", "https://tong-xiangjie.github.io/notecollection/image/republic_cibc/27171407-6.jpg"],
                                uv:        ["https://tong-xiangjie.github.io/notecollection/image/republic_cibc/27171407-7.jpg", "https://tong-xiangjie.github.io/notecollection/image/republic_cibc/27171407-8.jpg"]
                            },
                        }
                    ]
                },{
                    varietyName: "1921年 10元 知春亭",
                    copies: [
                        {
                            copyId: 0,
                            year: 1921,
                            version: "187367",
                            bank: "震义银行",
                            print: "美国钞票公司/ABNC",
                            signature1: "经理（Manager）：---",
                            signature2: "副总裁（President）：---",
                            issueDate: "民国十年九月十五日（1921年9月15日）",
                            withdrawnDate: "实际未发行",
                            size: "",
                            condition: "暂未评级",
                            price: "880元",
                            purchaseDate: "2026年11月17日",
                            krause: "S255r",
                            remark: "库存票（Remainder），无签名、印章以及加盖地名。",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_cibc/187367-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_cibc/187367-2.jpg"
                        }
                    ]
                }
            ]
        }
    ]
};
