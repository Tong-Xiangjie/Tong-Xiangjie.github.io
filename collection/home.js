// home.js —— 站点的"封面页"（空 hash 时的默认视图）
// ============================================================
// 用户口径（2026-12）：
//   · 主页**不承担导航**：不列专题入口、不含深链接，只有底部一个「进入档案」；
//   · 中间是"精品展示"：五格覆盖式轮播（中间大、两侧叠在后面），停留 5s 自动前进，另有 ‹ › 手动切换；
//   · 精品来自 `collection/featured.js` 的 copyId 数组（顺序即展示顺序，不够五张就循环补齐）；
//   · 图注只有**一行**：分类 / 年份 / 机构 / 系列名 / 品种（去掉品种名开头重复的年份）；
//   · 所有 tab 点第二下回到主页；从主页点回板块时回到上次位置。
//
// ★ 轮播的实现要点（踩过坑）：
//   每一张图是**独立节点**，前进时只改各自的 transform/height/opacity —— 绝不重写 innerHTML。
//   之前那版每次前进都把五格内容重排版，图在槽位里被"换掉"、高度同时过渡，
//   看起来就是"图在变形"（用户原话：动画很丑、很诡异）。
//
// ★ 地址栏约定：主页 = 没有 hash。进主页只 replaceState，并在主页期间让 syncRoute 闭嘴。
(function () {
    'use strict';

    var STYLE_ID = 'dsh-home-style';
    var HOME_KEY = 'home';
    var LS_PREFIX = 'dsh:last-route:';
    var DWELL = 5000;
    var SHRINK = 320;          // 进度条填满后"丝滑缩回 0"的时长
    var MOVE = 620;
    // ★ 「我的」里可以改的两个偏好（core.js 的 homeCarouselOn / homeCarouselDwell）：
    //   每次进主页读取一次；改了设置后回主页即生效。
    var dwell = DWELL;         // 3s / 5s / 8s
    var autoplay = true;       // 关掉后停在当前这张，只留 ‹ › 手动切换

    // ---------- 样式 ----------
    function ensureStyle() {
        if (document.getElementById(STYLE_ID)) return;
        var css = [
            '.home-wrap{max-width:760px;margin:0 auto;padding:clamp(22px,4vh,46px) 28px 28px;}',
            '.home-brand{text-align:center;font-family:var(--serif,Georgia,"Songti SC",serif);font-size:clamp(26px,3vw,36px);',
            'letter-spacing:.26em;line-height:1.2;margin:0;color:var(--text,#f4f4f7);}',
            '.home-rule{width:28px;height:1px;background:var(--border,rgba(255,255,255,.25));margin:20px auto 0;}',
            // ★ 分区标题：两侧各一条"两端渐隐"的发丝线
            '.home-sec{display:flex;align-items:center;justify-content:center;gap:18px;',
            'width:min(1120px,98vw);margin:clamp(28px,5vh,48px) 0 0 50%;transform:translateX(-50%);}',
            '.home-sec i{flex:1 1 auto;height:1px;',
            'background:linear-gradient(to right,transparent,var(--border,rgba(255,255,255,.22)));}',
            '.home-sec i:last-child{background:linear-gradient(to left,transparent,var(--border,rgba(255,255,255,.22)));}',
            '.home-sec span{flex:0 0 auto;font-family:var(--serif,Georgia,"Songti SC",serif);',
            'font-size:19px;letter-spacing:.34em;color:var(--text-secondary,#9aa0a6);text-indent:.34em;}',
            /* 舞台 */
            /* 舞台：比文字栏更宽（整幅出血），否则 ±2 那两张会被裁掉、只剩三张
               —— 用户 2026-12："现在只显示出来3个？是不是裁断了" */
            // ★ 图片大小保持（用户 2026-12："图片大小原来那样蛮好"）——只把**间隙**收紧，
            //   见 layout() 里的 LV（两侧偏移乘 0.8）。
            '.home-stage{position:relative;height:clamp(220px,32vh,320px);',
            'width:min(1120px,98vw);margin:clamp(18px,3vh,30px) 0 0 50%;transform:translateX(-50%);overflow:hidden;}',
            // ★ 每格是**固定画框**（宽度由 JS 按舞台高度算死）：图在框内居中、等比缩放。
            //   上一版让槽位宽度跟着图片自然宽度走，换一张（票 vs 币、横 vs 竖）整组间距就变，
            //   看起来像"整个轮播界面在随图变宽"（用户 2026-12 的观察）。
            '.home-slot{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);',
            'transform-origin:center center;pointer-events:none;display:flex;align-items:center;justify-content:center;',
            'transition:transform ' + MOVE + 'ms cubic-bezier(.22,.61,.36,1),height ' + MOVE + 'ms cubic-bezier(.22,.61,.36,1),',
            'width ' + MOVE + 'ms cubic-bezier(.22,.61,.36,1),opacity ' + MOVE + 'ms ease,filter ' + MOVE + 'ms ease;}',
            // ★ 图片盒 = 画框本身（width/height 100% + contain）：尺寸只由画框和图片比例决定，
            //   与"当前挂的是 320px 缩略图还是原图"无关。上一版用 max-width/max-height + auto，
            //   320px 的缩略图比画框小 ⇒ 按自然尺寸显示，原图换上来后突然撑满画框（用户 2026-12 抓到的"变大"）。
            '.home-slot img{display:block;width:100%;height:100%;object-fit:contain;object-position:50% 50%;}',
            // ★ 进入主页的**第一次**布局不许过渡：否则所有格子会从默认位置"飞"到各自位置，
            //   看起来像散牌（用户 2026-12）。由 enter() 挂 .no-anim，两次 rAF 后摘掉。
            '.home-stage.no-anim .home-slot{transition:none !important;}',
            '.home-slot.is-center{pointer-events:auto;cursor:zoom-in;}',
            '.home-ph{height:100%;width:200px;display:flex;align-items:center;justify-content:center;',
            'border:1px dashed var(--border,rgba(255,255,255,.28));border-radius:2px;',
            'font-size:11px;letter-spacing:.12em;color:var(--text-secondary,#9aa0a6);text-align:center;padding:8px;}',
            /* 左右切换（‹ ›）：只有字，不要底色、不要圆框 */
            '.home-nav{position:absolute;top:50%;transform:translateY(-50%);z-index:9;border:0;background:none;',
            'padding:14px 10px;cursor:pointer;font-family:var(--serif,Georgia,serif);font-size:30px;line-height:1;',
            'color:var(--text,#f4f4f7);opacity:.5;transition:opacity .2s ease,transform .2s ease;}',
            '.home-nav:hover{opacity:1;}',
            '.home-prev{left:4px;}',
            '.home-next{right:4px;}',
            // ★ 进度条：照搬初始化加载那条（220×6、圆角 3px、主题色）。
            //   节奏按用户 2026-12 的要求：
            //     ① 用 DWELL 匀速填满 → ② 填满后**快速丝滑缩回 0**（260ms）→ 下一轮再来。
            //     ③ 鼠标悬停在轮播里**不影响**进度条（也不再暂停轮播）；只有"点开大图"才整体冻结。
            // ★ 尺寸按用户 2026-12 要求缩到原来的 0.6 倍（220×6 → 132×4，圆角 2）。
            //   ★ 空槽必须**看得见**（灰色）：原来沿用初始化加载的 rgba(0,0,0,.08)，
            //     在主页的深色底上等于隐形，看不出"还剩多少"。
            '.home-prog{width:132px;height:4px;border-radius:2px;background:var(--border,rgba(255,255,255,.16));overflow:hidden;',
            'margin:22px auto 0;}',
            // ★ 「我的」里关掉自动轮播时，这一轮没有"进度"可言，整条收起
            '.home-wrap.is-manual .home-prog{display:none;}',
            '.home-prog .data-loading-fill{height:100%;width:100%;border-radius:2px;background:var(--theme);',
            // ★ 用 transform 画进度，不用 width：每帧改 width 会触发布局（用户 2026-12："切到主页卡"）
            'transform-origin:left center;transform:scaleX(0);transition:none;will-change:transform;}',
            '.home-prog.is-run .data-loading-fill{animation:homeProg ' + DWELL + 'ms linear forwards;}',
            '.home-wrap.is-paused .home-prog.is-run .data-loading-fill{animation-play-state:paused;}',
            // ★ keyframes 只负责"匀速填满"。**缩回不放在这里**：切图与缩回必须在同一帧开始，
            //   所以缩回交给 JS（restartProg）在切换那一刻从当前宽度做 260ms 缓出 ——
            //   自动、手动两条路径因此完全一致（用户 2026-12："缩回要尽量与切图动画同步"）。
            '@keyframes homeProg{from{width:0}to{width:100%}}',
            /* 图注：一行 */
            // 图注：一行、不换行（用户 2026-12："这行字最好不换行"）——给它和轮播一样宽的居中行，
            // 这样长一点的条目也不会在中间断开。
            '.home-cap{white-space:nowrap;text-align:center;width:min(1120px,98vw);',
            'margin:22px 0 0 50%;transform:translateX(-50%);',
            'font-family:var(--serif,Georgia,"Songti SC",serif);',
            'font-size:15px;line-height:1.85;letter-spacing:.02em;color:var(--text,#f4f4f7);',
            'font-variant-numeric:tabular-nums;min-height:26px;overflow:hidden;text-overflow:ellipsis;',
            // ★ 图注换字用"原位淡出 → 换字 → 淡入"（用户 2026-12），不闪、不位移
            'opacity:1;transition:opacity .16s ease;}',
            '.home-cap.is-out{opacity:0;}',
            // ★ 底部那个「进入档案」按用户要求删掉了（回板块只靠底部 tab 栏），相关样式一并移除
            // ★ 主页不显示任何"站点框架"（用户 2026-12："侧边栏和上面的那个东西都不应该有"）：
            //   顶部搜索条（含搜索框与提示行）、侧边栏、侧栏折叠按钮一律隐藏，主页就是一整幅封面。
            //   回板块靠底部的 tab 栏（点两下回主页 / 点一下进上次位置）。
            // ★ 侧栏 / 搜索条：用**主页作用域的 CSS** 直接给它们的"收起态"，
            //   而不是靠 JS 加 .collapsed/.hidden —— 站点的启动收尾会把 .hidden 摘掉（实测搜索栏又冒出来）。
            //   声明与它们各自的收起态完全一致，所以过渡仍是原来那条，观感 = "收起来/展开"。
            'body.dsh-home-active .sidebar{width:0;min-width:0;padding:0;opacity:0;border-right-color:transparent;}',
            'body.dsh-home-active .top-search-container{max-height:0;padding-top:0;padding-bottom:0;opacity:0;border-color:transparent;}',
            'body.dsh-home-active .sidebar-toggle{display:none;}',
            // ★ 刷新落地主页时，侧栏/搜索条"收起"这件事要**瞬间到位**，不能走过渡：
            //   启动时它们的状态本来就在变（data-booting 那套 opacity 收尾），两者叠在一起
            //   就会看到侧栏先闪出来再收（用户 2026-12 实测）。.dsh-boot 只存在 500ms。
            'html.dsh-boot .sidebar,html.dsh-boot .top-search-container{transition:none !important;}',
            '@media (max-width:760px){.home-wrap{padding:34px 20px 52px;}.home-prev{left:-2px;}.home-next{right:-2px;}}',
            // ★ 上排两块**横版图版**（3:2），下排三个小方块（专题 / 文章 / 我的）—— 按用户 2026-12 的草图。
            //   图做**虚化**（blur 2.5px + 轻微提暗），这样压在上面的字才立得住；
            //   scale(1.06) 是为了吃掉虚化在边缘留下的半透明边。
            // ★ 宽度与上面的轮播一致（1120 出血），高度保持原来的数值 ⇒ 改的是**宽高比**，不是高度。
            //   原来：图版 680 宽 / 3:2（高 222）、方块 680 宽 / 5:2（高 87）。
            //   现在：宽 1120 ⇒ 图版 2.5、方块 4.2，高度还是 222 / 87。
            // ★ 居中方式必须和 .home-stage 一致（margin-left:50% + translateX(-50%)）：
            //   版心只有 760px，而这两排是 1120px，用 margin:auto 居中会退化成 0 ⇒ 整块偏右、和轮播对不齐。
            '.home-plates{display:flex;gap:14px;width:min(736px,96vw);margin:clamp(24px,4vh,40px) 0 0 50%;',
            'transform:translateX(-50%);}',
            '.home-plate{position:relative;flex:1 1 0;aspect-ratio:2.5;overflow:hidden;display:block;',
            // ★ <button> 的默认外观要清掉（背景/边框我们自己给，字体在下面单独设）
            'padding:0;font:inherit;color:inherit;appearance:none;-webkit-appearance:none;cursor:pointer;',
            'background:var(--card-bg,rgba(255,255,255,.04));border:1px solid var(--border,rgba(255,255,255,.14));border-radius:3px;',
            'transition:border-color .2s ease;}',
            // 悬浮：描边高亮
            '.home-plate:hover{border-color:var(--text-secondary,rgba(255,255,255,.45));}',
            '.home-plate img{width:100%;height:100%;object-fit:cover;object-position:50% 58%;display:block;',
            'filter:none;transform:scale(1.45);transform-origin:50% 60%;}',
            '.home-plate::after{content:"";position:absolute;inset:0;pointer-events:none;',
            'background:rgba(0,0,0,.42);transition:background .3s ease;}',
            '.home-plate:hover::after{background:rgba(0,0,0,.24);}',
            '.home-plate-label{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2;',
            // ★ 字号 1.5 倍（32 → 48），悬浮再放大一点点
            'font-family:var(--serif,Georgia,"Songti SC",serif);font-size:48px;font-weight:700;letter-spacing:.22em;',
            'color:#fff;text-shadow:0 2px 22px rgba(0,0,0,.6);',
            'transition:font-size .25s ease,letter-spacing .3s ease;}',
            '.home-plate:hover .home-plate-label{font-size:52px;letter-spacing:.18em;}',
            // ★ 下排三个小方块
            '.home-quick{display:flex;gap:14px;width:min(736px,96vw);margin:14px 0 0 50%;transform:translateX(-50%);}',
            '.home-quick button{flex:1 1 0;aspect-ratio:4.2;display:flex;align-items:center;justify-content:center;',
            // ★ 同样是 <button>：清掉默认外观，边框/背景/字体都自己给
            'padding:0;font:inherit;appearance:none;-webkit-appearance:none;cursor:pointer;',
            'background:var(--card-bg,rgba(255,255,255,.05));border:1px solid var(--border,rgba(255,255,255,.14));border-radius:3px;',
            'font-family:var(--serif,Georgia,"Songti SC",serif);font-weight:700;',
            // ★ 字号 1.5 倍（21 → 32），悬浮再放大
            'color:var(--text,#f4f4f7);font-size:32px;letter-spacing:.18em;opacity:.82;',
            'transition:opacity .2s ease,background .2s ease,border-color .2s ease,font-size .25s ease;}',
            '.home-quick button:hover{opacity:1;background:var(--card-bg,rgba(255,255,255,.09));border-color:var(--text-secondary,rgba(255,255,255,.45));font-size:35px;}',
            // ★ 分享范围外的卡片：保留展示，但变灰、不可点（用户 2026-12）。
            //   ★ 图版**有背景图**：不能整张卡一起压透明度（压到 .3 图就看不见了），
            //     只把画面降饱和 + 压暗、文字压灰，背景图依旧可见。
            //   精选藏品是陈列内容，不受影响（仍然可以点开大图）。
            '.home-plate.home-locked,.home-quick button.home-locked{cursor:not-allowed;pointer-events:none;}',
            '.home-plate.home-locked img{filter:grayscale(1) brightness(.85);opacity:.6;}',
            '.home-plate.home-locked .home-plate-label{opacity:.4;}',
            '.home-plate.home-locked::after{background:rgba(0,0,0,.32);}',
            // 次入口没有背景图，整块压灰即可
            '.home-quick button.home-locked{opacity:.3;filter:grayscale(1);}',
            // 窄屏必须收：48/32px 在小屏会把字挤出卡片
            '@media (max-width:1000px){.home-plate-label{font-size:34px;}.home-plate:hover .home-plate-label{font-size:37px;}',
            '.home-quick button{font-size:24px;}.home-quick button:hover{font-size:26px;}}',
            '@media (max-width:600px){.home-plate-label{font-size:24px;}.home-plate:hover .home-plate-label{font-size:26px;}',
            '.home-quick button{font-size:17px;}.home-quick button:hover{font-size:18px;}}',
            // ★ 底部 tab 栏：主页期间**落下去**（离开主页再升起来），带过渡而不是硬藏
            // ★ 高度也要一起过渡：只做 transform 的话，它仍占着 ~41px 的布局高度，
            //   要等 380ms 的 display:none 才"啪"地腾出来（用户 2026-12：
            //   "tab 栏收起后，它产生的遮盖要过一会儿才突然消失"）。高度由 JS 量出来后写死。
            '.bottom-tabbar{transition:transform .34s cubic-bezier(.22,.61,.36,1),opacity .28s ease,'
                + 'height .34s cubic-bezier(.22,.61,.36,1);}',
            'body.dsh-home-active .bottom-tabbar{transform:translateY(100%);opacity:0;pointer-events:none;}',
            // ★ 落下去之后**彻底不占位**（用户 2026-12："这个位置还是会挡住文字，应该去掉"）：
            //   动画播完再加 tabbar-gone，把 display 收掉；离开主页时先摘掉这个类，动画照样能升起来。
            'body.dsh-home-active.tabbar-gone .bottom-tabbar{display:none;}',
            '@media (max-width:600px){.home-plates{flex-direction:column;gap:12px;}',
            // ★ 竖排时必须取消 flex 伸缩：flex-direction:column 下 `flex:1 1 0` 会把高度算成 0，
            //   实测 .home-plate 只剩 2px（用户 2026-12 的移动端报告：两个主入口几乎不可见）。
            '.home-plate{flex:0 0 auto;aspect-ratio:3/2;}',
            '.home-quick a{flex:0 0 auto;}}',
            '@media (prefers-reduced-motion: reduce){.home-slot{transition:none;}.home-prog{display:none;}.bottom-tabbar{transition:none;}}'
        ].join('');
        var s = document.createElement('style');
        s.id = STYLE_ID; s.textContent = css;
        document.head.appendChild(s);
    }

    // ---------- 数据：copyId → 藏品（含分类名 / 品种名） ----------
    // 分类路径：dataKey → [父专题, 子专题, …]（与侧栏层级一致）
    //   图注只要"父专题 + 子专题"，不要数据节点名（那是"民国中央银行"这种内部叫法）。
    function catLabels() {
        var map = {};
        var walk = function (nodes, path) {
            if (!nodes) return;
            for (var i = 0; i < nodes.length; i++) {
                var n = nodes[i];
                var p = path.concat(n.name ? [n.name] : []);
                if (n.dataFile) {
                    var base = String(n.dataFile).split('/').pop().replace(/\.js$/i, '');
                    if (!map[base]) map[base] = p;
                }
                if (n.dataKey && !map[n.dataKey]) map[n.dataKey] = p;
                if (n.children) walk(n.children, p);
            }
        };
        try { if (typeof categoryTree !== 'undefined' && categoryTree) walk(categoryTree, []); } catch (e) { }
        try { if (typeof coinCategoryTree !== 'undefined' && coinCategoryTree) walk(coinCategoryTree, []); } catch (e) { }
        return map;
    }

    function buildIndex() {
        var idx = {};
        var labels = catLabels();
        var maps = [[window.DATA_MAP, 'notes'], [window.COIN_DATA_MAP, 'coins'], [window.FUN_DATA_MAP, 'fun']];
        for (var m = 0; m < maps.length; m++) {
            var map = maps[m][0], type = maps[m][1];
            if (!map) continue;
            for (var key in map) {
                var data = map[key];
                if (!data || !data.series) continue;
                for (var i = 0; i < data.series.length; i++) {
                    var series = data.series[i];
                    var groups = series.varieties
                        ? series.varieties.map(function (v) { return { list: v.copies || [], varietyName: v.varietyName || '' }; })
                        : [{ list: series.copies || [], varietyName: '' }];
                    for (var g = 0; g < groups.length; g++) {
                        for (var c = 0; c < groups[g].list.length; c++) {
                            var copy = groups[g].list[c];
                            if (!copy || copy.copyId == null) continue;
                            var idk = String(copy.copyId);
                            if (!idx[idk]) {
                                idx[idk] = {
                                    copy: copy, type: type, dataKey: key,
                                    catPath: labels[key] || [],
                                    seriesName: series.seriesName || '',
                                    varietyName: groups[g].varietyName || ''
                                };
                            }
                        }
                    }
                }
            }
        }
        return idx;
    }

    // 图注：一行 —— 分类 / 年份 / 机构 / 系列名 / 品种（去掉品种名开头重复的年份）
    // 例：民国纸币 1921年 震义银行 中华民国十年（1921年） 美钞版 兑换券 1元 知春亭
    function captionOf(it) {
        if (!it) return '';
        var cp = it.copy || {};
        var parts = [];
        // ★ 结构（用户 2026-12 定的）：
        //   父专题 → 年份 → 子专题（有才写）→ 具体名称（系列名 + 品种名，原文照拼、不去重）
        //   例：民国纸币 1936年 中央银行 中华民国二十五年（1936年） 华德路版 法币券 1936年 100元 曲阜孔庙大成殿
        //   不再混入"数据节点名"和"机构"两个来源 —— 它们会产出"民国中央银行 中央银行"这种冗余。
        var path = it.catPath || [];
        if (path[0]) parts.push(path[0]);
        var y = parseInt(String(cp.year || '').replace(/[^0-9]/g, ''), 10);
        if (y > 1000) parts.push(y + '年');
        // 子专题：若分类树那一层本身就是"年份"（例：纪念钞 → 1999年），年份已经单独写过，跳过
        function pushTopic(name) {
            var s = String(name || '').trim();
            if (!s) return;
            if (/^\d{3,4}\s*年?$/.test(s)) return;
            parts.push(s);
        }
        if (path[1]) pushTopic(path[1]);
        for (var pi = 2; pi < path.length; pi++) pushTopic(path[pi]);
        if (it.seriesName) parts.push(String(it.seriesName));
        if (it.varietyName) parts.push(String(it.varietyName));
        return parts.filter(Boolean).join(' ');
    }

    // ---------- 轮播 ----------
    // ★ 自动前进**永远向右**（用户 2026-12 明确：点 ‹ 只是手动往回看一张，
    //   不该把自动轮播的方向也改成向左）。‹ › 各自只负责这一次手动切换。
    var state = { ring: [], pos: 0, timer: 0, hovering: false };

    // ★ 自动前进的时钟（2026-12 重构，做"悬停减速"）：
    //   只有一个累加器 progMs，在 rAF 里按 dt × 速度推进；setInterval 不再负责切图。
    //   这样"悬停减速"只是改速度倍率，不会再出现前两次那种"时间清零"或"卡死满格"。
    //   只有鼠标停在**最前面那张图**上时才算悬停（见 enter() 里的 mousemove/命中检测）。
    var HOVER_SPEED = 0.35;        // 减速到 35%：5s 的一轮 ≈ 14s
    var progMs = 0, progLast = 0;

    // ★ 悬停判定：只认**最前面那张图**（中心格里的 <img>），不是整个舞台、也不是侧边两张。
    //   用 mousemove 记坐标 + elementFromPoint 命中，而不是 mouseover 事件：
    //   轮播把中心那张换掉时鼠标可能一动不动，事件不会重发，只有重新命中才知道还压不压在图上。
    var pointer = null;
    function syncHover() {
        if (!pointer) return;
        var el = document.elementFromPoint(pointer.x, pointer.y);
        var img = (el && el.tagName === 'IMG' && el.closest && el.closest('.home-slot.is-center')) ? el : null;
        if (!img) { state.hovering = false; return; }
        // ★ 图片盒现在铺满画框（contain），竖票左右留白也属于 <img>；
        //   这里再按"画面实际占的矩形"判一次，只有压在画上才算悬停。
        var r = img.getBoundingClientRect();
        var iw = img.naturalWidth, ih = img.naturalHeight;
        if (!iw || !ih || !r.width || !r.height) { state.hovering = true; return; }
        var s = Math.min(r.width / iw, r.height / ih);
        var w = iw * s, h = ih * s;
        var l = r.left + (r.width - w) / 2, t = r.top + (r.height - h) / 2;
        state.hovering = pointer.x >= l && pointer.x <= l + w && pointer.y >= t && pointer.y <= t + h;
    }
    // mousemove 一秒能来上千次，命中检测每帧最多做一次（rAF 去重）
    var hoverRaf = 0;
    function scheduleHover() {
        if (hoverRaf) return;
        hoverRaf = requestAnimationFrame(function () { hoverRaf = 0; syncHover(); });
    }

    // ★ 减弱动效（WCAG 2.2.2）：不只是关过渡，还**不启动自动轮播**。
    //   之前只靠 CSS 关过渡/隐藏进度条，自动前进照旧，等于"内容自动移动且无法暂停"。
    //   现在：系统开了"减弱动态效果"就停在当前这张，‹ › 手动切换仍然可用；
    //   系统设置中途改回来时，从当前这张重新给满一轮。
    var motionQuery = (window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null);
    function reduceMotion() { return !!(motionQuery && motionQuery.matches); }
    function onMotionChange() {
        if (!active) return;
        if (reduceMotion()) {
            stopTimer();
        } else if (!state.modalOpen) {
            restartProg();
            startTimer();
        }
    }
    if (motionQuery) {
        if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionChange);
        else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);   // 老 Safari
    }

    function buildRing(idx) {
        var ids = (window.FEATURED_COPY_IDS || []).slice();
        // ★ 封面自带展示数据（featured-display.js）：分享模式下范围外的 data 不会下载，
        //   靠这份静态数据才能把精选完整展示给所有人（图片 URL + 图注都预生成好）。
        var disp = window.FEATURED_DISPLAY || {};
        var picked = [];
        for (var i = 0; i < ids.length; i++) {
            var idk = String(ids[i]);
            var d = disp[idk];
            if (d && d.img) {
                picked.push({ img: d.img, img2: d.img2 || d.img, caption: d.caption || '' });
                continue;
            }
            // 兜底：静态数据里没有（比如刚改了 featured.js 还没重跑生成脚本）→ 用 data 查
            var hit = idx[idk];
            if (hit && hit.copy) {
                picked.push({
                    img: hit.copy.img1 || hit.copy.img2 || '',
                    img2: hit.copy.img2 || hit.copy.img1 || '',
                    caption: captionOf(hit)
                });
            }
            // 两处都没有 ⇒ 静默跳过（取不到的 id 不报错）
        }
        if (!picked.length) return [];
        // ★ 展示顺序随机（用户 2026-12）：featured.js 只决定"哪些入选"，不再决定先后。
        //   每次渲染主页（刷新 / 首次进主页）洗一次牌；这一轮里顺序不变，轮播循环才稳定。
        for (var j = picked.length - 1; j > 0; j--) {
            var k = Math.floor(Math.random() * (j + 1));
            var tmp = picked[j]; picked[j] = picked[k]; picked[k] = tmp;
        }
        // ★ 全部入选的都要参与轮播（用户给了几张就转几张）。
        //   只有**不足五张**时才循环补齐 —— 上一版把条件写成"凑够 5 就停"，10 张被砍成了 5 张。
        var ring = picked.slice();
        while (ring.length < 5) ring = ring.concat(picked);
        return ring;
    }

    function slotHtml(it, i) {
        var img = it ? (it.img || '') : '';
        // ★ 轮播/图版一律走缩略图（320px，约 13–30KB/张）：原来直接挂原图，
        //   12 张合计 16.9MB，首屏排队解码，用户 2026-12 明确要求换掉。
        //   大图弹窗仍用原图（data-img / data-full），所以点开看到的画质不变。
        var small = img ? thumbOf(img) : '';
        var body = img ? '<img src="' + esc(small) + '" data-full="' + esc(img) + '" alt="" loading="lazy" decoding="async">'
            : '<div class="home-ph">暂无图片</div>';
        return '<div class="home-slot" data-i="' + i + '"' + (img ? ' data-img="' + esc(img) + '" data-img2="' + esc(it.img2 || img) + '"' : '') + '>'
            + body + '</div>';
    }

    // 缩略图地址：core.js 的 getThumbUrl 会按同一套目录规则换算，取不到就退回原图。
    // 这里用 typeof 兜底：home.js 可能比 core.js 先执行，但调用都发生在渲染时。
    function thumbOf(u) {
        if (!u) return '';
        try {
            if (typeof getThumbUrl === 'function') return getThumbUrl(u) || u;
        } catch (e) { }
        return u;
    }

    // ★ 缩略图漏生成（404）时回退原图 —— 与 core.js 的约定一致：只会多耗流量，不会破图。
    //   用捕获阶段的 error 监听（图片的 error 不冒泡），每个容器只装一次。
    function installImgFallback(host) {
        if (!host || host.__imgFallback) return;
        host.__imgFallback = true;
        host.addEventListener('error', function (e) {
            var img = e.target;
            if (!img || img.tagName !== 'IMG' || img.__fullTried) return;
            var full = img.getAttribute('data-full');
            if (!full || full === img.getAttribute('src')) return;
            img.__fullTried = true;
            img.src = full;
        }, true);
    }

    // ★ 缩略图先上屏，原图在后台加载，加载好再换上去（用户 2026-12：
    //   "缩略图好糊，先用缩略图兜底，同时加载原图，有原图就用原图替换掉"）。
    //   换源时只改 src，不动任何尺寸/样式：槽位是固定画框，图片盒 width/height:100%，
    //   缩略图与原图同宽高比 ⇒ 换上去画面尺寸不变（宽高比差 >1.5% 就干脆不换，
    //   宁可留缩略图也不让画面在换源那一刻变大变小）。
    function upgradeImages(host) {
        if (!host) return;
        var imgs = host.querySelectorAll('img[data-full]');
        for (var i = 0; i < imgs.length; i++) upgradeImage(imgs[i]);
    }

    function upgradeImage(img) {
        if (!img || img.__fullState) return;
        img.__fullState = 1;
        var full = img.getAttribute('data-full');
        var small = img.getAttribute('src');
        if (!full || !small || full === small) { img.__fullState = 2; return; }
        var pre = new Image();
        var thumbReady = !!(img.complete && img.naturalWidth);
        var fullReady = false;
        function ratioOk() {
            var a = pre.naturalWidth / (pre.naturalHeight || 1);
            var b = img.naturalWidth / (img.naturalHeight || 1);
            if (!a || !b) return true;
            return Math.abs(a - b) / a <= 0.015;
        }
        function go() {
            if (img.__fullState === 2 || !thumbReady || !fullReady) return;
            img.__fullState = 2;
            if (!ratioOk()) return;
            img.src = full;          // 只换源：尺寸由槽位决定，不会突然变大
        }
        pre.onload = function () { fullReady = true; go(); };
        pre.onerror = function () { img.__fullState = 2; };
        pre.src = full;
        if (!thumbReady) {
            img.addEventListener('load', function () { thumbReady = true; go(); }, { once: true });
            img.addEventListener('error', function () { img.__fullState = 2; }, { once: true });
        }
    }

    // 环形距离：把 i-pos 折成 [-L/2, L/2)，这样前进时每张图只是各自挪一格
    function offsetOf(i) {
        var L = state.ring.length;
        if (!L) return 99;
        var d = (i - state.pos) % L;
        if (d < 0) d += L;
        if (d > L / 2) d -= L;
        return d;
    }

    // 进度条从头开始：
    // ★ 手动切换（‹ ›）时不能"啪"地跳回 0 —— 用户 2026-12："手动切换也要快速丝滑缩减至 0"。
    //   做法：先冻结在当前宽度，用 320ms 缓出缩到 0，再重新开始填满。
    // ★ 进度条改成"每帧按累加器算宽度"，不再用 CSS animation：
    //   之前依赖 animationDuration + 重启时序，被暂停/重进/看门狗打断一次就会出现
    //   "飞速满格然后卡住"（用户 2026-12 反复复现）。现在只有两个变量——
    //   `progMs`（本轮已累计的有效停留时间）和 `barFrom`（切换那一刻的宽度），其余全是算术。
    var barFrom = 0;
    function restartProg() {
        var p = document.querySelector('.home-prog');
        var fill = p ? p.querySelector('.data-loading-fill') : null;
        // ★ 从"切换这一刻的实际进度"起缩，不是一律从 0（那样就没有回缩动画了）。
        //   宽度是用 transform: scaleX(p) 画的，所以直接读回这个数即可 —— 不触发同步布局。
        var from = 0;
        if (fill) {
            var m = /scaleX\(\s*([-\d.]+)\s*\)/.exec(fill.style.transform || '');
            if (m) from = parseFloat(m[1]) * 100;
        }
        if (!(from >= 0)) from = 0;
        if (from > 100) from = 100;
        barFrom = from;
        progMs = 0;
        progLast = Date.now();
    }

    var barRaf = 0;
    function startBarLoop() {
        if (barRaf) return;
        barRaf = requestAnimationFrame(barLoop);
    }

    function barLoop() {
        // ★ 离开主页就停（回调里把句柄清掉）；重进时 startBarLoop 会再起来。
        if (!active) { barRaf = 0; return; }
        var now = Date.now();
        // ★ 唯一推进时钟的地方。暂停（大图/切标签页）时只刷新时间戳，不"欠账"。
        if (state.timer && !state.modalOpen) {
            var dt = now - progLast;
            if (dt < 0) dt = 0;
            if (dt > 250) dt = 250;    // 掉帧/后台被节流：一帧最多补 250ms，避免瞬间跳一张
            progLast = now;
            progMs += dt * (state.hovering ? HOVER_SPEED : 1);
            // ★ 到点由 progMs 判定；切图、缩回、重新计时都在 step → restartProg 里
            if (progMs >= dwell) step(1);
        } else {
            progLast = now;
        }
        var p = document.querySelector('.home-prog');
        var fill = p ? p.querySelector('.data-loading-fill') : null;
        if (fill) {
            var w;
            if (progMs < SHRINK) {
                w = barFrom * (1 - progMs / SHRINK);                 // 缩回 0
            } else {
                // ★ 填满的时长是 (dwell − SHRINK)：回缩占掉前 320ms，剩下这段走完时正好到点。
                w = (progMs - SHRINK) / (dwell - SHRINK) * 100;
            }
            if (!(w >= 0)) w = 0;
            if (w > 100) w = 100;
            fill.style.transform = 'scaleX(' + (w / 100).toFixed(4) + ')';
        }
        barRaf = requestAnimationFrame(barLoop);
    }

    function layout() {
        var stage = document.querySelector('.home-stage');
        if (!stage) return;
        var H = stage.clientHeight || 240;
        // ★ 画框比例：固定 1.31（原 1.75 的 0.75 倍，用户 2026-12："改成现在的 0.75 倍"）。
        //   宽度按 H 算定值，于是五格的尺寸与间距**不随当前展示的那张图变化** —— 换图时画面不重排。
        var FRAME = 1.31;
        // ★ 每一"层"的参数：|k|=0/1/2 是可见的三档；|k|>=3 继续向外走、继续缩小、透明度归零。
        //   上一版把 |k|>=3 的坐标**钉死在 ±2 的位置**上，于是第 1/5 张的出画与入画
        //   变成了"原地淡出/原地冒出"，看着像没动画（用户 2026-12 的反馈）。
        var LV = [
            { sc: 1.00, dx: 0.00, op: 1, br: 1.00 },
            // ★ 间隙按用户 2026-12 的要求收紧到原来的 **0.75**：0.58→0.435、0.98→0.735（越界同步 0.34→0.255）
            { sc: 0.78, dx: 0.435, op: 0.9, br: 0.82 },
            { sc: 0.60, dx: 0.735, op: 0.7, br: 0.62 }
        ];
        function levelOf(abs) {
            if (abs < 3) return LV[abs];
            // 越界的格子：按层继续外移 + 继续缩小（它们已经不可见，只为让"出画/入画"有位移）
            var extra = abs - 2;
            return { sc: Math.max(0.2, 0.60 - 0.14 * extra), dx: 0.735 + 0.255 * extra, op: 0, br: 0.5 };
        }
        var slots = [].slice.call(document.querySelectorAll('.home-slot'));
        for (var i = 0; i < slots.length; i++) {
            var lv0 = levelOf(Math.abs(offsetOf(i)));
            slots[i].style.height = Math.round(H * lv0.sc) + 'px';
            slots[i].style.width = Math.round(H * lv0.sc * FRAME) + 'px';
        }
        var cw = Math.round(H * FRAME);
        for (var j = 0; j < slots.length; j++) {
            var k = offsetOf(j);
            var lv = levelOf(Math.abs(k));
            var dx = Math.round(cw * lv.dx);
            slots[j].style.transform = 'translate(-50%,-50%) translateX(' + (k < 0 ? -dx : dx) + 'px)';
            slots[j].style.zIndex = String(Math.max(1, 5 - Math.abs(k)));
            slots[j].style.opacity = String(lv.op);
            slots[j].style.filter = lv.br >= 1 ? 'none' : ('brightness(' + lv.br + ')');
            slots[j].classList.toggle('is-center', Math.abs(k) === 0);
        }
        var cap = document.querySelector('.home-cap');
        if (cap) {
            var cur = state.ring[state.pos];
            setCaption(cap, cur ? (cur.caption || '') : '');
        }
        // ★ ‹ › 贴着**图片外沿**放（用户 2026-12："按钮可以在接近图片一点"）：
        //   舞台有 1120px 宽，而图实际只占中间 ~700px，贴舞台边缘会显得很远。
        //   这里按最外那两格（±2）的外沿 + 46px 安全距算，舞台再宽也不会飘走。
        var half = Math.round(cw * 0.735 + (cw * 0.6) / 2);
        var prevBtn = document.querySelector('.home-prev'), nextBtn = document.querySelector('.home-next');
        if (prevBtn && nextBtn && stage.clientWidth) {
            var inset = Math.max(6, Math.round(stage.clientWidth / 2 - half - 46));
            prevBtn.style.left = inset + 'px';
            nextBtn.style.right = inset + 'px';
        }
        // ★ 注意：**不要**在这里 restartProg() —— layout() 在进入主页和窗口尺寸变化时也会跑，
        //   那样会把正在走的进度条中途清零（实测：3.2 秒时条子只剩 33px）。
        //   进度条只在"真的换了一张"时重置，见 step() 与 enter()。
    }

    // 图注换字：原位淡出（160ms）→ 换文字 → 淡入。两条都靠同一个 opacity 过渡，不产生位移。
    function setCaption(cap, text) {
        if (!cap) return;
        if (cap.textContent === text) return;
        if (cap.__capTimer) { clearTimeout(cap.__capTimer); cap.__capTimer = 0; }
        cap.classList.add('is-out');
        cap.__capTimer = setTimeout(function () {
            cap.textContent = text;
            cap.classList.remove('is-out');
            cap.__capTimer = 0;
        }, 160);
    }

    var lastStepAt = 0;
    function step(dir) {
        var L = state.ring.length;
        if (!L) return;
        // ★ 防连发：点 ‹ › 与计时器/其它路径在同一瞬间都会调 step，不拦就会一次跳两张
        //   （用户 2026-12："鼠标翻页一次会跳过一张"）。120ms 内只认第一次。
        var now = Date.now();
        if (now - lastStepAt < 120) return;
        lastStepAt = now;
        state.pos = ((state.pos + dir) % L + L) % L;
        layout();
        // ★ 换图与缩回在**同一帧**开始（用户 2026-12："缩回要尽量与切图动画同步"）
        restartProg();
        // ★ 中心那张换了 ⇒ 鼠标可能还压在原图上、但新图未必盖住同一个点，
        //   重新用鼠标位置做一次命中检测（悬停判定只认"最前面那张图"）
        syncHover();
    }

    function startTimer() {
        stopTimer();
        // ★ 减弱动效 / 「我的」里关掉了自动轮播：都不自动前进。
        //   进度条由 CSS 隐藏，手动 ‹ › 仍然走 step()。
        if (reduceMotion() || !autoplay) return;
        state.timer = 1;           // 只是"自动前进在跑"的布尔，不再是 setInterval 句柄
        progLast = Date.now();
        startBarLoop();
    }
    function stopTimer() { state.timer = 0; }

    // ★ 看门狗：直接盯 #imageModal 的可见性来决定"停/续"。
    //   为什么不能只靠包装 closeModal：第二次关图可能走 Esc / 点遮罩等其它路径，
    //   定时器就一直停着、进度条沿用旧预算 ⇒ 表现为"飞速满格然后卡住"（用户 2026-12 复现两次）。
    var watchTimer = 0;
    function startWatch() {
        stopWatch();
        watchTimer = setInterval(function () {
            if (!active) return;
            var m = document.getElementById('imageModal');
            var open = !!m && getComputedStyle(m).display !== 'none';
            state.modalOpen = open;   // 缓存给每帧的进度条用，避免每帧强制样式计算
            var w = document.querySelector('.home-wrap');
            if (open) {
                if (state.timer) stopTimer();
                if (w) w.classList.add('is-paused');
            } else {
                if (w) w.classList.remove('is-paused');
                // ★ 减弱动效下不要每 400ms 重启进度（自动轮播本来就没启动）
                if (!state.timer && !reduceMotion()) { restartProg(); startTimer(); }
            }
        }, 400);
    }
    // ★ 三个"框架元素"统一用**行内 !important** 锁死/解锁，和搜索栏一个办法。
    //   为什么不用 class：站点在启动收尾会整体重写 className，任何基于 class 的隐藏都有被抹掉的一瞬间，
    //   那就是"闪一下"。行内 !important 优先级最高，重写类动不到它，也就没有中间帧。
    var CHROME_LOCK = [];   // 主页隐藏改为 index.html 的常驻静态样式（html.dsh-home），行内锁已撤
    function lockSearchBar(on) {
        for (var s = 0; s < CHROME_LOCK.length; s++) {
            var el = document.querySelector(CHROME_LOCK[s][0]);
            if (!el) continue;
            var props = CHROME_LOCK[s][1];
            for (var i = 0; i < props.length; i++) {
                try {
                    if (on) el.style.setProperty(props[i][0], props[i][1], 'important');
                    else el.style.removeProperty(props[i][0]);
                } catch (e) { }
            }
        }
    }

    function stopWatch() { if (watchTimer) { clearInterval(watchTimer); watchTimer = 0; } }

    // ★ 状态对齐器：只认 `active` 一个真相。
    //   教训（用户 2026-12 提了三次）：命令式的"进主页加锁、离开主页解锁"必然漏路径 ——
    //   纸币 → 主页 → 纸币 就漏过一次，导致侧栏/搜索条/tab 栏被永久锁死。
    //   现在每 200ms 校准一次，锁多了解锁、该锁没锁补上，任何路径都不会永久错。
    var reconcileTimer = 0, lastLocked = null;
    function startReconcile() {
        lastLocked = null;                 // 强制第一次执行
        reconcileTimer = setInterval(reconcileChrome, 400);
        reconcileChrome();
    }
    function stopReconcile() { if (reconcileTimer) { clearInterval(reconcileTimer); reconcileTimer = 0; } }
    function reconcileChrome() {
        // ★ 只在状态**真的翻转**时动手：每 200ms 重复 setProperty/removeProperty 会不断触发样式重算，
        //   整个页面（尤其轮播的 transform 过渡）就卡了（用户 2026-12："动画极其卡顿"）。
        if (lastLocked === active) return;
        lastLocked = active;
        try {
            if (active) {
                lockSearchBar(true);
                if (!document.documentElement.classList.contains('dsh-home')) {
                    document.documentElement.classList.add('dsh-home');
                }
            } else {
                unlockChrome();
            }
        } catch (e) { }
    }

    // ★ 离开主页（hash 变了且不是主页）时务必解开搜索条的行内锁，否则 border-color:transparent
    //   会一直留着 ⇒ 搜索栏下面的分割线消失（用户 2026-12 报的）。
    // ★ 一次性把"主页态"的副作用全部撤销：行内锁 + 三个类。
    //   之前只解行内锁，漏了 html.dsh-home，于是"纸币 → 主页 → 纸币"这条路上
    //   html 上的类没被摘掉 ⇒ html.dsh-home 的 max-height:0 继续生效 ⇒ 搜索栏消失（用户 2026-12）。
    function unlockChrome() {
        try { lockSearchBar(false); } catch (e) { }
        try { document.documentElement.classList.remove('dsh-home'); } catch (e) { }
        try { document.documentElement.classList.remove('dsh-boot'); } catch (e) { }
        try {
            document.body.classList.remove('dsh-home-active');
            document.body.classList.remove('tabbar-gone');
        } catch (e) { }
    }
    window.dshUnlockHome = unlockChrome;

    // ★ 兜底（用户 2026-12 的 P0 报告）：地址栏已经离开主页，但主页仍 active ⇒ 强制退出。
    //   之前"首访点纸币"会卡在主页：hash 变成 #notes、页面却还是主页，类守卫还把 dsh-home 补回来。
    window.addEventListener('hashchange', function () {
        if (location.hash && active) { try { exit(); } catch (e) { } }
    });

    // ★ 滚动/改窗口大小后，鼠标相对图片的位置变了；鼠标不动时不会有 mousemove，
    //   所以这里补一次悬停命中检测（否则会一直沿用"压在图上的"旧结论）。
    window.addEventListener('scroll', function () { if (active) scheduleHover(); }, { passive: true });
    // ★ 窗口缩放必须重排轮播：舞台高度是 vh 的 clamp，而每格尺寸是按舞台高度算死的像素。
    //   不重排的话缩窗后格子还是旧尺寸（实测 1000x700 时舞台 224、格子仍 320，直接溢出画面）。
    var resizeRaf = 0;
    window.addEventListener('resize', function () {
        if (!active) return;
        scheduleHover();
        if (resizeRaf) return;
        resizeRaf = requestAnimationFrame(function () {
            resizeRaf = 0;
            var stage = document.querySelector('.home-stage');
            if (!stage) return;
            // 缩放瞬间别让 620ms 的槽位过渡把画面拖歪：这一帧直接到位
            stage.classList.add('no-anim');
            layout();
            requestAnimationFrame(function () { stage.classList.remove('no-anim'); });
        });
    });

    // ★ 切到别的标签页/窗口 = 暂停；回来重新给满一个停留周期。
    //   不这么做的话：后台期间节拍照走（还被浏览器节流），切回来会"跳一格 + 进度条瞬间满格"。
    //   用户在看的是一屏封面，看不到的时候不该消耗它。
    document.addEventListener('visibilitychange', function () {
        if (!active) return;
        if (document.hidden) {
            stopTimer();
        } else {
            restartProg();
            startTimer();
        }
    });

    // ★ 站点在启动收尾时会**整体重写 className**（站里注释："不能用 <html> 上的 class，
    //   站点会整体重写 className"）。于是我们挂的 dsh-home / dsh-home-active 会被抹掉，
    //   侧栏、搜索条、tab 栏就在刷新后"过一会儿闪出来"（用户 2026-12 复现）。
    //   这里用 MutationObserver 在 class 被改的同一批里立刻补回，肉眼看不到中间帧。
    var classGuard = null;
    function startClassGuard() {
        stopReconcile();
        // ★ 解锁延后到下一帧：exit() 是在切换视图**之前**被调用的，立刻解锁会让框架先动、
        //   内容后换（用户 2026-12："先切换内容然后才有动画"）。放到 rAF 里，与新内容首帧同帧开始。
        requestAnimationFrame(unlockChrome);
        if (typeof MutationObserver !== 'function') return;
        var fix = function () {
            try {
                if (!active) return;
                // ★ 节点被插入/替换时也立刻上锁：MutationObserver 回调是**微任务**，在绘制前跑完，
                //   所以站点重建搜索栏/侧栏的那一刻就已经是隐藏态，不存在"先露一帧"。
                lockSearchBar(true);
                if (!document.documentElement.classList.contains('dsh-home')) document.documentElement.classList.add('dsh-home');
                if (!document.body.classList.contains('dsh-home-active')) document.body.classList.add('dsh-home-active');
                if (!document.body.classList.contains('tabbar-gone')) document.body.classList.add('tabbar-gone');
            } catch (e) { }
        };
        classGuard = new MutationObserver(fix);
        try {
            classGuard.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
            classGuard.observe(document.body, { attributes: true, attributeFilter: ['class'] });
            // ★ 关键：盯住节点增删。站点重渲染框架时（innerHTML 替换）节点是"新"的，
            //   行内锁随旧节点一起消失 ⇒ 新节点会带着默认样式露一帧。这里在微任务里补上。
            classGuard.observe(document.body, { childList: true, subtree: true });
        } catch (e) { }
    }
    function stopClassGuard() { if (classGuard) { try { classGuard.disconnect(); } catch (e) { } classGuard = null; } }

    // ★ 底部 tab 栏的"占位"要跟着收起动画一起消失/出现。
    //   只改 transform 的话，它的布局高度（~41px + 安全区）还留着，要等 380ms 的
    //   display:none 才突然腾出来 —— 就是用户看到的"遮盖过一会儿才突然消失"。
    //   这里量出自然高度，用 height 过渡让它和下滑/升起同一条曲线。
    var tabbarH = 0, tabbarRestoreTimer = 0;

    function measureTabbar() {
        var bar = document.querySelector('.bottom-tabbar');
        if (!bar) return 0;
        var gone = document.body.classList.contains('tabbar-gone');
        if (gone) document.body.classList.remove('tabbar-gone');
        var saved = bar.style.height;
        bar.style.height = '';          // 先回到自然高度再量
        var h = bar.offsetHeight;
        bar.style.height = saved;
        if (gone) document.body.classList.add('tabbar-gone');
        if (h > 0) tabbarH = h;
        return tabbarH;
    }

    function collapseTabbar() {
        var bar = document.querySelector('.bottom-tabbar');
        // 首屏落地时它已经被静态规则藏掉了：本来就没有动画，别凭空加一个
        if (!bar || document.body.classList.contains('tabbar-gone')) return;
        if (tabbarRestoreTimer) { clearTimeout(tabbarRestoreTimer); tabbarRestoreTimer = 0; }
        var h = measureTabbar();
        if (!(h > 0)) return;
        bar.style.height = h + 'px';
        bar.style.overflow = 'hidden';
        void bar.offsetHeight;          // 先把起始高度落到 h
        bar.style.height = '0px';       // 再过渡到 0（与 transform 同帧开始）
    }

    function expandTabbar() {
        var bar = document.querySelector('.bottom-tabbar');
        if (!bar) return;
        if (tabbarRestoreTimer) { clearTimeout(tabbarRestoreTimer); tabbarRestoreTimer = 0; }
        var h = tabbarH > 0 ? tabbarH : measureTabbar();
        if (!(h > 0)) return;
        bar.style.height = h + 'px';
        bar.style.overflow = 'hidden';
        // 升起动画结束后交回 auto：否则窗口缩放/安全区变化时高度被写死
        tabbarRestoreTimer = setTimeout(function () {
            tabbarRestoreTimer = 0;
            var b = document.querySelector('.bottom-tabbar');
            if (b) { b.style.height = ''; b.style.overflow = ''; }
        }, 420);
    }

    // ★ 主页不是任何板块：进来时把"别的板块 / 设置页留下的外壳状态"收干净。
    //   用户 2026-12 的空白页（主页 → 我的卡片 → 点「我的」tab 回主页 → 纸币卡片）：
    //   点 tab 回主页走的是 dshHome.enter()，**没有**经过 leaveSettingsToTarget，
    //   于是 isSettingsMode 还是 true ⇒ 之后 applyRoute('#notes') 里 getContainerKey()
    //   仍返回 settings_container，概览渲染进了隐藏的设置容器，纸币容器是空的。
    //   侧栏 / 搜索条 / ☰ 同理：settings-mode、sidebar-hidden、special-overview-mode
    //   这些外壳状态残留，离开主页后侧栏就不回来了。
    function clearForeignModes() {
        try {
            if (typeof isSettingsMode !== 'undefined' && isSettingsMode) isSettingsMode = false;
            var row = document.querySelector('.body-row');
            if (row) {
                row.classList.remove('settings-mode');
                row.classList.remove('special-overview-mode');
                row.classList.remove('sidebar-hidden');
            }
            var sc = document.querySelector('.top-search-container');
            if (sc) sc.classList.remove('hidden');
            var toggle = document.getElementById('sidebarToggle');
            if (toggle && toggle.style.display === 'none') toggle.style.display = '';
        } catch (e) { }
    }

    // ★ 刚切到板块的 500ms 内吞掉"双击的第二下"（用户 2026-12 回归发现）：
    //   主页图版单击就直接换页，若用户手快双击，第二下会落在新页面的卡片上，
    //   误开一个分类/文章，还把那个位置写进"上次位置"。单击（detail === 1）不受影响。
    function guardDoubleClick() {
        var until = Date.now() + 500;
        var h = function (e) {
            if (Date.now() > until) { document.removeEventListener('click', h, true); return; }
            if (e.detail > 1) { e.preventDefault(); e.stopPropagation(); }
        };
        document.addEventListener('click', h, true);
    }

    // ★ 分享范围：主页卡片能不能点（用户 2026-12）。
    //   shareRouteAllowed() 在没有分享会话 / 整站分享（*）时恒为 true；
    //   受限分享里按同一套 scope 判定：板块概览算"祖先"放行，卡片仍可进，内容由应用层过滤。
    function shareAllows(route) {
        try { return (typeof shareRouteAllowed !== 'function') ? true : !!shareRouteAllowed(route); }
        catch (e) { return true; }
    }

    function applyShareAvailability() {
        try {
            var plates = document.querySelectorAll('.home-plate[data-plate]');
            for (var i = 0; i < plates.length; i++) {
                var mode = plates[i].getAttribute('data-plate');
                var ok = shareAllows(mode);
                plates[i].classList.toggle('home-locked', !ok);
                plates[i].setAttribute('aria-disabled', ok ? 'false' : 'true');
            }
            var jumps = document.querySelectorAll('.home-quick [data-jump]');
            for (var j = 0; j < jumps.length; j++) {
                var t = jumps[j].getAttribute('data-jump');
                var ok2 = shareAllows(t);
                jumps[j].classList.toggle('home-locked', !ok2);
                jumps[j].setAttribute('aria-disabled', ok2 ? 'false' : 'true');
            }
        } catch (e) { }
    }

    // 目标板块"落地"了没有：容器可见**且非空**（只看 display 不够 —— 空容器也是 block）。
    function jumpLanded(t) {
        function ok(id) {
            var b = document.getElementById(id);
            return !!(b && getComputedStyle(b).display !== 'none' && b.children.length > 0);
        }
        if (t === 'settings') return ok('view-settings_container');
        if (t === 'special') return ok('view-special_container');
        // 文章：列表容器 articles_list，阅读器 articles_reader_<n>
        var vs = document.querySelectorAll('.view-scroll-container');
        for (var i = 0; i < vs.length; i++) {
            var id = vs[i].id || '';
            if (id.indexOf('view-articles_') === 0 && getComputedStyle(vs[i]).display !== 'none' && vs[i].children.length > 0) return true;
        }
        return false;
    }

    // 纸币/硬币的"落地"可能落在任何容器上：概览 / 分类 / 搜索（同前缀）。
    // 图版恢复"上次位置"后不能只认 notes_overview，否则会被判成没落地。
    function modeLanded(mode) {
        var vs = document.querySelectorAll('.view-scroll-container');
        for (var i = 0; i < vs.length; i++) {
            var id = vs[i].id || '';
            if (id.indexOf('view-' + mode + '_') === 0
                && getComputedStyle(vs[i]).display !== 'none'
                && vs[i].children.length > 0) return true;
        }
        return false;
    }

    // 地址栏现在还是不是这次导航的目标板块（防止"用户已经切走、兜底又把人拽回来"）。
    function stillOn(target) {
        var head = String(location.hash || '').replace(/^#/, '').split('/')[0];
        return !!head && head === target;
    }

    // ★ applyRoute 是 async：等它真的结束再校验，别用固定 120ms 和它赛跑
    //   （文章板块要等全文索引，固定延时必然误判成"没落地"，两边同时渲染）。
    function ensureLanded(pending, test, fix) {
        function run() {
            setTimeout(function () {
                try { if (!test()) fix(); } catch (e) { }
            }, 120);
        }
        if (pending && typeof pending.then === 'function') pending.then(run, run);
        else run();
    }

    // ---------- 渲染 ----------
    function esc(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // 分区标题：两侧各一条两端渐隐的发丝线（用户 2026-12："（优雅的横线）藏品精选（优雅的横线）"）
    function sec(title) {
        return '<div class="home-sec"><i></i><span>' + title + '</span><i></i></div>';
    }

    // 两块图版 + 一行次入口
    //   · 图版：每组从 featured.js 的 HOME_PLATE_IMAGES 里**随机取一张**能用的（取不到退回同组其它张）；
    //   · 次入口：专题 / 文章 / 我的，做成一行字，不做成三个方块。
    function plateHtml(idx) {
        var cfg = window.HOME_PLATE_IMAGES || {};
        // ★ 图版也走静态展示数据（featured-display.js）：分享模式下范围外的 data 不会下载，
        //   否则范围外那块图版只剩一个灰底、没有背景图（用户 2026-12）。
        var disp = window.HOME_PLATE_DISPLAY || {};
        function pick(mode, ids) {
            var urls = disp[mode];
            if (urls && urls.length) return urls[Math.floor(Math.random() * urls.length)];
            if (!ids || !ids.length) return '';
            var start = Math.floor(Math.random() * ids.length);
            for (var i = 0; i < ids.length; i++) {
                var v = ids[(start + i) % ids.length];
                // 兜底兼容：列表里直接写图片 URL 也行
                if (/^(https?:)?\//.test(String(v))) return String(v);
                var hit = idx[String(v)];
                var src = hit && hit.copy ? (hit.copy.img1 || hit.copy.img2 || '') : '';
                if (src) return src;
            }
            return '';
        }
        function one(mode, label, ids) {
            var src = pick(mode, ids);
            // ★ 用 <button> 而不是 <a href="javascript:void(0)">：后者鼠标悬停时状态栏会显示
            //   "javascript:void(0)"（用户 2026-12 看到的那行），语义也不对。
            return '<button class="home-plate" type="button" data-plate="' + mode + '">'
                + (src ? '<img src="' + esc(thumbOf(src)) + '" data-full="' + esc(src) + '" alt="" loading="lazy" decoding="async">' : '')
                + '<span class="home-plate-label">' + label + '</span></button>';
        }
        // ★ 分区标题：两侧各一条两端渐隐的发丝线（用户 2026-12）
        return sec('网页导引')
            + '<div class="home-plates">'
            + one('notes', '纸币', cfg.notes)
            + one('coins', '硬币', cfg.coins)
            + '</div>'
            + '<div class="home-quick">'
            + '<button type="button" data-jump="special">专题</button>'
            + '<button type="button" data-jump="articles">文章</button>'
            + '<button type="button" data-jump="settings">我的</button>'
            + '</div>';
    }

    function render() {
        ensureStyle();
        // ★ idx 要留着给图版用（取图版那张图的 img1）：之前这里是 buildRing(buildIndex()) 内联，
        //   加了 plateHtml(idx) 之后就 ReferenceError ⇒ 主页整个白屏（已修）。
        var idx = buildIndex();
        state.ring = buildRing(idx);
        state.pos = 0;

        var slots = '';
        if (state.ring.length) {
            for (var i = 0; i < state.ring.length; i++) slots += slotHtml(state.ring[i], i);
        } else {
            slots = '<div class="home-slot" data-i="0"><div class="home-ph">精品展示：请在 featured.js 里填入 copyId</div></div>';
        }

        var html = ''
            + '<div class="home-wrap">'
            + '<h1 class="home-brand">铜の币纪主站</h1>'
            + sec('藏品精选')
            + '<div class="home-stage">' + slots
            + '<button class="home-nav home-prev" type="button" aria-label="上一张">‹</button>'
            + '<button class="home-nav home-next" type="button" aria-label="下一张">›</button>'
            + '</div>'
            // ★ 进度条：**照搬初始化加载那一条**（复用它自己的两个类 data-loading-bar / data-loading-fill），
            //   位置在图片下方、图注上方。上一版误放进了 .home-stage 里，被 overflow:hidden 裁掉还压到了图上。
            + '<div class="data-loading-bar home-prog"><div class="data-loading-fill"></div></div>'
            + '<div class="home-cap"></div>'
            + plateHtml(idx)
            + '</div>';

        var host = document.createElement('div');
        host.className = 'home-view';
        host.innerHTML = html;
        return host;
    }

    // ---------- 进 / 出主页 ----------
    var active = false;

    function container() {
        if (typeof ensureViewContainer !== 'function' || typeof switchViewContainer !== 'function') return null;
        return ensureViewContainer(HOME_KEY);
    }

    function enter() {
        var el = container();
        if (!el) return false;
        ensureStyle();
        // ★ 先收掉可能残留的"设置页 / 专题 / 侧栏收起"状态（见 clearForeignModes）
        clearForeignModes();
        // ★ 回到主页不要重建 DOM：每次 innerHTML 重置会让 12 张图重新解码/布局，那正是"回来时卡一下"
        //   的主因（用户 2026-12）。已有内容就只重排 + 重新计时。
        if (!el.querySelector('.home-wrap')) {
            el.innerHTML = '';
            el.appendChild(render());
        }
        installImgFallback(el);
        upgradeImages(el);
        // ★ 按当前分享范围给卡片上/下灰锁（每次进主页都重算：从受限分享的深链点 tab 回来时
        //   才第一次看到主页，必须在这时判一次，见用户 2026-12 的反馈）
        applyShareAvailability();
        active = true;
        window.__homeActive = true;
        // ★ 先量高度并把 tab 栏的占位一起收掉，再挂主页类（两个过渡同帧开始）
        collapseTabbar();
        document.body.classList.add('dsh-home-active');
        // ★ 同步给 <html> 打 dsh-home：index.html 的内联样式靠它做"首帧即收起"
        try { document.documentElement.classList.add('dsh-home'); } catch (e) { }
        // ★ 等"落下去"的动画播完（0.34s）再把 tab 栏的 display 收掉，避免它在原位占高度挡住内容
        if (window.__homeTabbarTimer) clearTimeout(window.__homeTabbarTimer);
        window.__homeTabbarTimer = setTimeout(function () {
            document.body.classList.add('tabbar-gone');
        }, 380);
        // ★ 主页上**不允许任何 tab 处于选中态**（用户 2026-12："不要默认高亮选中纸币 —— 做一个主页出来
        //   就是避开这个的"）。启动流程里会先按默认模式给纸币加上 .active，这里统一摘掉。
        try {
            var tabs = document.querySelectorAll('.tab-item.active');
            for (var ti = 0; ti < tabs.length; ti++) tabs[ti].classList.remove('active');
        } catch (e) { }
        switchViewContainer(HOME_KEY);
        try { history.replaceState({ route: '' }, '', location.pathname + location.search); } catch (e) { }

        var stage = el.querySelector('.home-stage');
        var wrapEl = el.querySelector('.home-wrap');
        // ★ 「我的」→ 封面轮播：开关 + 停留时长。每次进主页读一次（改完设置回主页即生效）
        dwell = (typeof homeCarouselDwell === 'function') ? homeCarouselDwell() : DWELL;
        autoplay = (typeof homeCarouselOn === 'function') ? homeCarouselOn() : true;
        if (wrapEl) wrapEl.classList.toggle('is-manual', !autoplay);
        function hookCloseModal() {
            if (window.__homeModalHooked || typeof window.closeModal !== 'function') return;
            var orig = window.closeModal;
            window.closeModal = function () {
                var r = orig.apply(this, arguments);
                if (active) {
                    // ★ 这里必须**重新查** .home-wrap：这个包装只在首次进主页时装一次，
                    //   闭包里的 wrapEl 指向的是第一次那份 DOM；重进主页后 DOM 已换，
                    //   在旧节点上摘 is-paused 等于没摘 ⇒ 进度条永远停在暂停态
                    //   （用户 2026-12 报的"两次点开大图后进度条失效"）。
                    var w = document.querySelector('.home-wrap');
                    if (w) w.classList.remove('is-paused');
                    restartProg();
                    startTimer();
                }
                return r;
            };
            window.__homeModalHooked = true;
        }
        if (stage && !stage.__homeStageBound) {
            // ★ 事件只绑一次：enter() 每次进来都会跑，直接 addEventListener 会一层层叠加，
            //   点一次图版/箭头实际触发好几遍（这是"切换偶发跳两下"的来源之一）。
            stage.__homeStageBound = true;
            // ★ 鼠标悬停不暂停（用户 2026-12："鼠标悬浮在里面不影响进度条，别让它停下来"）。
            //   只有"点开大图"才冻结：见下面 click 里的 stopTimer / is-paused，关图时由 closeModal 恢复。
            stage.addEventListener('click', function (e) {
                var t = e.target;
                if (t.closest && t.closest('.home-nav')) return;          // 按钮自己处理
                var slot = t.closest ? t.closest('.home-slot') : null;
                if (!slot || !slot.classList.contains('is-center')) return;
                var img = slot.getAttribute('data-img');
                // ★ 只给**正面**：封面是陈列，不是查阅。传第二张会让大图弹窗出现翻面箭头，
                //   既与轮播自己的 ‹ › 语义打架，也破坏"一物一视"的观感（用户 2026-12 的口径）。
                if (img && typeof openModal === 'function') {
                    stopTimer();
                    if (wrapEl) wrapEl.classList.add('is-paused');
                    openModal(img);
                    hookCloseModal();
                }
            });
            // ★ 悬停减速（只认最前面那张图）：移动时记录坐标并即时命中；
            //   离开舞台立刻恢复常速（不暂停、不跳格）。
            stage.addEventListener('mousemove', function (e) {
                pointer = { x: e.clientX, y: e.clientY };
                scheduleHover();
            });
            stage.addEventListener('mouseleave', function () {
                pointer = null;
                state.hovering = false;
            });
        }
        var prev = el.querySelector('.home-prev'), next = el.querySelector('.home-next');
        // ★ 手动 ‹ › 只切换这一次，不改自动前进的方向（自动永远向右）
        if (prev && !prev.__homeBound) { prev.__homeBound = true; prev.addEventListener('click', function (e) { e.stopPropagation(); step(-1); startTimer(); }); }
        if (next && !next.__homeBound) { next.__homeBound = true; next.addEventListener('click', function (e) { e.stopPropagation(); step(1); startTimer(); }); }
        // ★ 图版（纸币 / 硬币）：有"上次位置"就回那里，没有就进概览；次入口直接切 tab
        //   ★ 末尾那次 syncRoute 是保险：onTabClick 的入参形态（元素 vs 字符串）每个入口不完全一致，
        //     万一没把路由写进地址栏，刷新就会回到主页（用户 2026-12 报的现象）。
        // ★ 只写"目标地址"，绝不调 syncRoute()：syncRoute 用 router 内部那份可能陈旧的记录反推地址，
        //   从设置页出来点纸币时它仍返回 settings，会把 #settings 写回去（用户 2026-12 实测调用栈）。
        function syncLater(target) {
            setTimeout(function () {
                try {
                    if (!target) return;
                    // ★ 只在地址栏还是空的时候补写：路由自己写好了（#notes）就别动；
                    //   万一用户这 80ms 内已经切去别的板块（#settings），更不能把地址栏抢回来
                    //   —— 那正是"页面在设置页、地址栏却是 #notes"这类脏状态的来源。
                    if ((location.hash || '') !== '') return;
                    history.replaceState({ route: target }, '', location.pathname + location.search + '#' + target);
                } catch (e) { }
            }, 80);
        }
        [].slice.call(el.querySelectorAll('[data-plate]')).forEach(function (a) {
            if (a.__homeBound) return;
            a.__homeBound = true;
            a.addEventListener('click', function () {
                var mode = a.getAttribute('data-plate');
                if (!shareAllows(mode)) return;
                // ★ 恢复"上次位置"（用户 2026-12：展开状态、滚动程度、停在哪个分类都算记忆）。
                //   syncRoute 每次导航都会把当前路由写进 localStorage（见 remember()），
                //   这里按板块读回来；没有记忆（从没进过）才落到概览。
                var want = mode;
                try {
                    var mem = localStorage.getItem(LS_PREFIX + mode);
                    if (mem && String(mem).split('/')[0] === mode) want = mem;
                } catch (e) { }
                // ★ 记忆位置不在当前分享范围里 → 退回板块概览（概览算祖先放行，内容会按范围过滤）
                if (!shareAllows(want)) want = mode;
                // ★ 先快照"离开时的滚动位置"：applyRoute 为了展开 URL 里的系列会主动滚到那条，
                //   会覆盖 core.js 的滚动记忆。等路由落定后再把快照放回去。
                var savedScroll = null;
                try {
                    if (typeof categoryScrollMemory !== 'undefined' && categoryScrollMemory[mode]) {
                        savedScroll = {};
                        for (var sk in categoryScrollMemory[mode]) {
                            if (Object.prototype.hasOwnProperty.call(categoryScrollMemory[mode], sk)) savedScroll[sk] = categoryScrollMemory[mode][sk];
                        }
                    }
                } catch (e) { }
                exit();
                guardDoubleClick();
                // ★ 直接走路由（applyRoute 按地址渲染，不继承内存里的模式状态），
                //   **不再点 tab** —— 点 tab 在 currentMode 已等于目标时会被判成"重复点击 → 回主页"，
                //   只能靠事后守卫纠正，必然带延迟（用户 2026-12 明确不接受）。
                //   applyRoute 偶尔不落地（探针实测），所以等它结束后补一次落地校验。
                var pending = null;
                if (typeof applyRoute === 'function') {
                    try {
                        // 恢复记忆（want 不是裸概览）时，别让路由的"滚到展开系列"覆盖滚动位置
                        pending = applyRoute('#' + want, want !== mode ? { noRevealScroll: true } : undefined);
                    } catch (e) { }
                }
                ensureLanded(pending, function () {
                    // ★ 用户已经切到别的板块了：这次导航作废，别再抢回来
                    if (!stillOn(mode)) return true;
                    // ★ 容器可见**且非空**才算落地：只要 display 不看内容的话，
                    //   被 clear 过的空容器也会被判成"已经好了"（用户 2026-12 的空白页）。
                    //   恢复记忆时可能落在分类/搜索容器上，所以不能只认 notes_overview。
                    return modeLanded(mode);
                }, function () {
                    if (!stillOn(mode)) return;
                    // ★ 记忆里的位置打不开（分类被删等）→ 退回概览，保证不白屏
                    if (want !== mode && typeof applyRoute === 'function') {
                        try {
                            var p2 = applyRoute('#' + mode);
                            ensureLanded(p2, function () { return modeLanded(mode); }, function () {
                                if (typeof enterNotesOrCoinsTab === 'function') enterNotesOrCoinsTab(mode);
                            });
                        } catch (e) { }
                        return;
                    }
                    // ★ 入口函数就叫 enterNotesOrCoinsTab。以前的 enterNotesTab / enterCoinsTab
                    //   根本不存在，typeof 判断永远为 false —— 兜底只切了个空容器。
                    if (typeof enterNotesOrCoinsTab === 'function') enterNotesOrCoinsTab(mode);
                    else if (typeof switchViewContainer === 'function') switchViewContainer(mode + '_overview');
                });
                syncLater(want);
                // ★ 路由落定后再把快照里的滚动位置放回去（applyRoute 的 reveal 会滚到展开的系列）
                function restoreSavedScroll() {
                    try {
                        if (!stillOn(mode) || !modeLanded(mode) || !savedScroll) return;
                        var key = (typeof getContainerKey === 'function') ? getContainerKey() : '';
                        if (!key || !(savedScroll[key] > 0)) return;
                        var box = (typeof viewScrollContainers !== 'undefined') ? viewScrollContainers[key] : null;
                        if (!box) return;
                        requestAnimationFrame(function () { box.scrollTop = savedScroll[key]; });
                    } catch (e) { }
                }
                if (pending && typeof pending.then === 'function') {
                    pending.then(function () { setTimeout(restoreSavedScroll, 140); },
                        function () { setTimeout(restoreSavedScroll, 140); });
                } else {
                    setTimeout(restoreSavedScroll, 300);
                }
            });
        });
        [].slice.call(el.querySelectorAll('[data-jump]')).forEach(function (a) {
            if (a.__homeBound) return;
            a.__homeBound = true;
            a.addEventListener('click', function () {
                var t = a.getAttribute('data-jump');
                if (!shareAllows(t)) return;
                exit();
                guardDoubleClick();
                // ★ 与图版同一套：走路由 + 落地校验兜底，不点 tab（避免"重复点击"吞掉 + 事后纠正的延迟）。
                var pending = null;
                if (typeof applyRoute === 'function') {
                    try { pending = applyRoute('#' + t); } catch (e) { }
                }
                ensureLanded(pending, function () {
                    if (!stillOn(t)) return true;
                    return jumpLanded(t);
                }, function () {
                    if (!stillOn(t)) return;
                    // ★ 函数名要对上：专题是 enterSpecialFromTab（enterSpecialTab 不存在），
                    //   文章容器是 articles_list / articles_reader_<n>（不是 articles_container）。
                    if (t === 'settings' && typeof enterSettings === 'function') enterSettings();
                    else if (t === 'special' && typeof enterSpecialFromTab === 'function') enterSpecialFromTab();
                    else if (t === 'articles' && typeof enterArticlesTab === 'function') enterArticlesTab();
                });
                syncLater(t);
            });
        });

        layout();                 // 先按窗口高度定一次尺寸
        // ★ 第一次布局关掉过渡（否则格子会从默认位置飞向各自位置 = "散牌"），两次 rAF 后再打开
        if (stage) {
            stage.classList.add('no-anim');
            requestAnimationFrame(function () {
                layout();
                requestAnimationFrame(function () {
                    requestAnimationFrame(function () {
                        stage.classList.remove('no-anim');
                    });
                });
            });
        }
        restartProg();            // 进入主页时从头开始走第一轮
        startTimer();
        startWatch();             // 看门狗：盯弹窗可见性，自动停/续
        lockSearchBar(true);      // 搜索条用行内 !important 锁死，重写类也动不到
        startBarLoop();           // 进度条 / 自动轮播：同一个 rAF 时钟
        return true;
    }

    function exit() {
        active = false;
        window.__homeActive = false;
        if (window.__homeTabbarTimer) { clearTimeout(window.__homeTabbarTimer); window.__homeTabbarTimer = 0; }
        // ★ 先把 display 恢复出来，并强制一次重排，再摘 dsh-home-active ——
        //   否则同一帧内 display 与 transform 一起变，浏览器看不到中间态，tab 栏就成了"突变"
        document.body.classList.remove('tabbar-gone');
        var barEl = document.querySelector('.bottom-tabbar');
        if (barEl) void barEl.offsetHeight;
        // ★ 占位高度一起升回来（0 → 自然高度），否则内容区还是少 41px，等行内高度清掉再跳一下
        expandTabbar();
        document.body.classList.remove('dsh-home-active');
        state.hovering = false;
        pointer = null;
        stopTimer();
        stopWatch();
        stopClassGuard();
        try { document.documentElement.classList.remove('dsh-home'); } catch (e) { }
    }

    function leave(target) {
        if (!active) return false;
        var mode = target === 'coins' ? 'coins' : (target === 'notes' ? 'notes' : null);
        if (!mode) { exit(); return false; }
        exit();
        var remembered = null;
        try { remembered = localStorage.getItem(LS_PREFIX + mode); } catch (e) { }
        if (remembered && typeof applyRoute === 'function') {
            applyRoute('#' + remembered).catch(function () { });
            return true;
        }
        return false;   // 没有记忆 ⇒ 交给原本的 tab 逻辑（进概览）
    }

    function remember(route) {
        try {
            var seg = String(route || '').split('/');
            var mode = seg[0] === 'coins' ? 'coins' : (seg[0] === 'notes' ? 'notes' : null);
            if (!mode || active) return;
            localStorage.setItem(LS_PREFIX + mode, route);
        } catch (e) { }
    }

    window.dshHome = {
        get isActive() { return active; },
        enter: enter,
        exit: exit,
        leave: leave,
        remember: remember
    };

    // ★ 刷新时如果落地就是主页（空 hash），**首帧前**就把框架藏好，别让 tab 栏先露一下再落下去
    //   （用户 2026-12："刷新后下方的栏目会闪现一下"）。这里直接挂两个类，不走 380ms 的延时。
    try {
        if (!location.hash) {
            // ★ 样式必须**立刻注入**：之前要等 enter() 才注入，刷新那几百毫秒里主页规则还不存在，
            //   搜索栏会先按原样显示一下再被收起 ⇒ 就是用户看到的那一闪（2026-12）。
            ensureStyle();
            document.body.classList.add('dsh-home-active');
            document.body.classList.add('tabbar-gone');
            // 首屏这几百毫秒内禁止过渡：让"收起"一步到位，避免启动收尾与收起动画叠加出闪烁
            document.documentElement.classList.add('dsh-boot');
            setTimeout(function () { document.documentElement.classList.remove('dsh-boot'); }, 500);
        }
    } catch (e) { }
})();
