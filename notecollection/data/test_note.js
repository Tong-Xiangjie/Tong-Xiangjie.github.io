// data/test_note.js
const test_noteData = {
    name: "纪念券",
    icon: null,
    desc: "Test Note",
    detailFields: [
        { key: "version", label: "冠字号码" },
        { key: "bank", label: "发行方" },
        { key: "year", label: "发行年份" },
        { key: "issueDate", label: "发行日期" },
        { key: "issueQuantity", label: "发行量" },
        { key: "print", label: "印刷机构" },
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
            seriesName: "2017年 中国熊猫金币发行35周年纪念券",
            year: "2017",
            copies: [
                {
                    copyId: 10262831,
                    year: 2017,
                    version: "CGCI82147528",
                    bank: "中国金币总公司",
                    issueDate: "",
                    issueQuantity: "",
                    print: "南昌印钞有限公司",
                    size: "",
                    wmk: "熊猫/Panda",
                    condition: "ACG 67E",
                    price: "27元",
                    purchaseDate: "2026年8月27日",
                    krause: "Unlisted",
                    remark: "入手的第一张纪念券，设计似乎还不错，比较喜欢上面的人民币元素，但是最主要的是价格非常合适。当然还是那句话，纪念券没有面值保底，投资有风险，不要盲目购入！这一品类还有多种连体钞，不过都完全没有购入的必要。",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/test_note/CGCI82147528-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/test_note/CGCI82147528-2.jpg"
                }
            ]
        },{
            seriesName: "2019～2026年 生肖纪念券",
            year: "2019～2026",
            varieties: [
                {
                    varietyName: "2022年 壬寅年生肖纪念券 国运昌隆",
                    copies: [
                        {
                            copyId: 0,
                            year: 2022,
                            version: "RY015274",
                            bank: "中国印钞造币总公司、中国集邮总公司",
                            issueDate: "2022年1月5日",
                            issueQuantity: "15万",
                            print: "北京印钞有限公司",
                            size: "",
                            wmk: "",
                            condition: "暂未评级",
                            price: "33.9元",
                            purchaseDate: "2026年12月6日",
                            krause: "Unlisted",
                            remark: "好老土的纪念券设计……",
                            img1: "https://tong-xiangjie.github.io/notecollection/image/test_note/00-1.jpg",
                            img2: "https://tong-xiangjie.github.io/notecollection/image/test_note/00-2.jpg"
                        }
                    ]
                }
            ]
        },{
            seriesName: "2023年 韶山·毛泽东故居纪念券",
            year: "2023",
            copies: [
                /*{
                    copyId: 2500570404,
                    year: 2023,
                    version: "SS00028902",
                    bank: "中国印钞造币总公司",
                    issueDate: "",
                    issueQuantity: "",
                    print: "",
                    size: "",
                    wmk: "华表",
                    condition: "其他评级 真品",
                    price: "36.8元",
                    purchaseDate: "2026年12月9日",
                    krause: "Unlisted",
                    remark: "因存在软折、荧光斑等问题，此张于2026年12月26日以32元的价格售出。售出日期恰逢毛泽东同志的诞辰日。",
                    img1: "https://tong-xiangjie.github.io/notecollection/image/test_note/2500570404-1.jpg",
                    img2: "https://tong-xiangjie.github.io/notecollection/image/test_note/2500570404-2.jpg"
                }*/
            ]
        }
    ]
};