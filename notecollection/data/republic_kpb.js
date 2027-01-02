// data/republic_kpb.js
const republic_kpbData = {
    name: "民国广东省银行",
    icon: null,
    desc: "The Kuangtung Provincial Bank",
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
    readmes: [
        { title: "民国纸币签名版别图鉴 | 广东省银行篇", content: "file:readmes/republic_signatures_on_notes_editions_kpb.html" }
    ],

    series: [
        /*本来想留，考虑再三还是挂网上卖掉算了，原来的数据留作纪念
        {
            seriesName: "中华民国七年（1918年） 美钞版 兑换券",
            year: "1918",
            varieties: [
                {
                    varietyName: "1918年 10元 加盖“省立”",
                    copies: [
                        {
                            copyId: 27104088,
                            year: 1918,
                            version: "343984",
                            bank: "广东省银行/The Kuangtung Provincial Bank",
                            print: "美国钞票公司/ABNC",
                            signature1: "",
                            signature2: "",
                            issueDate: "",
                            withdrawnDate: "",
                            size: "",
                            condition: "ACG 60",
                            price: "415元",
                            purchaseDate: "2026年8月12日",
                            krause: "S2403c",
                            remark: "大“七”版。肉眼可见有裁切，并且凹凸感尽失，纸币中间似乎存在修复痕迹。",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/343984-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/343984-2.jpg"
                        }
                    ]
                }
            ]
        },*/
        {
            seriesName: "中华民国二十三年（1934年） 新华版 银毫券",
            year: "1934",
            varieties: [
                {
                    varietyName: "1934年 1毫 帆船",
                    copies: [
                        {
                            copyId: 26835261,
                            year: 1934,
                            version: "A9579299",
                            bank: "广东省银行/The Kuangtung Provincial Bank",
                            print: "新华雕刻公司/HHEC",
                            signature1: "行长：沈载和",
                            signature2: "副行长：霍宝材",
                            issueDate: "",
                            withdrawnDate: "",
                            size: "98mm * 53mm",
                            actualSize: "光学测量 96.76mm * 53.63mm",
                            condition: "ACG 64E",
                            price: "188.8元",
                            purchaseDate: "2026年12月4日",
                            krause: "S2431a",
                            remark: "单字轨 | 这张原价是233元，收藏了有一段时间。购买日当天15点22分乱刷闲鱼突然发现当天14点39分推送的“收藏宝贝降价提醒”，起初还担心是有其他买家砍价售出导致的降价，结果点进去一看是卖家主动降了44.2元！原本还犹犹豫豫（因为还有一张PMG 64E的售260元），这下我不犹豫了，毕竟犹豫就会败北——直接拿下！（另外，这张是不是还能算是2579这几个数字组成的我的生日号？）",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/26835261-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/26835261-2.jpg",
                            imgExtra: {
                                sideLight: ["https://tong-xiangjie.github.io/notecollection/image/republic_kpb/26835261-3.jpg", "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/26835261-4.jpg"],
                                transmit:  ["https://tong-xiangjie.github.io/notecollection/image/republic_kpb/26835261-5.jpg", "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/26835261-6.jpg"],
                                uv:        ["https://tong-xiangjie.github.io/notecollection/image/republic_kpb/26835261-7.jpg", "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/26835261-8.jpg"]
                            },
                        }
                    ]
                }
            ]
        },
        {
            seriesName: "中华民国三十八年（1949年） 中华书局版 大洋票",
            year: "1949",
            varieties: [
                {
                    varietyName: "1949年 1分",
                    copies: [
                        {
                            copyId: 23598256,
                            year: 1949,
                            version: "AK",
                            bank: "广东省银行",
                            print: "中华书局股份有限公司/CHB",
                            signature1: "无",
                            signature2: "无",
                            issueDate: "1949年6月30日",
                            withdrawnDate: "1949年10月12日",
                            size: "98mm * 50mm",
                            actualSize: "手工测量 100.2mm * 50.20mm",
                            condition: "ACG 66E",
                            price: "158元",
                            purchaseDate: "2026年3月1日",
                            krause: "S2452",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/AK-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/AK-2.jpg"
                        }
                    ]
                },{
                    varietyName: "1949年 5分",
                    copies: [
                        {
                            copyId: 21100676,
                            year: 1949,
                            version: "AJ",
                            bank: "广东省银行",
                            print: "中华书局股份有限公司/CHB",
                            signature1: "无",
                            signature2: "无",
                            issueDate: "1949年6月30日",
                            withdrawnDate: "1949年10月12日",
                            size: "98mm * 50mm",
                            actualSize: "手工测量 99.4mm * 49.5mm",
                            condition: "ACG 66E",
                            price: "68元",
                            purchaseDate: "2026年2月28日",
                            krause: "S2453",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/AJ-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/AJ-2.jpg"
                        }
                    ]
                },{
                    varietyName: "1949年 1角 广州中山纪念堂",
                    copies: [
                        {
                            copyId: 22686190,
                            year: 1949,
                            version: "AU338113",
                            bank: "广东省银行",
                            print: "中华书局股份有限公司/CHB",
                            signature1: "",
                            signature2: "",
                            issueDate: "1949年6月6日",
                            withdrawnDate: "1949年10月12日",
                            size: "104mm * 52mm",
                            actualSize: "手工测量 103.8mm * 51.0mm",
                            condition: "ACG 65E",
                            price: "35元",
                            purchaseDate: "2026年2月1日",
                            krause: "S2454",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/AU338113-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/AU338113-2.jpg"
                        }
                    ]
                },{
                    varietyName: "1949年 5角 广州中山纪念堂",
                    copies: [
                        {
                            copyId: 15940367,
                            year: 1949,
                            version: "AB296519",
                            bank: "广东省银行",
                            print: "中华书局股份有限公司/CHB",
                            issueDate: "1949年6月6日",
                            withdrawnDate: "1949年10月12日",
                            size: "104mm * 52mm",
                            actualSize: "手工测量 103.5mm * 52.0mm",
                            condition: "ACG 66E",
                            price: "85元",
                            purchaseDate: "2026年2月1日",
                            krause: "S2455",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/AB296519-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/AB296519-2.jpg"
                        }
                    ]
                },{
                    varietyName: "1949年 1元 广州中山纪念堂",
                    copies: [
                        {
                            copyId: 16189636,
                            year: 1949,
                            version: "AS933975",
                            bank: "广东省银行",
                            print: "中华书局股份有限公司/CHB",
                            issueDate: "1949年7月1日",
                            withdrawnDate: "1949年10月12日",
                            size: "148mm * 60mm",
                            actualSize: "手工测量 148.0mm * 60.1mm",
                            condition: "ACG 66E",
                            price: "70元",
                            purchaseDate: "2026年1月8日",
                            krause: "S2456",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/AS933975-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/AS933975-2.jpg"
                        }
                    ]
                },{
                    varietyName: "1949年 5元 广州中山纪念堂",
                    copies: [
                        {
                            copyId: 19272435,
                            year: 1949,
                            version: "AE184274",
                            bank: "广东省银行",
                            print: "中华书局股份有限公司/CHB",
                            issueDate: "未正式发行（原计划于1949年7月1日发行）",
                            withdrawnDate: "未正式发行",
                            size: "148mm * 60mm",
                            actualSize: "手工测量 147.7mm * 59.9mm",
                            condition: "ACG 65E",
                            price: "77元",
                            purchaseDate: "2026年1月24日",
                            krause: "S2457",
                            remark: "因国民政府中央推行银元券，5元及以上面额主币发行被中止。",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/AE184274-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/AE184274-2.jpg"
                        }
                    ]
                },{
                    varietyName: "1949年 10元 广州中山纪念堂",
                    copies: [
                        {
                            copyId: 18005011,
                            year: 1949,
                            version: "AQ995712",
                            bank: "广东省银行",
                            print: "中华书局股份有限公司/CHB",
                            issueDate: "未正式发行（原计划于1949年7月1日发行）",
                            withdrawnDate: "未正式发行",
                            size: "148mm * 60mm",
                            actualSize: "手工测量 147.9mm * 60.0mm",
                            condition: "ACG 65E",
                            price: "96元",
                            purchaseDate: "2026年2月1日",
                            krause: "S2458",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/AQ995712-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/AQ995712-2.jpg"
                        }
                    ]
                },{
                    varietyName: "1949年 100元 广州中山纪念堂",
                    copies: [
                        {
                            copyId: 19186411,
                            year: 1949,
                            version: "AA147037",
                            bank: "广东省银行",
                            print: "中华书局股份有限公司/CHB",
                            issueDate: "未正式发行（原计划于1949年7月1日发行）",
                            withdrawnDate: "未正式发行",
                            size: "148mm * 60mm",
                            actualSize: "手工测量 147.9mm * 59.2mm",
                            condition: "ACG 66E",
                            price: "230元",
                            purchaseDate: "2026年2月5日",
                            krause: "S2459",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/AA147037-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/republic_kpb/AA147037-2.jpg"
                        }
                    ]
                }
            ]
        }
    ]
};
