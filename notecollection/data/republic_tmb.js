// data/republic_tmb.js
const republic_tmbData = {
    name: "民国蒙疆银行",
    icon: null,
    desc: "The Mengchiang Bank",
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
            seriesName: "甲号券",
            year: "1938 / 1940",
            varieties: [
                {
                    varietyName: "1940年 1角 骆驼群",
                    copies: [
                        {
                            copyId: 26862989,
                            year: 1940,
                            version: "(48)",
                            bank: "蒙疆银行",
                            print: "凸版印刷株式会社·东京 / LPCT",
                            issueDate: "1938年5月",
                            withdrawnDate: "",
                            size: "104mm * 62mm",
                            actualSize: "光学测量 104.17mm * 61.41mm",
                            condition: "ACG 62E",
                            price: "220元",
                            purchaseDate: "2027年1月2日",
                            krause: "J101A",
                            remark: "首发冠为(1)，关门冠为(95)，每个冠号各发行100万张，共计约发行9500万张。纸币上三次出现的蒙古文为“ᠨᠡᠭᠡᠨ ᠦᠰᠦ”（拉丁转写为negen üsü），意为“一角”。",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_tmb/26862989-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_tmb/26862989-2.jpg",
                            imgExtra: {
                                sideLight: ["https://tong-xiangjie.github.io/notecollection/image/republic_tmb/26862989-3.jpg", "https://tong-xiangjie.github.io/notecollection/image/republic_tmb/26862989-4.jpg"],
                                transmit:  ["https://tong-xiangjie.github.io/notecollection/image/republic_tmb/26862989-5.jpg", "https://tong-xiangjie.github.io/notecollection/image/republic_tmb/26862989-6.jpg"],
                                uv:        ["https://tong-xiangjie.github.io/notecollection/image/republic_tmb/26862989-7.jpg", "https://tong-xiangjie.github.io/notecollection/image/republic_tmb/26862989-8.jpg"]
                            },
                        }
                    ]
                }
            ]
        }
    ]
};
