// data/macau_bnu.js
const macau_bnuData = {
    name: "澳门大西洋银行",
    icon: null,
    desc: "Banco Nacional Ultramarino",
    readmes: [
        { title: "中国纸币尺寸 | 澳门币（澳门元）", content: "file:readmes/banknote_size_macau.html" }
    ],
    detailFields: [
        { key: "version", label: "冠字号码" },
        { key: "bank", label: "发行方" },
        { key: "year", label: "发行年份" },
        { key: "signature", label: "签名" },
        { key: "faceDate", label: "票面日期" },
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
            seriesName: "1990～2003年版",
            year: "1990～2003",
            "varieties": [
                {
                    "varietyName": "澳门币20元",
                    "copies": [
                        {
                            copyId: 26680031,
                            year: 1996,
                            version: "CB010224",
                            bank: "大西洋银行",
                            condition: "ACG 67E",
                            price: "43元",
                            purchaseDate: "2026年7月11日",
                            krause: "66",
                            signature: "",
                            faceDate: "1996年9月1日",
                            size: "",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/macau_bnu/CB010224-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/macau_bnu/CB010224-2.jpg"
                        }
                    ]
                }
            ]
        },{
            seriesName: "2020年版",
            year: "2020",
            "varieties": [
                {
                    "varietyName": "澳门元10元",
                    "copies": [
                        {
                            copyId: 26626158,
                            year: 2020,
                            version: "AA109943",
                            bank: "大西洋银行",
                            condition: "ACG 66E",
                            price: "39.5元",
                            purchaseDate: "2026年2月14日",
                            krause: "90",
                            signature: "董事会：António José Félix de Carvalho，José João de Deus Duarte",
                            faceDate: "2020年5月18日",
                            size: "138mm * 69mm",
                            remark: "至今未知当时为什么要买一张这个并且送评。后来见到了无数张分数/号码比这个好看，但价格比这个要低的同版纸币（下面那张复品就是个例子）。也许就当买个教训？",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/macau_bnu/AA109943-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/macau_bnu/AA109943-2.jpg"
                        },{
                            copyId: 22831461,
                            year: 2020,
                            version: "AA548850",
                            bank: "大西洋银行",
                            condition: "ACG 68E",
                            price: "21元",
                            purchaseDate: "2026年12月6日",
                            krause: "90",
                            signature: "董事会：António José Félix de Carvalho，José João de Deus Duarte",
                            faceDate: "2020年5月18日",
                            size: "138mm * 69mm",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/macau_bnu/22831461-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/macau_bnu/22831461-2.jpg"
                        }
                    ]
                }
            ]
        }
    ]
};
