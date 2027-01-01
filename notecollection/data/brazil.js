// data/brazil.js
const brazilData = {
    name: "巴西",
    icon: null,
    desc: "Brazil",
    detailFields: [
        { key: "version", label: "冠字号码" },
        { key: "bank", label: "发行方" },  
        { key: "print", label: "印刷机构" },
        { key: "year", label: "发行年份" },
        { key: "signature1", label: "签名1"},
        { key: "signature2", label: "签名2"},
        { key: "issueDate", label: "发行日期" },  
        { key: "withdrawnDate", label: "停止流通日期" },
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
            seriesName: "1942～1966年系列",
            year: "1942～1966",
            varieties: [
                {
                    varietyName: "1962～1964年 5克鲁塞罗（Cruzeiros）",
                    copies: [
                        {
                            copyId: 25580355,
                            year: 1964,
                            version: "4313A 016867",
                            bank: "巴西国家财政部/Tesouro Nacional",
                            condition: "ACG 65E",
                            price: "33元",
                            purchaseDate: "2026年12月22日",
                            krause: "176d",
                            print: "Thomas De La Rue & Company, Limited, London (TDLR)",
                            signature1: "Ministro da Fazenda（财政部长）: Otávio Gouveia de Bulhões (OGB)",
                            signature2: "Diretor da Caixa de Amortização（摊销基金局局长）: Sérgio Augusto Ribeiro (SAR)",
                            issueDate: "157mm * 67mm",
                            withdrawnDate: "1967年5月13日",
                            size: "",
                            wmk: "无水印/Without Watermark",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/brazil/25580355-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/brazil/25580355-2.jpg"
                        }
                    ]
                }
            ]
        }
    ]
};
