// data/macau_boc.js
const macau_bocData = {
    name: "澳门中国银行",
    icon: null,
    desc: "Banco da China",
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
    readme: {
        title: "新时期中国银行纸币——澳门币",
        content: "file:readmes/mo_boc_0000.html",
                group: "中国银行澳门元钞票",
                groupOrder: 0
    },
    series: [
        // ==================== 1995～2003年版 ====================
        {
            seriesName: "1995～2003年版",
            year: "1995～2003",
                readmes: [
                { title: "中国银行1995版澳门元钞票", content: "file:readmes/mo_boc_1995.html", group: "中国银行澳门元钞票", groupOrder: 1995 },
                { title: "中国银行1995版澳门元钞票（10元面值，不流通）", content: "file:readmes/mo_boc_1995_10.html", group: "中国银行澳门元钞票", groupOrder: 1995.1 },
                { title: "中国银行1996版澳门元钞票", content: "file:readmes/mo_boc_1996.html", group: "中国银行澳门元钞票", groupOrder: 1996 },
                { title: "中国银行1997版澳门元钞票", content: "file:readmes/mo_boc_1997.html", group: "中国银行澳门元钞票", groupOrder: 1997 },
                { title: "中国银行1999版澳门元钞票", content: "file:readmes/mo_boc_1999.html", group: "中国银行澳门元钞票", groupOrder: 1999 },
                { title: "中国银行2001版澳门元钞票", content: "file:readmes/mo_boc_2001.html", group: "中国银行澳门元钞票", groupOrder: 2001 },
                { title: "中国银行2002版澳门元钞票", content: "file:readmes/mo_boc_2002.html", group: "中国银行澳门元钞票", groupOrder: 2002 },
                { title: "中国银行2003版澳门元钞票", content: "file:readmes/mo_boc_2003.html", group: "中国银行澳门元钞票", groupOrder: 2003 }
            ],
            varieties: [
                {
                    varietyName: "澳门币10元 东望洋灯塔",
                    copies: [
                        {
                            copyId: 22792421,
                            year: 1995,
                            version: "AK09086",
                            bank: "中国银行",
                            condition: "ACG 66E",
                            price: "52元",
                            purchaseDate: "2026年3月6日",
                            krause: "90",
                            signature: "澳门分行总经理：王振钧",
                            faceDate: "1995年10月16日",
                            size: "138mm * 69mm",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/AK09086-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/AK09086-2.jpg"
                        },{
                            copyId: 22358612,
                            year: 2003,
                            version: "FF52970",
                            bank: "中国银行",
                            condition: "ACG 67E",
                            price: "43元",
                            purchaseDate: "2026年12月10日",
                            krause: "102",
                            signature: "澳门分行总经理：张鸿义",
                            faceDate: "2003年12月8日",
                            size: "138mm * 69mm",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/22358612-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/22358612-2.jpg"
                        }
                    ]
                },{
                    varietyName: "澳门币20元 妈阁庙",
                    copies: [
                        {
                            copyId: 22339799,
                            year: 2003,
                            version: "GE26829",
                            bank: "中国银行",
                            condition: "ACG 66E",
                            price: "30元",
                            purchaseDate: "2026年11月24日",
                            krause: "103",
                            signature: "澳门分行总经理：张鸿义",
                            faceDate: "2003年12月8日",
                            size: "",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/22339799-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/22339799-2.jpg"
                        }
                    ]
                },{
                    varietyName: "澳门币100元 外港客运码头",
                    copies: [
                        {
                            copyId: 23155101,
                            year: 2003,
                            version: "HB11154",
                            bank: "中国银行",
                            condition: "ACG 68E",
                            price: "150元",
                            purchaseDate: "2026年2月19日",
                            krause: "104",
                            signature: "澳门分行总经理：张鸿义",
                            faceDate: "2003年12月8日",
                            size: "153mm * 76.5mm",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/HB11154-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/HB11154-2.jpg"
                        }
                    ]
                }
            ]
        },
        // ==================== 2008～2017年版 ====================
        {
            seriesName: "2008～2017年版",
            year: "2008～2017",
            readme: {
                title: "中国银行2008版澳门元钞票",
                content: "file:readmes/mo_boc_2008.html",
                group: "中国银行澳门元钞票",
                groupOrder: 2008
            },
            varieties: [
                {
                    varietyName: "澳门币10元 妈阁庙",
                    copies: [
                        {
                            copyId: 22308022,
                            year: 2013,
                            version: "BA118169",
                            bank: "中国银行",
                            condition: "ACG 67E",
                            price: "28元",
                            purchaseDate: "2026年3月6日",
                            krause: "108b.1",
                            signature: "澳门分行行长：叶一新",
                            faceDate: "2013年7月1日",
                            size: "138mm * 69mm",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/BA118169-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/BA118169-2.jpg"
                        }
                    ]
                },
                {
                    varietyName: "澳门币20元 大三巴牌坊",
                    copies: [
                        {
                            copyId: 26626159,
                            year: 2008,
                            version: "AR921648",
                            bank: "中国银行",
                            condition: "ACG 68E",
                            price: "48元",
                            purchaseDate: "2026年3月1日",
                            krause: "109a",
                            signature: "澳门分行总经理：叶一新",
                            faceDate: "2008年8月8日",
                            size: "140mm * 69mm",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/AR921648-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/AR921648-2.jpg"
                        },
                        {
                            copyId: 21885475,
                            year: 2013,
                            version: "AJ008699",
                            bank: "中国银行",
                            condition: "ACG 67E",
                            price: "48元",
                            purchaseDate: "2026年4月16日",
                            krause: "109b.1",
                            signature: "澳门分行行长：叶一新",
                            faceDate: "2013年7月1日",
                            size: "140mm * 69mm",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/AJ008699-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/AJ008699-2.jpg"
                        }
                    ]
                }
            ]
        },
        // ==================== 2020年版 ====================
        {
            seriesName: "2020年版",
            year: "2020",
            readme: {
                title: "中国银行2020版澳门元钞票",
                content: "file:readmes/mo_boc_2020.html",
                group: "中国银行澳门元钞票",
                groupOrder: 2020
            },
            varieties: [
                {
                    varietyName: "澳门元10元 澳门旅游塔",
                    copies: [
                        {
                            copyId: 22831460,
                            year: 2020,
                            version: "AD653369",
                            bank: "中国银行",
                            condition: "ACG 68E★",
                            price: "21元",
                            purchaseDate: "2026年12月6日",
                            krause: "129",
                            signature: "澳门分行行长：李光",
                            faceDate: "2020年5月18日",
                            size: "",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/22831460-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/22831460-2.jpg"
                        }
                    ]
                },{
                    varietyName: "澳门元20元 澳门科学馆",
                    copies: [
                        {
                            copyId: 22583754,
                            year: 2020,
                            version: "AN090100",
                            bank: "中国银行",
                            condition: "ACG 66E",
                            price: "41元",
                            purchaseDate: "2026年2月19日",
                            krause: "130",
                            signature: "澳门分行行长：李光",
                            faceDate: "2020年5月18日",
                            size: "143mm * 71.5mm",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/AN090100-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/AN090100-2.jpg"
                        }
                    ]
                },{
                    varietyName: "澳门元50元 镜湖医院历史纪念馆",
                    copies: [
                        {
                            copyId: 23978672,
                            year: 2020,
                            version: "AB235738",
                            bank: "中国银行",
                            condition: "ACG 68E",
                            price: "70元",
                            purchaseDate: "2026年2月21日",
                            krause: "131",
                            signature: "澳门分行行长：贾元兵",
                            faceDate: "2020年5月18日",
                            size: "148mm * 74mm",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/AB235738-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/macau_boc/AB235738-2.jpg"
                        }
                    ]
                }
            ]
        }
    ]
};
