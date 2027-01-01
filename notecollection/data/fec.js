// data/fec.js
const fecData = {
    name: "外汇兑换券",
    icon: null,
    desc: "Foreign Exchange Certificate",
    // 详情页字段配置
    detailFields: [
        { key: "version", label: "冠字号码" },
        { key: "bank", label: "发行方" },
        { key: "year", label: "发行年份" },
        { key: "issueDate", label: "发行日期" },
        { key: "size", label: "标准尺寸" },
        { key: "actualSize", label: "实际尺寸" },
        { key: "wmk", label: "水印" },
        { key: "copyId", label: "评级证书编号" },
        { key: "condition", label: "评级分数" },
        { key: "price", label: "购入价格" },
        { key: "purchaseDate", label: "购入日期" },
        { key: "krause", label: "纸币目录编号" }
    ],
    readmes: [
        { title: "一篇浅薄的论文：从外汇兑换券看我国改革开放初期的制度转型", content: "file:readmes/fec_history_paper.html" }
    ],
    series: [
        {
            seriesName: "1979年 1角 黄果树瀑布",
            year: "1979",
            varieties: [
                {
                    varietyName: "五星火炬水印",
                    copies: [
                        {
                            copyId: 26685745,
                            year: 1979,
                            purchaseDate: "2026年5月30日",
                            price: "255元",
                            bank: "中国银行",
                            version: "ZA000000 17458",
                            condition: "ACG 66E",
                            krause: "FX1s",
                            issueDate: "1980年4月1日",
                            size: "128mm * 49mm",
                            wmk: "五星火炬/Star&Torch",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/fec/17458-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/fec/17458-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "五星水印",
                    copies: [
                        {
                            copyId: 26011870,
                            year: 1979,
                            purchaseDate: "2025年10月20日",
                            price: "76元",
                            bank: "中国银行",
                            version: "AI172872",
                            condition: "ACG 67E",
                            krause: "FX1a",
                            issueDate: "1980年4月1日",
                            size: "128mm * 49mm",
                            wmk: "五星/Stars",
                            remark: "无荧光",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/fec/AI172872-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/fec/AI172872-2.jpg"
                        },
                        {
                            copyId: 21989222,
                            year: 1979,
                            purchaseDate: "2025年12月31日",
                            price: "66元",
                            bank: "中国银行",
                            version: "DL832836",
                            condition: "ACG 66E",
                            krause: "FX1a",
                            issueDate: "1980年4月1日",
                            size: "128mm * 49mm",
                            wmk: "五星/Stars",
                            remark: "有荧光",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/fec/DL832836-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/fec/DL832836-2.jpg"
                        }
                    ]
                }
            ]
        },
        {
            seriesName: "1979年 5角 天坛",
            year: "1979",
            copies: [
                {
                    copyId: 19328781,
                    year: 1979,
                    purchaseDate: "2025年12月31日",
                    price: "67元",
                    bank: "中国银行",
                    version: "ZN611794",
                    condition: "ACG 66E",
                    krause: "FX2",
                    issueDate: "1980年4月1日",
                    size: "134mm * 52mm",
                    wmk: "五星火炬/Star&Torch",
                    remark: "",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/fec/ZN611794-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/fec/ZN611794-2.jpg"
                }
            ]
        },
        {
            seriesName: "1979年 1元 三潭印月",
            year: "1979",
            copies: [
                {
                    copyId: 21989306,
                    year: 1979,
                    purchaseDate: "2025年12月31日",
                    price: "67元",
                    bank: "中国银行",
                    version: "DN598149",
                    condition: "ACG 67E",
                    krause: "FX3",
                    issueDate: "1980年4月1日",
                    size: "152mm * 58mm",
                    wmk: "五星火炬/Star&Torch",
                    remark: "",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/fec/DN598149-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/fec/DN598149-2.jpg"
                }
            ]
        },
        {
            seriesName: "1979年 5元 黄山",
            year: "1979",
            copies: [
                {
                    copyId: 13775740,
                    year: 1979,
                    purchaseDate: "2025年12月31日",
                    price: "168元",
                    bank: "中国银行",
                    version: "ZZ756837",
                    condition: "ACG 67E",
                    krause: "FX4",
                    issueDate: "1980年4月1日",
                    size: "158mm * 62mm",
                    wmk: "五星火炬/Star&Torch",
                    remark: "",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/fec/ZZ756837-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/fec/ZZ756837-2.jpg"
                }
            ]
        },
        {
            seriesName: "1979年 10元 长江三峡",
            year: "1979",
            copies: [
                {
                    copyId: "2056960-089",
                    year: 1979,
                    purchaseDate: "2025年11月16日",
                    price: "650元",
                    bank: "中国银行",
                    version: "ZA000000 19589",
                    condition: "PMG 66E",
                    krause: "FX5s",
                    issueDate: "1980年4月1日",
                    size: "164mm * 67mm",
                    wmk: "五星火炬/Star&Torch",
                    remark: "",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/fec/19589-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/fec/19589-2.jpg"
                }
            ]
        },
        {
            seriesName: "1979年 50元 象鼻山",
            year: "1979",
            copies: [
                {
                    copyId: 16865470,
                    year: 1979,
                    purchaseDate: "2025年12月31日",
                    price: "850元",
                    bank: "中国银行",
                    version: "ZA000000 17376",
                    condition: "ACG 67E",
                    krause: "FX6s",
                    issueDate: "1980年4月1日",
                    size: "170mm * 70mm",
                    wmk: "国徽/National Badge",
                    remark: "",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/fec/17376-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/fec/17376-2.jpg"
                }
            ]
        },
        {
            seriesName: "1979年 100元 万里长城",
            year: "1979",
            copies: [
                {
                    copyId: 16865473,
                    year: 1979,
                    purchaseDate: "2025年12月31日",
                    price: "850元",
                    bank: "中国银行",
                    version: "ZA000000 11376",
                    condition: "ACG 66E",
                    krause: "FX7s",
                    issueDate: "1980年4月1日",
                    size: "170mm * 70mm",
                    wmk: "国徽/National Badge",
                    remark: "",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/fec/11376-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/fec/11376-2.jpg"
                }
            ]
        },{
            seriesName: "1988年 50元 漓江春色",
            year: "1988",
            copies: [
                
            ]
        },
        {
            seriesName: "1988年 100元 万里长城",
            year: "1988",
            copies: [
                
            ]
        }
    ]
};