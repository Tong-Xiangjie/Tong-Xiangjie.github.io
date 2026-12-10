# 主页（封面）交接文档

> 交接时间：2026-12-05　交接人：上一轮 agent　接手对象：新 agent
> 一句话现状：**封面主页本体是稳定的，但"封面 ⇄ 其他板块"的切换是最脆弱的一环，历史上反复出问题。**

---

## 0. 先读这三段（能省你两小时）

1. **`collection/home.js` 是主页的全部逻辑**（约 900 行），用 IIFE 包着，只对外暴露 `window.dshHome`。
2. **主页 = 空 hash**。进主页会 `history.replaceState` 抹掉 hash，并让 `syncRoute()` 闭嘴（`window.__homeActive`）。
3. **改动后必须推送到 GitHub 并报告 `git rev-parse HEAD`**（用户长期口令："你可以推送到GitHub上面去，接下来都是如此"）。

---

## 1. 文件地图

| 文件 | 与主页的关系 |
|---|---|
| `collection/home.js` | **主页全部逻辑**：样式注入、图版、轮播、进度条、进出、事件 |
| `collection/featured.js` | 主页的两串名单（轮播 copyId、两块图版候选图）——用户改内容只动这个文件 |
| `collection/featured-display.js` | **自动生成**：封面用的静态展示数据（图片 URL + 图注）。CI（`.github/workflows/featured-display.yml`）在 featured.js / 分类配置 / 数据变动后自动重跑提交；本地可手动 `node collection/tools/build-featured-display.mjs` |
| `collection/img-loading.svg` | **图片加载中**的古钱币（06 过山车，1.2s 一圈）。当 CSS 蒙版用，颜色跟 `--text-secondary`；由 `core.js` 的 `setupImageFadeIn` 给进入视口、还没加载完的 `<img>` 挂 `.img-loading` |
| `collection/loading-preview/` | 加载动画的方案存档：`00-baseline` + 01–05（未入选）。`index.html` 可一次看全部动效；06 已提升为 `img-loading.svg` |
| `collection/index.html` | ① `<head>` 末尾的**早判脚本**（空 hash → 给 `<html>` 挂 `dsh-home`）② 常驻静态样式 `<style id="dsh-home-static">` ③ 引入 `featured.js` / `home.js` |
| `collection/core.js` | `switchViewContainer()`（视图容器切换，唯一收口）、`dshChromeAnim()`（框架重入动画） |
| `collection/router.js` | `applyRoute()` / `buildRoute()` / `syncRoute()`；`applyRoute` 里被加了一行 `window.dshChromeAnim()` |
| `collection/gate.js` | 访问闸门 + 管理员令牌（`#k=` / `?k=`）。**它会读、也会改写地址栏**，是主页外最需要小心的地方 |
| `collection/tab-switcher.js` | 底部 tab 逻辑；`onTabClickInner` 里有主页相关分支（点两下 tab 回主页） |
| `collection/share.js` / `share-core.js` | 分享；主页分享 = **没有深链 + 范围 `*` = 整站**（范围空是旧的"仅主页"语义，别再用于主页） |

---

## 2. 主页的内容从哪来

全部在 `collection/featured.js`：

```js
window.FEATURED_COPY_IDS = [ ... ];        // 轮播；只写 copyId；顺序无关（每次渲染随机洗牌）；不足 5 张自动循环补齐
window.HOME_PLATE_IMAGES = {               // 两块大图版；每次打开随机取一张
    notes: [16866863, 26288342, 16865470],
    coins: [89387685, 20912587]
};
```

- copyId 必须**有图**（`img1`/`img2`），否则轮播显示「暂无图片」占位框
- 取不到的 id 静默跳过，不报错
- 图注是**纯拼接**（用户明确定的口径）：`父专题 → 年份 → 子专题 → 系列名 → 品种名`，不去重、不剥年份
- ★ **改完数组不用手动生成**：push 后 `.github/workflows/featured-display.yml` 会自动重跑 `collection/tools/build-featured-display.mjs` 并提交 `featured-display.js`（和缩略图同一种套路）。它把图片 URL + 拼接好的图注写好，封面优先用这份静态数据（普通模式/分享模式都一样），所以**分享模式下范围外、根本没下载 data 的精选和图版也能完整展示**（用户 2026-12）。本地想立刻看结果再手动跑；没生成时普通模式回退到 data 查询，分享模式会少掉新加的条目。

---

## 3. 主页生命周期

```
enter()   渲染（★已有 DOM 就复用，不重建，否则 12 张图重新解码会卡）
          → active = true, window.__homeActive = true
          → body/html 挂 dsh-home 相关标记（静态 CSS 靠它对框架做隐藏）
          → switchViewContainer('home')
          → replaceState 抹掉 hash
          → layout() + rAF 二次布局（首次布局加 .no-anim，避免"散牌"）
          → 启动轮播计时、进度条 rAF、两只观测器

exit()    active = false
          → 摘掉主页标记（★ 必须彻底：行内锁 + html/body 上的类）
          → 停轮播计时与观测器

leave(mode)  exit() 之后：notes/coins 有"上次位置"就 applyRoute 回去，返回 true；否则返回 false
remember(route)  只记 notes/coins 的最后位置（localStorage: dsh:last-route:<mode>）
```

**刷新落地就是主页时**：`<head>` 里的早判脚本会在首帧之前给 `<html>` 挂 `dsh-home`，配合 `#dsh-home-static` 的静态规则，框架（侧栏/搜索条/tab 栏/☰）**从第一帧起就是收起的**。这是唯一正确的做法——**不要再回到"先渲染再隐藏"或"用 class + 观察器补回去"**，那条路试了五轮，必然闪。

---

## 4. ★ 封面 → 其他板块：这是最脆弱的一环

### 4.1 现在的实现（`home.js`，2026-12 已重构）

```js
// 图版（纸币/硬币）：
//   ① 先读 localStorage 里的"上次位置"（dsh:last-route:<mode>，syncRoute 每次导航都会写）
//   ② 有记忆 → 目标路由 = 记忆（分类/搜索/展开段都在里面）；没有 → 裸概览
//   ③ 落地判定用 modeLanded()（可能是分类/搜索容器，不能只认 notes_overview）
//   ④ 记忆路径给 applyRoute 传 { noRevealScroll: true }（防止"滚到展开系列"覆盖滚动记忆）
//   ⑤ 点击时快照 categoryScrollMemory，路由落定后 restoreSavedScroll() 放回去

// 次入口（专题/文章/我的）：
exit();
const pending = applyRoute('#' + target);   // 按地址渲染，不继承内存里的模式
ensureLanded(pending, () => {                // 等 applyRoute 真正结束，再校验"落地"
    // 落地 = 目标容器可见 **且非空**
    // 空容器也算 display:block，只看 display 会把"被清空的页面"判成已落地
}, () => {
    // 兜底入口：enterNotesOrCoinsTab / enterSettings / enterSpecialFromTab / enterArticlesTab
});
syncLater(target);                           // 只写目标地址
```

> **为什么不用固定 120ms**：`applyRoute` 是 async，文章板块要等全文索引；固定延时必然和它抢跑，两边同时渲染。

### 4.2 踩过的坑（**别再踩**）

1. **不要用 `tab.click()` 切板块**。`currentMode` 已等于目标时，tab 逻辑把它判成"重复点击已激活 tab"（手势是"回主页"），于是路由写了、页面却回封面。
2. **不要用 `syncRoute()` 补写地址栏**。它用 router 内部那份可能**陈旧**的记录反推地址：从设置页出来点纸币时它仍返回 `settings`，把 `#settings` 写回去 ⇒ 页面跳回设置页。正确做法是 `syncLater(target)` 直接写目标；**且只在地址栏仍为空时补写**——路由已经写好、或用户这 80ms 内已经切走，就不要再动。
3. **`core.js` 的 `dshEnsureHash` 已从 `dshChromeAnim()` 里移除**，不要加回来（同上原因，它是第二个写手）。
4. **`switchViewContainer` 的 key 是 `notes` / `notes_overview` / `coins_overview` / `settings_container`**，传错会**新建一个空容器**（页面直接白）。
5. **`#settings` 是合法路由**（router.js L30/L229/L457），别把它当"不可寻址"清掉——我犯过这个错。
6. **`hashchange` 兜底**：`if (location.hash && active) exit()`。地址栏已经不是主页了，就不许再自称主页。
7. **`step()` 有 120ms 防连发**：点击与计时器同时触发会一次跳两张。
8. **回主页必须先收掉"外壳状态"**（用户 2026-12 的空白页就是这条）：点当前 tab 回主页走 `dshHome.enter()`，**不经过** `leaveSettingsToTarget`，`isSettingsMode` / `.settings-mode` / `.sidebar-hidden` / `.special-overview-mode` 会残留。之后从主页点图版时 `getContainerKey()` 仍返回 `settings_container`，概览渲染进隐藏容器 ⇒ 纸币容器空白、侧栏不回来。`home.js` 的 `clearForeignModes()` 在 `enter()` 开头统一收掉，**别删**。
9. **兜底入口函数名别写错**：纸币/硬币是 `enterNotesOrCoinsTab(mode)`（**没有** `enterNotesTab` / `enterCoinsTab`），专题是 `enterSpecialFromTab`（**没有** `enterSpecialTab`），文章容器是 `articles_list` / `articles_reader_<n>`（**不是** `articles_container`）。写错的 `typeof` 判断永远为 false，兜底等于没写。
10. **`applyRoute` 会清空视图容器**（`invalidateRenderedViews`），但**裸概览 `#notes`/`#coins` 与 `#settings` 例外**：这两类容器的内容与 URL 无关，保留它们省掉一次全量重渲染（实测 `#notes` 103ms → ~50ms，主页点图版的动画能立刻开始）。分类/搜索/文章/专题仍然全量作废。判断"落地"必须看容器里有没有内容，不能只看 `display`。主页容器也**不**被清空（保住图片解码，回主页不卡），但也因此不会自动重渲染。
11. **tab 栏收起时它的"占位"必须一起收**（用户 2026-12："遮盖要过一会儿才突然消失"）：tab 栏是 flex 里的普通元素，只做 `transform` 的话它仍占着 ~41px 布局高度，要等 380ms 的 `display:none` 才突然腾出来 ⇒ 内容区在动画结束后跳一下。`home.js` 的 `collapseTabbar()/expandTabbar()` 会量出自然高度、用 `height` 过渡让它和下滑/升起同一条曲线；**不要**把 `.bottom-tabbar` 过渡里的 `height` 删掉，也不要把这两个函数当成多余。
12. **交叉淡出只做"进出主页"**：`switchViewContainer()` 里若离开/目标是 `home`，把正在离开的容器 `position:fixed` 钉在它当前的矩形上淡出 0.26s，新容器照常在下面淡入；300ms 后 `display:none` 并把行内样式还原（`__fadeCss`）。`cancelViewFade()` 处理"淡出中途又切回来"。**别**把这个套到板块之间——大列表淡入很重，而且现有硬切已经够快。`prefers-reduced-motion` 下整段跳过。
13. **淡出只在用户交互后才允许**（`viewFadeArmed`，第一次 `pointerdown`/`mousedown`/`keydown` 置位）：首屏/深链的自动切换如果也淡出，**刷新主页时会先看到默认渲染的纸币列表在下面淡出**（用户 2026-12 的截图：两页叠在一起）。`boot-fade.mjs` 验过：首屏两页同时可见的帧 = 0，用户点击后淡出照常。
14. **点图版要恢复"上次位置"**（用户 2026-12：展开状态、滚动程度等等）：`syncRoute` 每次导航把当前路由写进 `localStorage['dsh:last-route:<mode>']`（`home.js` 的 `remember()`），图版点击先读它当目标路由，没有才落裸概览。三个坑：
    - 落地判定不能只认 `notes_overview`（记忆可能是分类/搜索容器）→ 用 `modeLanded(mode)`；
    - `applyRoute` 的 `revealCopyInCategory()` 会**滚到展开的系列**，把刚恢复的滚动位置覆盖掉 → 记忆路径传 `{ noRevealScroll: true }`；
    - `render` 时 `restoreCategoryScroll()` 设的位置也可能被 reveal 覆盖 → 点击时快照 `categoryScrollMemory`，路由落定后 `restoreSavedScroll()` 再放回去。
15. **tooltip 的 `focusin` 会误弹**（不是主页专属，但排查时撞到）：侧边栏 ☰ 被鼠标点过后一直带着焦点，alt-tab 回来浏览器把焦点还给它时会触发 `focusin`，气泡按**上次鼠标位置**飘在任意处（用户 2026-12 的截图：切窗口后冒出"收起侧边栏"）。`tooltip.js` 已改成 `focusin` 只认 `:focus-visible`（键盘焦点），并在 `window blur` / `visibilitychange(hidden)` 时收起；键盘弹出的气泡改为贴着元素、不跟鼠标跑。
16. **整页空状态垂直居中**（用户 2026-12）：`core.js` 的 `emptyPage(kind, text)` 生成 `.empty-fill`，渲染后调 `fitEmptyFillsSoon(container)`；`fitEmptyFill()` 按"标题栏以下的剩余高度"写 `min-height`，窗口 `resize` 时重算。**只给整页空状态用**（搜索无结果 / 分类为空 / 概览为空 / 专题空 / 文章空）；行内空状态（价格列表、设置页提示、`renderCopiesList`）保持原来的 `.empty-state`，不要包 `.empty-fill`。
17. **主页切板块后 500ms 内吞掉"双击的第二下"**（`guardDoubleClick()`）：主页图版是单击直接换页，手快双击时第二下会落在新页面的卡片上，误开一个分类/文章，还会把那个位置写进"上次位置"。单击（`detail === 1`）不受影响。
18. **分享范围与主页卡片**（用户 2026-12）：
    - 主页分享（无深链）默认 `SHARE_SCOPE_ALL = '*'`（整站）；**空范围仍是"仅主页"的老语义**，两者别混用。`shareScopeMatch('*', …)` 一律放行，令牌/门禁/站内导航都不用再改。
    - 受限分享下，收件人点 tab 回主页时 `home.js` 的 `applyShareAvailability()` 会把范围外的图版/次入口加 `.home-locked`；点击处理器里还有 `shareAllows()` 兜底（键盘/触摸）。
    - **精选轮播和图版背景图都不受限**（陈列内容，用户明确可以给所有人看）：封面优先用 `featured-display.js` 的静态展示数据，所以即使范围外的 data 根本没下载，18 张精选和两块图版也有图有图注。**灰卡保留背景图**：只对图片 `grayscale + brightness`、整卡不降透明度（`.home-plate.home-locked img`），别改回整卡 `opacity:.3`（那样图就看不见了）。
    - 图版恢复"上次位置"时若记忆路由越界，会退回板块概览。
    - `shareRouteAllowed()` 现在对**空范围**也按 scope 判定（以前空 `p` 直接放行），和门禁同一套口径。
19. **图片加载中**（用户 2026-12）：加载完之前 `<img>` 本来是透明的 —— 既没占位也没图。现在 `core.js` 的 `setupImageFadeIn()` 用 `IntersectionObserver`（`rootMargin: 240px`）只给**快进入视口**且未加载完的 `<img>` 挂 `.img-loading`，并在图片旁边插一个独立的 `.img-loader` 层（`img-loading.svg` 当蒙版、`background-color: var(--text-secondary)`）；图片自己全程 `opacity:0`，加载完 loader 淡出、图片用 `imgFadeIn` **animation** 淡入。
    - **不要**把 mask 套在 `<img>` 上：mask 会把图片内容一起露出来，半加载时照片颜色会从古钱里透出来。
    - **不要**用 `<img>` 的 `transition` 做淡入：会覆盖 `.shanhe-list-cell img` 的 `transform` 过渡，hover 放大变硬切。淡入只加在**第一趟**加载（`wasLoading` 门）；缩略图→原图的二次 load 不淡入，不会闪黑。
    - 尺寸：普通图片 `contain`（和缺图占位同一档）；主页轮播/图版与弹窗统一 90px（弹窗窄屏 17vw），加载中和缺图对齐。
    - 动画：外圈 1.2s 变速（上慢下快、弧长随速度）；内圈同速、**旋向相反**，正上方同时出发、正下方同时相遇，长度也随速度伸缩（外圈角长的 0.4 倍）；四字在**环尾离开**后翻色。
    - 不要给全页图片无条件挂（分类页一次 800+ 张，会白烧 CPU）；`layout.css` / `core.js` 已带 `?v=` 版本号，改这些文件时要一起 bump，否则用户会拿旧缓存。


### 4.3 复现与验证（先跑探针，再改代码）

探针都在 `%TEMP%\dsh-probe\`（`node <file>` 直接跑，自带本地静态服务器 + 无头 Chrome）：

| 探针 | 覆盖路径 | 期望 |
|---|---|---|
| `flow.mjs` | 主页 → 图版 → 我的 → 回主页 → 图版 | ⑥ `#notes` + `view-notes_overview` |
| `jump.mjs` | 我的卡片 → 我的 tab → 我的卡片 | ④ `#settings` + `view-settings_container` |
| `setplate.mjs` | 我的 → 封面 → 纸币/硬币图版 | ③ `#notes` / ④ `#coins`，容器正确 |
| `cover2settings.mjs` | 封面 ↔ 我的 来回三轮 | 全部正确 |
| `timing.mjs` | 量"点击 → 容器可见"耗时 | 纸币 ≈ 80ms、我的 ≈ 75–135ms |
| `bar.mjs` | 进度条回缩 | `30 → 25 → 15 → 2` |
| `trail.mjs` | 抓"谁把 #settings 写进地址栏" | 修改后**应为空** |
| `err.mjs` | 主页渲染 + 运行时异常 | `异常: 无`，`plates: 2`，`tabbar` 为隐藏 |
| `matrix.mjs` | 真鼠标：主页 ⇄ 我的/纸币/硬币/专题/文章 共 15 步 | 每步 `✓`（容器可见且非空、侧栏 200、无 settingsMode 残留） |
| `matrix2.mjs` | 深链直开 #settings / #notes、设置页返回、连点 | 全部 `✓` |
| `repro-blank.mjs` | 用户报的空白页路径（真鼠标） | ④ 应为 `view-notes_overview` 非空、侧栏 200 |
| `tabbar.mjs` | 进出主页时 tab 栏高度 / body-row 高度轨迹 | 41 ⇄ 0 平滑过渡，单帧突变 0 次 |
| `fade.mjs` | 主页 ⇄ 纸币 的交叉淡出 | 旧容器 opacity 1→0（fixed 钉住），新容器淡入，300ms 后旧容器 display:none 且样式还原 |
| `boot-fade.mjs` | 刷新落地主页 | 首屏"两页同时可见"的帧 = 0；真实点击后淡出仍生效 |
| `memory.mjs` | 纸币分类 + 展开系列 + 滚动 → 主页 → 图版 | 路由 `#notes/<cat>/s0`、展开系列、scrollTop 全部回来 |
| `memory2.mjs` | 概览滚动往返 / 关闭分类后回概览 / 深链展开 | 全部 `✓`，深链的 reveal 不受影响 |

> `trail.mjs` 是抓"地址栏被谁写脏"的利器：它 hook `history.replaceState/pushState` 并打印调用栈。**遇到"页面跳到不该去的地方"，先跑它。**

---

## 5. 动画系统

| 位置 | 实现 | 时长 |
|---|---|---|
| 内容容器入场 | `.content-enter`（`contentFadeIn`）/ `.content-enter-nav`（`navContentIn`） | `--dur-enter` 0.36s |
| 框架重入（侧栏 / tab 栏） | `core.js` `dshChromeAnim()`：借侧栏自己的"收起→展开"过渡；tab 栏取"落下去→升起来"的反过程 | 侧栏 0.22s、tab 栏 0.34s |
| 主页进出 | 侧栏/搜索条/tab/☰ 通过 `#dsh-home-static` 静态规则收起；离开时 `unlockChrome()` 恢复 | 同上（与站点变量一致） |
| tab 栏占位 | `home.js` 的 `collapseTabbar()/expandTabbar()` 先量自然高度，再让 `height` 与 `transform` 同一条过渡（41px ⇄ 0）；动画完把行内高度交回 `auto` | 0.34s |
| 主页 ⇄ 板块交叉淡出 | `core.js` `fadeOutView()`：把正在离开的视图 `position:fixed` 钉在原位淡出，新视图照常 `.content-enter` 淡入；板块之间不套这层；`prefers-reduced-motion` 下跳过；**只在第一次真实指针/键盘交互之后启用**（首屏/深链的自动切换不淡出） | 0.26s |
| 轮播换图 | `.home-slot` 的 `transform/height/width/opacity` 过渡 | 620ms `cubic-bezier(.22,.61,.36,1)` |
| 进度条 / 自动轮播 | **共用一个 rAF 时钟**：`progMs` 累加器（dt × 速度），写 `transform: scaleX()`；去掉 `setInterval`。悬停只改速度倍率 | 5s 填满 + 320ms 回缩 |
| 减弱动效 | `prefers-reduced-motion` 下关过渡、隐藏进度条、**停自动轮播**（手动 ‹ › 仍可用） | — |

**注意**：
- 主页图片是"缩略图先上屏 → 原图后台换"：`.home-slot img` 必须是 `width/height:100% + object-fit:contain`，尺寸只由画框和宽高比决定；**不要**改回 `max-width/max-height + auto`——320px 缩略图会按自然尺寸显示，换原图时会突然撑大。
- `dshChromeAnim()` 里只允许**一次**强制重排（`void document.body.offsetWidth`）。之前侧栏和 tab 栏各来一次，切板块会顿。
- 主页样式一律用主题变量（`--card-bg` / `--border` / `--text-secondary`），**不要写死 `rgba(255,255,255,…)`**——亮色主题下会几乎看不见（已踩过）。

---

## 6. 轮播的当前口径（用户逐条定的）

| 项 | 值 |
|---|---|
| 数据 | `featured.js` 的 `FEATURED_COPY_IDS`，给几张转几张；**每次渲染随机打乱顺序**（数组中先后无含义）。图片/图注优先取 `featured-display.js` 的静态数据（生成脚本见第 2 节） |
| 形态 | 五格覆盖式：中心 1.0、±1 0.78、±2 0.60；偏移 0.435 / 0.735 倍框宽；明暗 1 / 0.82 / 0.62 |
| 尺寸 | 舞台高 `clamp(220px,32vh,320px)`；画框比 1.31（宽度按舞台高算定值，换图不重排） |
| 节奏 | 5s 自动前进；进度条 5s 填满 → 320ms 回缩 → 切图 |
| ‹ › | 手动切换；**自动前进永远向右**（2026-12 用户：点 ‹ 只是回看一张，不改变自动方向） |
| 点击中心图 | 开大图（**只给正面，不翻面**），期间冻结，关掉后重新计时 |
| 悬停 | 只有鼠标压在**最前面那张图**上才减速到 35%（5s ≈ 14s）；不暂停、不重置，移开继续；侧边图/空白处无影响 |
| 自动轮播开关 / 时长 | 「我的 → 封面轮播」：开关 + 停留时长滑杆 **2.0–10.0 秒**（0.1 秒一档、靠近整秒吸附、也可直接输入一位小数；`localStorage`: `collection-home-carousel` / `collection-home-dwell`）；默认开 / 5s；关掉自动轮播时停留卡**变灰不可操作**、封面停在当前张、进度条隐藏、‹ › 仍可用；系统减弱动效时同样不自动播放 |
| 切标签页 | `visibilitychange` → 暂停；回来重新给满 5s |
| 图注 | 纯拼接，一行不换行 |

★ **窗口缩放**：`resize` 时先给 `.home-stage` 挂 `.no-anim` 再 `layout()`，下一帧摘掉。舞台高度是 vh 的 clamp，不重排的话格子会保持旧像素尺寸（实测 1000×700 时舞台 224、格子仍 320，直接溢出）。

---

## 7. 工作方式约定（重要）

1. **不要跑全量回归**。用户明确说过"你别跑回归了…直接问我效果，你自己跑慢死了"。只跑 `%TEMP%\dsh-probe\` 里与改动相关的 1–2 个探针。
2. **改了就要推**：`git add <paths>` → `git commit -m "…"` → `git push origin main` → 报告 `git rev-parse HEAD`。
3. **不要用 PowerShell 改源码**（`Get-Content`/`Set-Content`/`-replace`、`node -e "…"` 里的中文与引号会被吞坏，本次交接前就因此损坏过文件）。改源码用 `edit` / `write` 工具；需要脚本就用 `write` 写 `.mjs` 再 `node` 跑。
4. 工作区里 `route-report.txt` 常被工具改动，提交前 `git checkout -- route-report.txt`。
5. 用户会直接看效果并给结论，**不要用"我这边通过"当结论**——本次有两处 bug 正是"探针通过、真机失败"（程序化 click 与真鼠标不同）。

---

## 8. 已知未完成（按优先级）

| # | 事项 | 说明 |
|---|---|---|
| ✅ | 12 张原图 16.9MB | 缩略图先上屏、原图后台加载后替换（只换 `src`，画框不变）；缩略图 404 回退原图；大图弹窗仍取原图 |
| ✅ | `prefers-reduced-motion` 未真正停掉自动轮播 | 匹配时 `startTimer()` 直接不启动（进度条 CSS 隐藏），手动 ‹ › 仍可用；系统设置中途改回来会重新计时 |
| ✅ | 悬停减速 | 已按"唯一的 `progMs` 累加器 + rAF"重写：只认中心图，35% 速度，不暂停不重置。`hover.mjs` 验过：悬停 7s 不切、移开 2.5s 续上、侧边图 5s 正常 |
| P2 | 设置页首屏略慢（≈135ms vs 纸币 80ms） | 是渲染量，不是路由等待 |
| P2 | 主页底部仍留一点空白 | 需微调 `.home-wrap` 的 padding |

### 若要做"悬停减速"，正确做法（别再走弯路）

```
1. 只在 rAF 里推进唯一累加器 progMs += (now - tick) * speed；定时器只读不写
2. running 用独立布尔，不要拿 setTimeout/setInterval 的句柄兼作标志（clearInterval 后是 0）
3. 到点由 progMs >= DWELL 判定，切完 progMs = 0 / tick = now
4. 先用 bar.mjs 验三件事：静止 5s 一切 / 悬停变慢但不后退 / 移开继续
```

---

## 9. 一分钟自检清单（接手后第一件事）

```powershell
cd C:\Users\57891\tong-xiangjie.github.io
node collection/tools/tests/../..\  # 不需要
node "$env:TEMP\dsh-probe\err.mjs"       # 主页能渲染、无异常
node "$env:TEMP\dsh-probe\flow.mjs"      # 封面 → 图版 → 我的 → 回封面 → 图版
node "$env:TEMP\dsh-probe\setplate.mjs"  # 我的 → 封面 → 图版（最容易坏的一条）
```

三条都绿再动手；任何一条红，先修它，别叠加新功能。
