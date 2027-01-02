// data/republic_frbc.js
const republic_frbcData = {
    name: "民国中国联合准备银行",
    icon: null,
    desc: "The Federal Reserve Bank of China",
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

    series: [
        {
            seriesName: "中华民国二十七 / 二十九年（1938 / 1940年） 凸版 辅币券",
            year: "1938 / 1940",
            varieties: [
                {
                    varietyName: "1938 / 1940年 1角 颐和园佛香阁与石舫",
                    copies: [
                        {
                            copyId: 23927237,
                            year: 1938,
                            version: "〈172〉",
                            bank: "中国联合准备银行",
                            print: "凸版印刷株式会社·东京 / LPCT",
                            issueDate: "",
                            withdrawnDate: "",
                            size: "101mm * 56mm",
                            condition: "ACG 62E",
                            price: "118元",
                            purchaseDate: "2027年1月1日",
                            krause: "J48a",
                            remark: "民国二十七年版首发冠为〈1〉，关门冠为〈351〉，每个冠号各发行100万张，共计约发行3.51亿张。",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_frbc/23927237-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_frbc/23927237-2.jpg"
                        }
                    ]
                }
            ]
        }
    ]
};
