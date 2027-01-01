// data/lecb.js
const lecbData = {
    name: "地方经济建设公债",
    icon: null,
    desc: "Local Economic Construction Bonds",
    detailFields: [
        { key: "version", label: "冠字号码" },
        { key: "bank", label: "发行方" },
        { key: "year", label: "发行年份" },
        { key: "size", label: "标准尺寸" },
        { key: "actualSize", label: "实际尺寸" },
        { key: "copyId", label: "评级证书编号" },
        { key: "condition", label: "评级分数" },
        { key: "price", label: "购入价格" },
        { key: "purchaseDate", label: "购入日期" },
        { key: "krause", label: "纸币目录编号" }
    ],
    readme: {
        title: "中华人民共和国地方经济建设公债条例",
        content: "file:readmes/lecb_ordinance.html"
    },
    series: [
        // ==================== 四川省 1959年 ====================
        {
            seriesName: "四川省 1959年",
            year: "1959",
            // 新增 readme：显示在品种列表页（与各个面额并列，在上方）
            readme: {
                title: "四川省一九五九年地方经济建设公债发行办法",
                content: "file:readmes/lecb_sichuan_1959_ordinance.html"
            },
            varieties: [
                {
                    varietyName: "1元 棉田丰收",
                    copies: [
                        {
                            copyId: 26992544,
                            year: 1959,
                            actualSize: "光学测量 131.75mm * 81.21mm",
                            version: "ⅠⅡⅢ06173849",
                            bank: "四川省人民委员会",
                            condition: "ACG 62E",
                            price: "130元",
                            purchaseDate: "2026年4月24日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/lecb/123-06173849-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/lecb/123-06173849-2.jpg"
,
                            // 完整八面图：正/背之外的六张（-3/-4 侧光、-5/-6 透光、-7/-8 荧光）
                            imgExtra: {
                                sideLight: ["https://tong-xiangjie.github.io/notecollection/image/lecb/123-06173849-3.jpg", "https://tong-xiangjie.github.io/notecollection/image/lecb/123-06173849-4.jpg"],
                                transmit:  ["https://tong-xiangjie.github.io/notecollection/image/lecb/123-06173849-5.jpg", "https://tong-xiangjie.github.io/notecollection/image/lecb/123-06173849-6.jpg"],
                                uv:        ["https://tong-xiangjie.github.io/notecollection/image/lecb/123-06173849-7.jpg", "https://tong-xiangjie.github.io/notecollection/image/lecb/123-06173849-8.jpg"]
                            },
                        }
                    ]
                }
                // 可继续添加：2元、5元、10元、50元等面值
            ]
        },
        // 可继续添加：其他省份或年份，如四川省1960年、北京市1959年等
        {
            seriesName: "福建省 1960年",
            year: "1960",
            // 新增 readme：显示在品种列表页（与各个面额并列，在上方）
            readme: {
                title: "福建省地方经济建设公债条例",
                content: "file:readmes/lecb_fujian_ordinance.html"
            },
            varieties: [
                {
                    varietyName: "1元 东圳水库",
                    readme: {
                        title: "福建省1960年地方经济建设公债1元券赏析",
                        content: "file:readmes/1960_fujianlocaldebt_1yuan.html"
                    },
                    copies: [
                        {
                            copyId: 26992540,
                            year: 1960,
                            actualSize: "光学测量 126.66mm * 79.32mm",
                            version: "1566062",
                            bank: "福建省人民委员会",
                            condition: "ACG 62E",
                            price: "135元",
                            purchaseDate: "2026年6月1日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/lecb/1566062-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/lecb/1566062-2.jpg"
,
                            // 完整八面图：正/背之外的六张（-3/-4 侧光、-5/-6 透光、-7/-8 荧光）
                            imgExtra: {
                                sideLight: ["https://tong-xiangjie.github.io/notecollection/image/lecb/1566062-3.jpg", "https://tong-xiangjie.github.io/notecollection/image/lecb/1566062-4.jpg"],
                                transmit:  ["https://tong-xiangjie.github.io/notecollection/image/lecb/1566062-5.jpg", "https://tong-xiangjie.github.io/notecollection/image/lecb/1566062-6.jpg"],
                                uv:        ["https://tong-xiangjie.github.io/notecollection/image/lecb/1566062-7.jpg", "https://tong-xiangjie.github.io/notecollection/image/lecb/1566062-8.jpg"]
                            },
                        },{
                            copyId: 26992541,
                            year: 1960,
                            actualSize: "光学测量 126.66mm * 79.31mm",
                            version: "1566063",
                            bank: "福建省人民委员会",
                            condition: "ACG 62E",
                            price: "135元",
                            purchaseDate: "2026年6月1日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/lecb/1566063-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/lecb/1566063-2.jpg"
,
                            // 完整八面图：正/背之外的六张（-3/-4 侧光、-5/-6 透光、-7/-8 荧光）
                            imgExtra: {
                                sideLight: ["https://tong-xiangjie.github.io/notecollection/image/lecb/1566063-3.jpg", "https://tong-xiangjie.github.io/notecollection/image/lecb/1566063-4.jpg"],
                                transmit:  ["https://tong-xiangjie.github.io/notecollection/image/lecb/1566063-5.jpg", "https://tong-xiangjie.github.io/notecollection/image/lecb/1566063-6.jpg"],
                                uv:        ["https://tong-xiangjie.github.io/notecollection/image/lecb/1566063-7.jpg", "https://tong-xiangjie.github.io/notecollection/image/lecb/1566063-8.jpg"]
                            },
                        },{
                            copyId: 26992542,
                            year: 1960,
                            actualSize: "光学测量 126.65mm * 79.32mm",
                            version: "1566064",
                            bank: "福建省人民委员会",
                            condition: "ACG 60E",
                            price: "135元",
                            purchaseDate: "2026年6月1日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/lecb/1566064-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/lecb/1566064-2.jpg"
,
                            // 完整八面图：正/背之外的六张（-3/-4 侧光、-5/-6 透光、-7/-8 荧光）
                            imgExtra: {
                                sideLight: ["https://tong-xiangjie.github.io/notecollection/image/lecb/1566064-3.jpg", "https://tong-xiangjie.github.io/notecollection/image/lecb/1566064-4.jpg"],
                                transmit:  ["https://tong-xiangjie.github.io/notecollection/image/lecb/1566064-5.jpg", "https://tong-xiangjie.github.io/notecollection/image/lecb/1566064-6.jpg"],
                                uv:        ["https://tong-xiangjie.github.io/notecollection/image/lecb/1566064-7.jpg", "https://tong-xiangjie.github.io/notecollection/image/lecb/1566064-8.jpg"]
                            },
                        },{
                            copyId: 26992543,
                            year: 1960,
                            actualSize: "光学测量 126.67mm * 79.36mm",
                            version: "1566065",
                            bank: "福建省人民委员会",
                            condition: "ACG 62E",
                            price: "135元",
                            purchaseDate: "2026年6月1日",
                            krause: "Unlisted",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/lecb/1566065-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/lecb/1566065-2.jpg"
,
                            // 完整八面图：正/背之外的六张（-3/-4 侧光、-5/-6 透光、-7/-8 荧光）
                            imgExtra: {
                                sideLight: ["https://tong-xiangjie.github.io/notecollection/image/lecb/1566065-3.jpg", "https://tong-xiangjie.github.io/notecollection/image/lecb/1566065-4.jpg"],
                                transmit:  ["https://tong-xiangjie.github.io/notecollection/image/lecb/1566065-5.jpg", "https://tong-xiangjie.github.io/notecollection/image/lecb/1566065-6.jpg"],
                                uv:        ["https://tong-xiangjie.github.io/notecollection/image/lecb/1566065-7.jpg", "https://tong-xiangjie.github.io/notecollection/image/lecb/1566065-8.jpg"]
                            },
                        }
                    ]
                }
                // 可继续添加：2元、5元、10元、50元等面值
            ]
        }
    ]
};
