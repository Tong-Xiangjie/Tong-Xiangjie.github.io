// data/rmb4.js
const rmb4Data = {
    name: "第四套人民币",
    icon: null,
    desc: "Fourth Series of the Renminbi",
    readmes: [
        { title: "中国纸币尺寸：人民币（第一至五套）", content: "file:readmes/banknote_size_rmb.html" }
    ],
    // 四版币板块的详情页字段配置
    detailFields: [
        { key: "version", label: "冠字号码" },
        { key: "bank", label: "发行方" },
        { key: "year", label: "发行年份" },
        { key: "issueDate", label: "发行日期" },
        { key: "depositOnlyDate", label: "只收不付日期" },
        { key: "withdrawnDate", label: "停止流通日期" },
        { key: "wmk", label: "水印" },
        { key: "size", label: "标准尺寸" },
        { key: "actualSize", label: "实际尺寸" },
        { key: "copyId", label: "评级证书编号" },
        { key: "condition", label: "评级分数" },
        { key: "price", label: "购入价格" },
        { key: "purchaseDate", label: "购入日期" },
        { key: "krause", label: "纸币目录编号" }
    ],
    series: [
        // ==================== 1角（只有1980年，无varieties层） ====================
        {
            seriesName: "1角",
            year: "1980",
            copies: [
                {
                    copyId: 22668751,
                    year: 1980,
                    version: "SE11609515",
                    bank: "中国人民银行",
                    condition: "ACG 66E",
                    price: "12.5元",
                    purchaseDate: "2025年10月17日",
                    krause: "881a",
                    wmk: "无水印/Without watermark",
                    issueDate: "1988年9月22日",
                    remark: "二冠版",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/SE11609515-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/SE11609515-2.jpg",
                    depositOnlyDate: "",
                    withdrawnDate: "",
                    size: "115mm * 52mm"
                },{
                    copyId: 22668708,
                    year: 1980,
                    version: "SE11609551",
                    bank: "中国人民银行",
                    condition: "ACG 66E",
                    price: "12.5元",
                    purchaseDate: "2025年10月17日",
                    krause: "881a",
                    wmk: "无水印/Without watermark",
                    issueDate: "1988年9月22日",
                    remark: "买的时候老板多发了一张，因此多了一张复品。",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/SE11609551-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/SE11609551-2.jpg",
                    depositOnlyDate: "",
                    withdrawnDate: "",
                    size: "115mm * 52mm"
                },{
                    copyId: 19930079,
                    year: 1980,
                    version: "ZJ00965775",
                    bank: "中国人民银行",
                    condition: "ACG 67E",
                    price: "33元",
                    purchaseDate: "2026年11月1日",
                    krause: "881a*",
                    wmk: "无水印/Without watermark",
                    issueDate: "1988年9月22日",
                    remark: "二冠补号",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/19930079-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/19930079-2.jpg",
                    depositOnlyDate: "",
                    withdrawnDate: "",
                    size: "115mm * 52mm"
                },{
                    copyId: 19681877,
                    year: 1980,
                    version: "F1W9199663",
                    bank: "中国人民银行",
                    condition: "ACG 68E",
                    price: "22元",
                    purchaseDate: "2026年10月21日",
                    krause: "881b",
                    wmk: "无水印/Without watermark",
                    issueDate: "1988年9月22日",
                    remark: "三冠版",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/19681877-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/19681877-2.jpg",
                    depositOnlyDate: "",
                    withdrawnDate: "",
                    size: "115mm * 52mm"
                }
            ]
        },
        // ==================== 2角（只有1980年，无varieties层） ====================
        {
            seriesName: "2角",
            year: "1980",
            copies: [
                {
                    copyId: 16130213,
                    year: 1980,
                    version: "UC85941766",
                    bank: "中国人民银行",
                    condition: "ACG 66E",
                    price: "17.5元",
                    purchaseDate: "2026年9月1日",
                    krause: "882",
                    wmk: "无水印/Without watermark",
                    issueDate: "1988年5月10日",
                    remark: "普通版，和另一张配对买的……不理解为什么买了这么多复品（）",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/UC85941766-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/UC85941766-2.jpg",
                    depositOnlyDate: "",
                    withdrawnDate: "",
                    size: "120mm * 55mm"
                },{
                    copyId: 25523922,
                    year: 1980,
                    version: "AS29332232",
                    bank: "中国人民银行",
                    condition: "ACG 68E",
                    price: "49元",
                    purchaseDate: "2025年10月30日",
                    krause: "882",
                    wmk: "无水印/Without watermark",
                    issueDate: "1988年5月10日",
                    remark: "浅版青绿美翠",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/AS29332232-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/AS29332232-2.jpg",
                    depositOnlyDate: "",
                    withdrawnDate: "",
                    size: "120mm * 55mm"
                },{
                    copyId: 11638246,
                    year: 1980,
                    version: "PA23311571",
                    bank: "中国人民银行",
                    condition: "ACG 68E",
                    price: "18元",
                    purchaseDate: "2026年8月26日",
                    krause: "882",
                    wmk: "无水印/Without watermark",
                    issueDate: "1988年5月10日",
                    remark: "所谓的“精制币”。PA冠是“精制币”的首发冠。个人偏向于认为这个版别是瞎扯，但是经受不住这张价格便宜啊。",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/PA23311571-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/PA23311571-2.jpg",
                    depositOnlyDate: "",
                    withdrawnDate: "",
                    size: "120mm * 55mm"
                },{
                    copyId: 15689571,
                    year: 1980,
                    version: "TC61307820",
                    bank: "中国人民银行",
                    condition: "ACG 67E",
                    price: "26元",
                    purchaseDate: "2025年10月22日",
                    krause: "882",
                    wmk: "无水印/Without watermark",
                    issueDate: "1988年5月10日",
                    remark: "幼线体",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/TC61307820-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/TC61307820-2.jpg",
                    depositOnlyDate: "",
                    withdrawnDate: "",
                    size: "120mm * 55mm"
                },{
                    copyId: 16129114,
                    year: 1980,
                    version: "TH85941766",
                    bank: "中国人民银行",
                    condition: "ACG 66E",
                    price: "17.5元",
                    purchaseDate: "2026年9月1日",
                    krause: "882",
                    wmk: "无水印/Without watermark",
                    issueDate: "1988年5月10日",
                    remark: "幼线体。见到过一些TH冠的8002不是幼线体。",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/TH85941766-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/TH85941766-2.jpg",
                    depositOnlyDate: "",
                    withdrawnDate: "",
                    size: "120mm * 55mm"
                },{
                    copyId: "1848046-081",
                    year: 1980,
                    version: "WA38558481",
                    bank: "中国人民银行",
                    condition: "PMG 66E",
                    price: "60元",
                    purchaseDate: "2026年9月1日",
                    krause: "882e",
                    wmk: "无水印/Without watermark",
                    issueDate: "1988年5月10日",
                    remark: "幼线体混码：个位普",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/WA38558481-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/WA38558481-2.jpg",
                    depositOnlyDate: "",
                    withdrawnDate: "",
                    size: "120mm * 55mm"
                }
            ]
        },
        // ==================== 5角（只有1980年，无varieties层） ====================
        {
            seriesName: "5角",
            year: "1980",
            copies: [
                {
                    copyId: 23311100,
                    year: 1980,
                    version: "AM11901126",
                    bank: "中国人民银行",
                    condition: "ACG 65E",
                    price: "10元",
                    purchaseDate: "2025年10月5日",
                    krause: "883a",
                    wmk: "无水印/Without watermark",
                    issueDate: "1987年4月27日",
                    remark: "",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/AM11901126-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/AM11901126-2.jpg",
                    depositOnlyDate: "",
                    withdrawnDate: "",
                    size: "125mm * 58mm"
                },{
                    copyId: "26BICE02",
                    year: 1980,
                    version: "B6M7227077",
                    bank: "中国人民银行",
                    condition: "源泰评级 真品",
                    price: "0元",
                    purchaseDate: "2026年10月31日",
                    krause: "883b",
                    wmk: "无水印/Without watermark",
                    issueDate: "1987年4月27日",
                    remark: "2026年第30届北京国际钱币博览会上注册“赵涌在线”转转盘抽奖获赠。其实这个软件早就已经注册过了。这张号码其实也还不错。",
                    img1: "https://tong-xiangjie.github.io/funcollection/expo2026/images/26BICE02-01.jpg",
                    img2: "https://tong-xiangjie.github.io/funcollection/expo2026/images/26BICE02-02.jpg",
                    depositOnlyDate: "",
                    withdrawnDate: "",
                    size: "125mm * 58mm"
                }
            ]
        },
        // ==================== 1元（有多个年份，需要varieties层） ====================
        {
            seriesName: "1元 万里长城",
            year: "1980～1996",
            varieties: [
                {
                    varietyName: "1980年版",
                    copies: [
                        {
                            copyId: 20087625,
                            year: 1980,
                            version: "GZ93445496",
                            bank: "中国人民银行",
                            condition: "ACG 67E",
                            price: "28元",
                            purchaseDate: "2026年2月18日",
                            krause: "884",
                            wmk: "满版古币水印/Pu Coin(Pants&Coins)",
                            issueDate: "1988年5月10日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/GZ93445496-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/GZ93445496-2.jpg",
                            depositOnlyDate: "",
                            withdrawnDate: "",
                            size: "140mm * 63mm"
                        },
                        {
                            copyId: 90264622,
                            year: 1980,
                            version: "JT98150594",
                            bank: "中国人民银行",
                            condition: "ACG 67E",
                            price: "50元",
                            purchaseDate: "2025年10月22日",
                            krause: "884",
                            wmk: "满版古币水印/Pu Coin(Pants&Coins)",
                            issueDate: "1988年5月10日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/JT98150594-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/JT98150594-2.jpg",
                            depositOnlyDate: "",
                            withdrawnDate: "",
                            size: "140mm * 63mm"
                        },
                        {
                            copyId: 13377736,
                            year: 1980,
                            version: "FX23290858",
                            bank: "中国人民银行",
                            condition: "ACG 67E",
                            price: "20元",
                            purchaseDate: "2026年8月30日",
                            krause: "884",
                            wmk: "满版古币水印/Pu Coin(Pants&Coins)",
                            issueDate: "1988年5月10日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/FX23290858-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/FX23290858-2.jpg",
                            depositOnlyDate: "",
                            withdrawnDate: "",
                            size: "140mm * 63mm"
                        }
                    ]
                },
                {
                    varietyName: "1990年版",
                    copies: [
                        {
                            copyId: 18176465,
                            year: 1990,
                            version: "WO00026774",
                            bank: "中国人民银行",
                            condition: "ACG 68E",
                            price: "30元",
                            purchaseDate: "2025年11月24日",
                            krause: "884",
                            wmk: "满版古币水印/Pu Coin(Pants&Coins)",
                            issueDate: "1995年3月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/WO00026774-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/WO00026774-2.jpg",
                            depositOnlyDate: "",
                            withdrawnDate: "",
                            size: "140mm * 63mm"
                        }
                    ]
                },
                {
                    varietyName: "1996年版",
                    copies: [
                        {
                            copyId: 18874917,
                            year: 1996,
                            version: "QE99989731",
                            bank: "中国人民银行",
                            condition: "ACG 67E",
                            price: "29元",
                            purchaseDate: "2025年11月24日",
                            krause: "884g",
                            wmk: "满版五星水印/Stars",
                            issueDate: "1997年4月1日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/QE99989731-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/QE99989731-2.jpg",
                            depositOnlyDate: "",
                            withdrawnDate: "",
                            size: "140mm * 63mm"
                        }
                    ]
                }
            ]
        },
        // ==================== 2元（有多个年份，需要varieties层） ====================
        {
            seriesName: "2元 南天一柱",
            year: "1980～1990",
            varieties: [
                {
                    varietyName: "1980年版",
                    copies: [
                        {
                            copyId: 12599866,
                            year: 1980,
                            version: "AR82501713",
                            bank: "中国人民银行",
                            condition: "ACG 67E",
                            price: "48元",
                            purchaseDate: "2025年10月22日",
                            krause: "885a",
                            wmk: "满版古币水印/Pu Coin(Pants&Coins)",
                            issueDate: "1988年5月10日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/AR82501713-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/AR82501713-2.jpg",
                            depositOnlyDate: "",
                            withdrawnDate: "",
                            size: "145mm * 63mm"
                        }
                    ]
                },
                {
                    varietyName: "1990年版",
                    copies: [
                        {
                            copyId: 15034026,
                            year: 1990,
                            version: "UB35002347",
                            bank: "中国人民银行",
                            condition: "ACG 67E",
                            price: "24元",
                            purchaseDate: "2025年10月6日",
                            krause: "885b",
                            wmk: "满版古币水印/Pu Coin(Pants&Coins)",
                            issueDate: "1996年4月10日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/UB35002347-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/UB35002347-2.jpg",
                            depositOnlyDate: "",
                            withdrawnDate: "",
                            size: "145mm * 63mm"
                        },
                        {
                            copyId: "1780137-041",
                            year: 1990,
                            version: "HR62925341",
                            bank: "中国人民银行",
                            condition: "PMG 65E",
                            price: "95元",
                            purchaseDate: "2025年10月21日",
                            krause: "885bf",
                            wmk: "满版古币水印/Pu Coin(Pants&Coins)",
                            issueDate: "1996年4月10日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/HR62925341-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/HR62925341-2.jpg",
                            depositOnlyDate: "",
                            withdrawnDate: "",
                            size: "145mm * 63mm"
                        },
                        {
                            copyId: "2346059-033",
                            year: 1990,
                            version: "WG11911933",
                            bank: "中国人民银行",
                            condition: "PMG 67E",
                            price: "168元",
                            purchaseDate: "2025年10月10日",
                            krause: "885b",
                            wmk: "满版古币水印/Pu Coin(Pants&Coins)",
                            issueDate: "1996年4月10日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/WG11911933-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/WG11911933-2.jpg",
                            depositOnlyDate: "",
                            withdrawnDate: "",
                            size: "145mm * 63mm"
                        }
                    ]
                }
            ]
        },
        // ==================== 5元（只有1980年，无varieties层） ====================
        {
            seriesName: "5元 长江巫峡",
            year: "1980",
            copies: [
                {
                    copyId: 13109618,
                    year: 1980,
                    version: "EN36556458",
                    bank: "中国人民银行",
                    condition: "ACG 67E",
                    price: "29元",
                    purchaseDate: "2025年10月6日",
                    krause: "886",
                    wmk: "满版古币水印/Pu Coin(Pants&Coins)",
                    issueDate: "1988年9月22日",
                    remark: "",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/EN36556458-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/EN36556458-2.jpg",
                    depositOnlyDate: "",
                    withdrawnDate: "",
                    size: "150mm * 70mm"
                },{
                    copyId: 20015345,
                    year: 1980,
                    version: "JX93021274",
                    bank: "中国人民银行",
                    condition: "ACG 66E",
                    price: "39元",
                    purchaseDate: "2026年8月26日",
                    krause: "886*",
                    wmk: "满版古币水印/Pu Coin(Pants&Coins)",
                    issueDate: "1988年9月22日",
                    remark: "补号",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/JX93021274-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/JX93021274-2.jpg",
                    depositOnlyDate: "",
                    withdrawnDate: "",
                    size: "150mm * 70mm"
                }
            ]
        },
        // ==================== 10元（只有1980年，无varieties层） ====================
        {
            seriesName: "10元 珠穆朗玛峰",
            year: "1980",
            copies: [
                {
                    copyId: 22814778,
                    year: 1980,
                    version: "YF23802314",
                    bank: "中国人民银行",
                    condition: "ACG 67E",
                    price: "42元",
                    purchaseDate: "2025年10月6日",
                    krause: "887",
                    wmk: "人像/Man's Head",
                    issueDate: "1988年9月22日",
                    remark: "",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/YF23802314-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/YF23802314-2.jpg",
                    depositOnlyDate: "",
                    withdrawnDate: "",
                    size: "155mm * 70mm"
                },{
                    copyId: 15619621,
                    year: 1980,
                    version: "JJ07104846",
                    bank: "中国人民银行",
                    condition: "ACG 66E",
                    price: "58元",
                    purchaseDate: "2026年12月9日",
                    krause: "887*",
                    wmk: "人像/Man's Head",
                    issueDate: "1988年9月22日",
                    remark: "",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/15619621-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/15619621-2.jpg",
                    depositOnlyDate: "",
                    withdrawnDate: "",
                    size: "155mm * 70mm"
                }
            ]
        },
        // ==================== 50元（有多个年份，需要varieties层） ====================
        {
            seriesName: "50元 壶口瀑布",
            year: "1980～1990",
            varieties: [
                {
                    varietyName: "1980年版",
                    copies: [
                        // 1980年版暂无藏品，预留空数组
                    ]
                },
                {
                    varietyName: "1990年版",
                    copies: [
                        {
                            copyId: 22085905,
                            year: 1990,
                            version: "TG17299637",
                            bank: "中国人民银行",
                            condition: "ACG 66E",
                            price: "123元",
                            purchaseDate: "2025年10月4日",
                            krause: "888b",
                            wmk: "炼钢工人/Steel Worker",
                            issueDate: "1992年8月20日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/TG17299637-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/TG17299637-2.jpg",
                            depositOnlyDate: "",
                            withdrawnDate: "",
                            size: "160mm * 77mm"
                        }
                    ]
                }
            ]
        },
        // ==================== 100元（有多个年份，需要varieties层） ====================
        {
            seriesName: "100元 井冈山",
            year: "1980～1990",
            varieties: [
                {
                    varietyName: "1980年版",
                    copies: [
                        // 1980年版暂无藏品，预留空数组
                    ]
                },
                {
                    varietyName: "1990年版",
                    copies: [
                        {
                            copyId: 26086874,
                            year: 1990,
                            version: "XF29286837",
                            bank: "中国人民银行",
                            condition: "ACG 67E",
                            price: "160元",
                            purchaseDate: "2026年2月18日",
                            krause: "889b",
                            wmk: "毛泽东肖像/Mao(M.Zedong,Z.Mao)",
                            issueDate: "1992年8月20日",
                            remark: "",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/rmb4/XF29286837-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/rmb4/XF29286837-2.jpg",
                            depositOnlyDate: "",
                            withdrawnDate: "",
                            size: "165mm * 77mm"
                        }
                    ]
                }
            ]
        }
    ]
};