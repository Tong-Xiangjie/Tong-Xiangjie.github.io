// data/republic_mscb.js
const republic_mscbData = {
    name: "民国财政部平市官钱局",
    icon: null,
    desc: "Market Stabilization Currency Bureau",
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
            seriesName: "中华民国十二年（1923年） 铜元券",
            year: "1923",
            varieties: [
                {
                    varietyName: "1923年 当拾铜元10枚",
                    copies: [
                        {
                            copyId: 21334203,
                            year: 1923,
                            version: "1827313",
                            bank: "中华民国财政部",
                            print: "",
                            issueDate: "1923年5月",
                            withdrawnDate: "",
                            size: "",
                            condition: "ACG 63E",
                            price: "420元",
                            purchaseDate: "2026年12月1日",
                            krause: "612a",
                            remark: "京兆（Ching Chao）地名",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_mscb/21334203-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_mscb/21334203-2.jpg"
                        }
                    ]
                }
            ]
        }
    ]
};
