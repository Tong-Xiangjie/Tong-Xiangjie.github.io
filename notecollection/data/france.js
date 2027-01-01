// data/france.js
const franceData = {
    name: "法国",
    icon: null,
    desc: "France",
    detailFields: [
        { key: "version", label: "冠字号码" },
        { key: "bank", label: "发行方" },
        { key: "year", label: "发行年份" },
        { key: "size", label: "标准尺寸" },
        { key: "actualSize", label: "实际尺寸" },
        { key: "watermark", label: "水印" },
        { key: "copyId", label: "评级证书编号" },
        { key: "condition", label: "评级分数" },
        { key: "price", label: "购入价格" },
        { key: "purchaseDate", label: "购入日期" },
        { key: "krause", label: "纸币目录编号" }
    ],
    series: [
        {
            seriesName: "1968～1997年系列",
            year: "1968～1997",
            varieties: [
                {
                    varietyName: "20法郎（Francs） 德彪西",
                    year: "1980～1997",
                    copies: [
                        {
                            copyId: 0,
                            year: 1997,
                            version: "Y.052 872529",
                            bank: "法兰西银行/Banque de France",
                            condition: "暂未评级",
                            price: "40元",
                            purchaseDate: "2026年12月6日",
                            krause: "151i",
                            size: "",
                            remark: "",
                            watermark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/france/000-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/france/000-2.jpg"
                        }
                    ]
                }
            ]
        }
    ]
};