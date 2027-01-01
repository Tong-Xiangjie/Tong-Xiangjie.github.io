// data/taiwan.js
const taiwanData = {
    name: "台币",
    icon: null,
    desc: "Taiwan Currency",
    detailFields: [
        { key: "version", label: "冠字号码" },
        { key: "bank", label: "发行方" },
        { key: "year", label: "发行年份" },
        { key: "size", label: "标准尺寸" },
        { key: "actualSize", label: "实际尺寸" },
        { key: "print", label: "印刷机构" },
        { key: "copyId", label: "评级证书编号" },
        { key: "condition", label: "评级分数" },
        { key: "price", label: "购入价格" },
        { key: "purchaseDate", label: "购入日期" },
        { key: "krause", label: "纸币目录编号" }
    ],

    series: [
        {
            seriesName: "战后旧台币",
            year: "1946～1949",
            varieties: [
                {
                    varietyName: "第一批 中华民国三十五年（1946年） 1元",
                    copies: [
                        {
                            copyId: 27104086,
                            year: 1946,
                            actualSize: "光学测量 129.54mm * 69.41mm",
                            version: "AU972508",
                            bank: "台湾银行",
                            condition: "ACG 66E",
                            price: "153元",
                            purchaseDate: "2026年7月18日",
                            krause: "1935",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/AU972508-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/AU972508-2.jpg",
                            // 完整八面图：正/背之外的六张（-3/-4 侧光、-5/-6 透光、-7/-8 荧光）
                            imgExtra: {
                                sideLight: ["https://tong-xiangjie.github.io/notecollection/image/taiwan/AU972508-3.jpg", "https://tong-xiangjie.github.io/notecollection/image/taiwan/AU972508-4.jpg"],
                                transmit:  ["https://tong-xiangjie.github.io/notecollection/image/taiwan/AU972508-5.jpg", "https://tong-xiangjie.github.io/notecollection/image/taiwan/AU972508-6.jpg"],
                                uv:        ["https://tong-xiangjie.github.io/notecollection/image/taiwan/AU972508-7.jpg", "https://tong-xiangjie.github.io/notecollection/image/taiwan/AU972508-8.jpg"]
                            },
                        }
                    ]
                },{
                    varietyName: "第一批 中华民国三十五年（1946年） 10元",
                    copies: [
                        {
                            copyId: 27104087,
                            year: 1946,
                            actualSize: "光学测量 140.55mm * 76.31mm",
                            version: "CA609471",
                            bank: "台湾银行",
                            condition: "ACG 66E",
                            price: "131元",
                            purchaseDate: "2026年7月11日",
                            krause: "1937",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/CA609471-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/CA609471-2.jpg",
                            // 完整八面图：正/背之外的六张（-3/-4 侧光、-5/-6 透光、-7/-8 荧光）
                            imgExtra: {
                                sideLight: ["https://tong-xiangjie.github.io/notecollection/image/taiwan/CA609471-3.jpg", "https://tong-xiangjie.github.io/notecollection/image/taiwan/CA609471-4.jpg"],
                                transmit:  ["https://tong-xiangjie.github.io/notecollection/image/taiwan/CA609471-5.jpg", "https://tong-xiangjie.github.io/notecollection/image/taiwan/CA609471-6.jpg"],
                                uv:        ["https://tong-xiangjie.github.io/notecollection/image/taiwan/CA609471-7.jpg", "https://tong-xiangjie.github.io/notecollection/image/taiwan/CA609471-8.jpg"]
                            },
                        }
                    ]
                }
            ]
        },{
            seriesName: "第一套横式新台币",
            year: "1960～1968",
            varieties: [
                {
                    varietyName: "中华民国五十年（1961年） 1元",
                    copies: [
                        {
                            copyId: 27104074,
                            year: 1961,
                            version: "H310826F",
                            bank: "台湾银行",
                            condition: "ACG 63E",
                            price: "60元",
                            purchaseDate: "2026年7月18日",
                            krause: "1971a",
                            print:"台湾银行印刷所/PFBT",
                            remark: "中央水印",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/H310826F-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/H310826F-2.jpg"
                        },{
                            copyId: 27104075,
                            year: 1961,
                            version: "K435010S",
                            bank: "台湾银行",
                            condition: "ACG 65E",
                            price: "62元",
                            purchaseDate: "2026年7月18日",
                            krause: "1971a",
                            print:"台湾银行印刷所/PFBT",
                            remark: "无水印",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/K435010S-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/K435010S-2.jpg"
                        },{
                            copyId: 27104076,
                            year: 1961,
                            version: "G823517F",
                            bank: "台湾银行",
                            condition: "ACG 60",
                            price: "52元",
                            purchaseDate: "2026年7月18日",
                            krause: "1971b",
                            print:"台湾银行印刷所/PFBT",
                            remark: "有“H”记；平版印刷，辅币荒期间（1970～1973）发行。这张居然没有评上EPQ，也许是印刷质量太差的问题？",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/G823517F-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/G823517F-2.jpg"
                        }
                    ]
                },{
                    varietyName: "中华民国五十年（1961年） 5元",
                    copies: [
                        {
                            copyId: 27104077,
                            year: 1961,
                            version: "N482792K",
                            bank: "台湾银行",
                            condition: "ACG 64E",
                            price: "185元",
                            purchaseDate: "2026年7月18日",
                            krause: "1972",
                            print:"中央印制厂/CEPP",
                            remark: "平3版，布币水印",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/N482792K-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/N482792K-2.jpg"
                        },{
                            copyId: 27104078,
                            year: 1961,
                            version: "V136765K",
                            bank: "台湾银行",
                            condition: "ACG 65E",
                            price: "112元",
                            purchaseDate: "2026年7月18日",
                            krause: "1972",
                            print:"中央印制厂/CEPP",
                            remark: "圆3版，布币水印",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/V136765K-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/V136765K-2.jpg"
                        }
                    ]
                },{
                    varietyName: "中华民国四十九年（1960年） 红10元 中华民国五十七年（1968年）发行",
                    copies: [
                        {
                            copyId: 27104079,
                            year: 1968,
                            version: "Z565788R",
                            bank: "台湾银行",
                            condition: "ACG 65E",
                            price: "115元",
                            purchaseDate: "2026年7月18日",
                            krause: "1970",
                            print:"",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/Z565788R-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/Z565788R-2.jpg"
                        }
                    ]
                }
            ]
        },{
            seriesName: "第二套横式新台币",
            year: "1969～1970",
            varieties: [
                {
                    varietyName: "中华民国五十八年（1969年） 10元",
                    copies: [
                        {
                            copyId: 27104080,
                            year: 1969,
                            version: "E348986F",
                            bank: "台湾银行",
                            condition: "ACG 64E",
                            price: "73元",
                            purchaseDate: "2026年7月18日",
                            krause: "1979a",
                            print: "中央印制厂/CEPP",
                            remark: "正常版式",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/E348986F-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/E348986F-2.jpg"
                        }
                    ]
                },{
                    varietyName: "中华民国五十九年（1970年） 50元",
                    copies: [
                        {
                            copyId: 27104082,
                            year: 1970,
                            version: "K606546R",
                            bank: "台湾银行",
                            condition: "ACG 64E",
                            price: "207元",
                            purchaseDate: "2026年7月18日",
                            krause: "1980",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/K606546R-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/K606546R-2.jpg"
                        }
                    ]
                }
            ]
        },{
            seriesName: "第三套横式新台币",
            year: "1972～1976",
            varieties: [
                {
                    varietyName: "中华民国六十五年（1976年） 10元",
                    copies: [
                        {
                            copyId: 26626181,
                            year: 1976,
                            version: "SW377511AN",
                            bank: "台湾银行",
                            condition: "ACG 67E",
                            price: "57元",
                            purchaseDate: "2026年3月1日",
                            krause: "1984",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/SW377511AN-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/SW377511AN-2.jpg"
                        }
                    ]
                },{
                    varietyName: "中华民国六十一年（1972年） 50元",
                    copies: [
                        {
                            copyId: 27104083,
                            year: 1972,
                            version: "H296773C",
                            bank: "台湾银行",
                            condition: "ACG 66E",
                            price: "66元",
                            purchaseDate: "2026年7月18日",
                            krause: "1982",
                            remark: "组记D字",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/H296773C-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/H296773C-2.jpg"
                        }
                    ]
                },{
                    varietyName: "中华民国六十一年（1972年） 100元",
                    copies: [
                        {
                            copyId: 26626182,
                            year: 1972,
                            version: "X587444W",
                            bank: "台湾银行",
                            condition: "ACG 67E",
                            price: "102元",
                            purchaseDate: "2026年3月1日",
                            krause: "1983",
                            remark: "组记G字",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/X587444W-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/X587444W-2.jpg"
                        }
                    ]
                }
            ]
        },{
            seriesName: "第五套横式新台币",
            year: "1999～2004",
            varieties: [
                {
                    varietyName: "中华民国八十九年（2000年） 100元",
                    copies: [
                        {
                            copyId: 26011879,
                            year: 2000,
                            version: "XC501317PW",
                            bank: "中央银行",
                            condition: "ACG 67E",
                            price: "58元",
                            purchaseDate: "2025年10月13日",
                            krause: "1991",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/XC501317PW-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/XC501317PW-2.jpg"
                        },{
                            copyId: 27104084,
                            year: 2000,
                            version: "BB494156NZ",
                            bank: "中央银行",
                            condition: "ACG 67E",
                            price: "75元",
                            purchaseDate: "2026年7月18日",
                            krause: "1991*",
                            remark: "补号",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/BB494156NZ-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/BB494156NZ-2.jpg"
                        }
                    ]
                },{
                    varietyName: "中华民国九十年（2001年） 200元",
                    copies: [
                        {
                            copyId: 26288335,
                            year: 2001,
                            version: "EP007165YC",
                            bank: "中央银行",
                            condition: "ACG 68E",
                            price: "85元",
                            purchaseDate: "2026年1月7日",
                            krause: "1992",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/EP007165YC-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/EP007165YC-2.jpg"
                        }
                    ]
                },{
                    varietyName: "中华民国八十九年（2000年） 安一版 500元",
                    copies: [
                        {
                            copyId: 26626176,
                            year: 2000,
                            version: "JP677873VB",
                            bank: "中央银行",
                            condition: "ACG 67E",
                            price: "262元",
                            purchaseDate: "2026年2月14日",
                            krause: "1993",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/JP677873VB-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/JP677873VB-2.jpg"
                        }
                    ]
                },{
                    varietyName: "中华民国九十三年（2004年） 安二版 500元",
                    copies: [
                        {
                            copyId: 26626177,
                            year: 2004,
                            version: "HN723051XB",
                            bank: "中央银行",
                            condition: "ACG 68E",
                            price: "165元",
                            purchaseDate: "2026年3月1日",
                            krause: "1996",
                            remark: "新版500元，正面为棒球运动图案，背面为梅花鹿。",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/HN723051XB-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/HN723051XB-2.jpg"
                        }
                    ]
                },{
                    varietyName: "中华民国八十八年（1999年） 安一版 1000元",
                    copies: [
                        {
                            copyId: 26626179,
                            year: 1999,
                            version: "BR727635YJ",
                            bank: "中央银行",
                            condition: "ACG 68E",
                            price: "394元",
                            purchaseDate: "2026年2月14日",
                            krause: "1994",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/BR727635YJ-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/BR727635YJ-2.jpg"
                        }
                    ]
                },{
                    varietyName: "中华民国九十三年（2004年） 安二版 1000元",
                    copies: [
                        {
                            copyId: 26626178,
                            year: 2004,
                            version: "WJ052676RZ",
                            bank: "中央银行",
                            condition: "ACG 67E",
                            price: "287元",
                            purchaseDate: "2026年3月1日",
                            krause: "1997",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/WJ052676RZ-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/WJ052676RZ-2.jpg"
                        }
                    ]
                },{
                    varietyName: "中华民国九十年（2001年） 2000元",
                    copies: [
                        {
                            copyId: 26626180,
                            year: 2001,
                            version: "BQ899363YE",
                            bank: "中央银行",
                            condition: "ACG 67E",
                            price: "557元",
                            purchaseDate: "2026年3月1日",
                            krause: "1995",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/BQ899363YE-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/BQ899363YE-2.jpg"
                        }
                    ]
                }
            ]
        },{
            seriesName: "金门地区专用钞券",
            year: "1949～1981",
            varieties: [
                {
                    varietyName: "中华民国三十八年（1949年） 1元",
                    copies: [
                        {
                            copyId: 27104072,
                            year: 1949,
                            version: "A779086K",
                            bank: "台湾银行",
                            condition: "ACG 64E",
                            price: "173元",
                            purchaseDate: "2026年7月11日",
                            krause: "R101",
                            print:"中央印制厂/CEPP",
                            remark: "平3版（可惜了这张的冠号没带3）",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/A779086K-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/A779086K-2.jpg"
                        }
                    ]
                }
            ]
        },{
            seriesName: "马祖地区专用钞券",
            year: "1950～1981",
            varieties: [
                {
                    varietyName: "中华民国四十三年（1954年） 1元",
                    copies: [
                        {
                            copyId: 27104073,
                            year: 1954,
                            version: "A795950C",
                            bank: "台湾银行",
                            condition: "ACG 65E",
                            price: "287元",
                            purchaseDate: "2026年7月18日",
                            krause: "R120",
                            print:"中央印制厂/CEPP",
                            remark: "英文前后字轨版",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/taiwan/A795950C-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/taiwan/A795950C-2.jpg"
                        }
                    ]
                }
            ]
        }
    ]
};
