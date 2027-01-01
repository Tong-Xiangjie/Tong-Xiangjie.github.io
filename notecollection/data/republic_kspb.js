// data/republic_kspb.js
const republic_kspbData = {
    name: "民国江西省银行",
    icon: null,
    desc: "The Kiangsi Provincial Bank",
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
            seriesName: "中华民国三十八年（1949年） 江西合群版 银元辅币券",
            year: "1949",
            varieties: [
                {
                    varietyName: "1949年 5角",
                    copies: [
                        {
                            copyId: "2132896-006",
                            year: 1949,
                            version: "024944",
                            bank: "江西省银行",
                            print: "江西合群印刷厂/HCCK",
                            issueDate: "",
                            withdrawnDate: "",
                            size: "",
                            condition: "PMG 64E",
                            price: "219元",
                            purchaseDate: "2026年12月3日",
                            krause: "S1089E",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_kspb/PMG2132896-006_REV.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_kspb/PMG2132896-006_OBV.jpg"
                        }
                    ]
                }
            ]
        }
    ]
};
