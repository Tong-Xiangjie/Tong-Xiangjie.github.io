// ==================== article.js ====================
// 完整重构版：增量渲染 + FLIP 动画，保留高亮
// 修改：子分类压缩、父分类点击行为、列表重建保留滚动

// ==================== 模糊搜索（同义扩展）====================
// 让「央行」「荷花钞」「生肖钞」这类俗称/缩写也能搜到正式名称的文章。
//
// ★ 为什么同义词表是仓库里的静态 json，而不是在浏览器里跑语义模型：
//   实测过 bge-small-zh-v1.5 与 bge-large-zh-v1.5。小模型不具备
//   「央行 = 中国人民银行」这类世界知识 —— cos(央行,中国银行)=0.740 反而
//   高于 cos(央行,中国人民银行)=0.691，排序是**错的**，所以拿它挖出来的
//   扩张词里全是「银行」这种泛词，检索被淹没。
//   大模型知道（0.858 > 0.794），但运行期要下载 312 MB；而且语料同质化严重
//   （435 对随机文章平均相似度 0.648），文档级向量检索排不出正确结果。
//   结论：把同义关系在**构建期**用 LLM 离线算好，写成一张小表；运行期只做
//   「纯词法匹配 + 查表扩展」。零下载、零外部请求、命中原因可解释。
//
// ★ 这一整套状态只作用于文章板块，纸币/硬币的搜索逻辑一个字都没动。

let articleSynonymTable = null;      // { generatedAt, source, terms: { 词: [扩张词…] } }
let articleSynonymPromise = null;    // 加载 Promise（重复调用拿到同一个，避免重复请求）

// ★ 模糊搜索（同义扩展）开关。默认**开**（用户要求：默认为打开）。
//   它现在是「我的 → 文章搜索」里的一个设置项，与「网格直接用原图」「自动预缓存」
//   同类，所以两条约定都向那两项看齐：
//     ① 不进 URL —— URL 只描述"在看什么"（板块/分类/关键词/标全），不描述偏好；
//        明暗、网格画质、预缓存这些设置项同样不在 URL 里。
//     ② 存 localStorage —— 开了之后刷新、重开都还记得。
//   状态只有 localStorage 这一个来源，不再另设全局变量，避免两处打架。
const ARTICLE_FUZZY_KEY = 'collection-article-fuzzy';

// 默认开：只有显式存过 '0'（用户在「我的」里关过）才算关，其余（含从没设置过的 null）都算开。
function articleFuzzyOn() {
  try { return localStorage.getItem(ARTICLE_FUZZY_KEY) !== '0'; } catch (e) { return true; }
}

function setArticleFuzzy(on) {
  try { localStorage.setItem(ARTICLE_FUZZY_KEY, on ? '1' : '0'); } catch (e) {}
}

// 同义扩展最多取多少个：扩张词越多召回越广，但打分噪声也越大。
// 表本身已经由构建期筛过（禁泛词），这里再兜一道，防止极端表把结果冲烂。
const ARTICLE_MAX_EXPANSIONS = 12;

// 同义词表的候选 URL 列表，按优先级排列。
// 带 ?v=<generatedAt> 是为了让构建期重新生成的表立刻生效，不被 CDN/浏览器缓存住。
// 版本号由 workflow 生成的 data/synonyms-version.js 提供；那个文件不存在时
// 自动退化成不带版本号（不影响功能）。
//
// ★ 为什么 file:// 下要多一个绝对线上地址作后备：
//   文章正文走的是 getArticleBasePath() → SITE_BASE + 'notecollection/'，
//   也就是**无论用什么协议打开，正文都从线上取**，file:// 下这恰好让它能正常工作。
//   而同义词表若只有相对路径 'data/synonyms.json'，在 file:// 页面里会被解析成
//   file:///.../data/synonyms.json，浏览器以「origin 为 null」的 CORS 策略拦掉
//   （控制台报 "Access to fetch at 'file:///…' from origin 'null' has been blocked"），
//   于是表加载失败、静默降级成纯词法 —— 表现就是"本地打开时模糊搜索没作用"。
//   所以 file:// 下追加一个 SITE_BASE 的绝对地址作后备，和正文用同一套基址。
//   顺序仍是"相对优先"：若浏览器允许本地文件访问（--allow-file-access-from-files），
//   用的就是**本仓库里最新的表**，而不是线上那份可能还没部署的。
function articleSynonymUrls() {
  const v = (typeof window !== 'undefined' && window.__SYNONYMS_VERSION) ? window.__SYNONYMS_VERSION : '';
  const qs = v ? '?v=' + encodeURIComponent(v) : '';
  const rel = 'data/synonyms.json' + qs;
  const urls = [rel];
  try {
    if (typeof location !== 'undefined' && location.protocol === 'file:' && typeof SITE_BASE === 'string') {
      urls.push(SITE_BASE + 'collection/' + rel);
    }
  } catch (e) { /* SITE_BASE 还没求值就只用相对路径 */ }
  return urls;
}

// 加载同义词表。
// ★ 任何失败都**静默降级**：只留一条 console.warn，绝不抛错、绝不弹窗、
//   绝不让搜索不可用 —— 表没加载出来时下面 getArticleExpansions() 返回空数组，
//   getFilteredArticles() 就退化成纯词法匹配，也就是现在线上的行为。
function loadArticleSynonyms() {
  if (articleSynonymPromise) return articleSynonymPromise;
  articleSynonymPromise = (async () => {
    try {
      // 按 articleSynonymUrls() 的顺序逐个试，第一个成功的就用它。
      const urls = articleSynonymUrls();
      let json = null, lastErr = null;
      for (const url of urls) {
        try {
          const res = await fetch(url, { cache: 'no-cache' });
          if (!res.ok) throw new Error('HTTP ' + res.status);
          json = await res.json();
          break;
        } catch (e) { lastErr = e; }
      }
      if (!json) throw (lastErr || new Error('无法获取同义词表'));
      const terms = (json && json.terms && typeof json.terms === 'object') ? json.terms : null;
      if (!terms) throw new Error('表结构不对（缺少 terms）');
      // ★ 预建索引：完整表有 6000+ 个键，若每次击键都对全部键做 toLowerCase()
      //   会白白产生几千次字符串分配。这里在加载时算一次。
      const entries = Object.keys(terms).map(k => ({ k, kl: k.toLowerCase(), v: terms[k] }));
      const byKey = new Map(entries.map(e => [e.kl, e.v]));
      articleSynonymTable = {
        generatedAt: json.generatedAt || '',
        source: json.source || '',
        terms,
        entries,
        byKey
      };
      articleExpansionsCache.clear();   // 表换了，记忆化结果作废
    } catch (e) {
      console.warn('[article] 同义词表加载失败，模糊搜索退化为纯词法匹配：', e && e.message);
      articleSynonymTable = null;
      articleExpansionsCache.clear();
    }
    return articleSynonymTable;
  })();
  return articleSynonymPromise;
}

// 查表拿扩张词。返回 [] 表示「没有可用扩展」，三种正常情况：
//   ① 模糊开关关着  ② 表没加载成功  ③ 这个查询词不在表里（表只覆盖语料术语）
//
// ★ 查表顺序：**精确命中优先**。
//   完整表有 6000+ 个键，如果按插入顺序边扫边收，搜「中国人民银行」时短的
//   包含键（「人民」「银行」之类）可能先命中、把 12 个额度占满，真正的精确键
//   反而挤不进去。所以先取精确键的扩展，再用包含键补齐。
//
// 包含匹配的两种方向（都要求键 >= 3 字，避免「银行」这种两字常用词一匹配一大片）：
//   · 查询词包含表键：搜「荷花钞价格」也能用上「荷花钞」的扩展
//   · 表键包含查询词：搜「人民银行」也能用上「中国人民银行」的扩展
// 字形重叠是允许的 ——「编号/号码」「储备/中央储备银行」本来就共用汉字，
// 早先加的「排除字形重叠」过滤器是矫枉过正，已废弃。
// ★ 记忆化。下面 ② 那段"包含命中补齐"要遍历整张表（一万多条键），
//   而多关键词分词会对**每个候选子串**各问一次（一次搜索几十次），
//   不缓存的话边打边搜会明显卡顿。表在加载完成/失败时清一次缓存（见 loadArticleSynonyms）。
//   ⚠ 返回的是**共享数组**，调用方只读、不要原地修改（现有调用方都先 filter/map，安全）。
let articleExpansionsCache = new Map();

function getArticleExpansions(keyword) {
  if (!articleFuzzyOn()) return [];
  if (!articleSynonymTable || !articleSynonymTable.terms) return [];
  const kw = (keyword || '').trim().toLowerCase();
  if (!kw) return [];
  const cached = articleExpansionsCache.get(kw);
  if (cached) return cached;

  const out = [];
  const seen = new Set([kw]);
  const pushList = (list) => {
    if (!Array.isArray(list)) return;
    for (const t of list) {
      if (typeof t !== 'string' || !t) continue;
      const tl = t.toLowerCase();
      if (seen.has(tl)) continue;
      seen.add(tl);
      out.push(t);
      if (out.length >= ARTICLE_MAX_EXPANSIONS) return;
    }
  };

  // ① 精确命中（O(1)：加载时已建好小写键 → 扩展 的 Map）
  if (articleSynonymTable.byKey) {
    pushList(articleSynonymTable.byKey.get(kw));
  }

  // ② 包含命中补齐
  //    · 键 >= 3 字：双向包含都认 —— 查询词里含键，或**键里含查询词**。
  //      后者管的是「奥运」借键「奥运会」的扩展拿到「奥林匹克」这类情形。
  //    · 键 == 2 字：只认"是查询词的前缀、且占查询词一半以上"。
  //      2 字键若放任双向包含，「中国人民银行」会被「中国/人民/银行」这类泛词冲垮；
  //      可「生肖钞 → 生肖 → 十二生肖」「荷花钞 → 荷花 → 莲花」这种复合词
  //      又恰恰只有 2 字键才连得上，所以按"前缀 + 占一半以上"放行。
  if (out.length < ARTICLE_MAX_EXPANSIONS) {
    const entries = articleSynonymTable.entries || [];
    for (const e of entries) {
      if (out.length >= ARTICLE_MAX_EXPANSIONS) break;
      if (e.kl === kw) continue;
      if (e.kl.length >= 3) {
        if (kw.includes(e.kl) || e.kl.includes(kw)) pushList(e.v);
      } else if (e.kl.length === 2 && e.kl.length * 2 >= kw.length && kw.startsWith(e.kl)) {
        pushList(e.v);
      }
    }
  }
  articleExpansionsCache.set(kw, out);
  return out;
}

// ★ 由「我的 → 文章搜索」里的那个开关调用（settings.js 的 toggle-card）。
//   不再写 URL：这是偏好而非"在看什么"，切换后同步开关外观并重算当前列表即可。
function toggleArticleFuzzy() {
  const next = !articleFuzzyOn();
  setArticleFuzzy(next);
  if (typeof setSwitchState === 'function') setSwitchState('articleFuzzySwitch', next);
  // 开关在「我的」页面上，点它的时候通常不在文章列表里；万一在，立刻重算一次。
  if (typeof currentMode !== 'undefined' && currentMode === MODE.ARTICLES && articleSearchKeyword) {
    renderArticleList(true);
  }
}

// 文章板块搜索提示文字的**唯一来源**（core.js 的 searchUi 与 preloadAllArticles 都走它）。
// fulltextState: undefined | 'loading' | 'ready'
//
// ★ 为什么不传参时不能一律当成"加载中"（用户报的 bug）：
//   core.js 重建搜索栏时会调 articleSearchTip()，而**它拿不到 preloadAllArticles 里
//   那个局部状态**。旧写法是"不传参 → 走加载中那一支"，于是只要搜索栏被重建一次
//   （切去「我的」页再回来、开关卡片等都会重建），索引明明早就建好了，提示词却又变回
//   「全文还在加载中」，而且**再也不会变** —— 因为 preloadAllArticles 已经跑完，
//   不会再写第二次文案。现在把状态提到模块级，谁重建搜索栏都能拿到正确的那句。
let articleFulltextState = 'idle';   // 'idle' | 'loading' | 'ready'

// 全文索引**现在**是否真的可用。
// ★ 为什么不能只看上面那个标志位（用户报的第二个问题）：
//   标志位是"记"下来的，一旦置成 'ready' 就再也不会自己变回去；
//   而「我的 → 清除文章缓存」会把 articlePlainTextCache 清空 ——
//   此时索引明明没了，提示词却还在说"加载完成"，即"只要成功过一次就无条件说加载好了"。
//   所以这里补一道"缓存真的还在"的检查：
//     · 标志位负责"确实跑完过一次"（容忍个别正文加载失败 —— 那种情况索引仍然可用）
//     · 缓存非空负责"而且还没被清掉"
//   两者都成立才算就绪。这样清缓存之后提示词会自动变回"加载中"，不需要谁记得去改状态。
function articleFulltextReady() {
  if (articleFulltextState !== 'ready') return false;
  if (!articlePlainTextCache || typeof articlePlainTextCache !== 'object') return false;
  return Object.keys(articlePlainTextCache).length > 0;
}

function articleSearchTip(fulltextState) {
  const st = (fulltextState === undefined)
    ? (articleFulltextReady() ? 'ready' : 'loading')
    : fulltextState;
  if (articleSearchMode === 'title') {
    return '现在是按标题找（边打边搜），点“标”字能切到全文索引';
  }
  if (st === 'ready') {
    return '现在是全文索引（边打边搜），点“全”字能切回按标题找 | 全文索引准备好啦，标题和正文都能搜';
  }
  return '现在是全文索引（边打边搜），点“全”字能切回按标题找 | 全文还在加载中，稍等一下下～';
}

// ---------- 文章深链的"稳定键"(slug) ----------
// 用户报的问题（原话）：
//   「现在文章的深链是序号，假如到时分享了某个链接，但是在分享的文章前增加/删除了
//     文章，就会导致错位，有没有解决方法？」
// 确实会错位，而且比"前面增删"更宽：深链里的序号是 collectedArticles 的**全局下标**，
//   而这个数组是按 allDataKeys → data.series[] → varieties[] → readme 的顺序拼出来的，
//   所以**任何位置**（哪怕别的分类、别的数据文件）增删一篇，后面所有文章的下标全部后移。
//   实测推演：在共享出去的第 3 篇前面插一篇，#articles/3 就从《中国银行龙年生肖贺岁钞》
//   变成了《纪念中国银行成立一百周年澳门币》。
//
// 解法：URL 里写稳定键，下标只在内存里用（容器 key articles_reader_<index>、滚动记忆、
//   上一篇/下一篇、翻页全都不动，所以只动路由那一层）。
//   键不由数据提供 —— 每篇文章本来就有一个稳定身份 contentPath（形如 file:readmes/xxx.html），
//   它已经是 articleContentCache / articlePlainTextCache / precache 的键，是站内公认的
//   文章身份，所以**不需要改任何数据**，直接派生成 URL 里能用的短 slug。
//   实测 74 篇里只有 1 例同名（同一个 readme 文件被两个系列引用），所以取"先到先得"：
//   重名时链接指向第一条（内容本来就一样），其余那条仍可从列表点开。
function articleSlugOf(a) {
  let p = String((a && a.contentPath) || '');
  if (p.startsWith('file:')) p = p.substring(5);
  // ★ 跨板块引用（content 写成 note:readmes/x.html）时，正文物理上在另一个板块，
  //   但条目还在当前板块。这里把前缀转成 slug 前缀，避免同一份正文在两边各有一条时
  //   slug 撞车（撞了以后刷新会跳到另一板块那一条）。
  let blockPrefix = '';
  const ref = p.match(/^(notes?|coins?):/i);
  if (ref) {
    blockPrefix = /^note/i.test(ref[1]) ? 'note-' : 'coin-';
    p = p.substring(ref[0].length);
  }
  p = p.split('/').pop() || p;                  // 只取文件名
  p = p.replace(/\.[A-Za-z0-9]+$/, '');         // 去掉扩展名
  p = p.replace(/[^A-Za-z0-9_.-]+/g, '-');      // URL 安全化
  p = p.replace(/^[-.]+|[-.]+$/g, '');          // 掐掉首尾的 -/. （好看，也不容易被误截）
  return blockPrefix + p;
}

// 建 slug → 下标表，并把 slug 挂到每篇文章上（buildRoute 生成深链要用）。
// ★ 单独成函数是为了能用例直接调用它模拟"数据变了"（verify-article-deeplink-stable）。
function buildArticleSlugIndex() {
  articleSlugIndex = {};
  for (let i = 0; i < collectedArticles.length; i++) {
    const slug = articleSlugOf(collectedArticles[i]);
    collectedArticles[i].slug = slug;
    if (slug && articleSlugIndex[slug] === undefined) articleSlugIndex[slug] = i;   // 先到先得
  }
}

// slug → 下标。查不到（文章被删、链接抄错）返回 -1，由调用方决定怎么退化。
function articleIndexOfSlug(slug) {
  const s = String(slug || '');
  if (!s) return -1;
  const i = articleSlugIndex[s];
  return (typeof i === 'number' && i >= 0 && i < collectedArticles.length) ? i : -1;
}

// ★ 下标 → URL 里的"篇"段。**全站只有这一处生成这个段**，三处调用方必须同形：
//     · router.js 的 buildRoute()      —— 写地址栏（分享出去的链接就是它）
//     · gate.js 的 shareRouteOf()      —— 认列表项 onclick="openArticleReader(12)" 的目标路由
//     · 本文件按范围过滤文章时调用的 shareRouteAllowed()
//   为什么必须收口：范围是 hash 的**前缀**，只要有一处拼的是 `12`、另一处是 `a-<slug>`，
//   就会变成"范围里明明有这一篇，收件人却点不动/整页被过滤成 0 篇"——
//   这种事故 2026-08 已经因为文章范围那套逻辑踩过一次（见 shareScopeOf 的注释）。
//   拿不到 slug（数据还没收集）才退回序号：链接仍然能用，只是不抗增删。
function articleRouteSegment(index) {
  const a = (typeof collectedArticles !== 'undefined' && collectedArticles) ? collectedArticles[index] : null;
  if (!a) return String(index);
  const slug = a.slug || articleSlugOf(a);
  return slug ? ('a-' + slug) : String(index);
}

// ---------- 文章元数据：文集 / 分组 / 标签 ----------
// 用户口径（已拍板）：
//   · 文集 column **严格单值**，不允许一稿多投；跨体裁的关联用 tags 表达。
//   · column / group / groupOrder 全部**手工标注**，不从标题里解析 —— 标题里的
//     年份和体裁并不可靠，用户明确表示不信这套自动推断。
//   · group 只影响**列表折叠**，不影响正文：生肖 12 篇仍是 12 份独立文档，
//     列表里先收成一行，点开就地展开。
// ★ 文集（合集）的**唯一维护入口**是 collection/data/article-collections.js：
//   那里用文章文件名当 key，数组顺序就是侧栏顺序与列表顺序，增删合集/文章都只是挪一行。
//   这里的常量只是"没有配置文件时"的兜底（以及 id → 名字 的默认表）。
const ARTICLE_COLUMNS = [
  { id: 'release', name: '发行公告' },
  { id: 'reprint', name: '转载文章' },
  { id: 'catalog', name: '图鉴' },
  { id: 'research', name: '研究文章' },
  { id: 'travel', name: '跟着纸币游中国' },
  { id: 'other', name: '未归类文章' }
];

function articleColumnDefs() {
  const conf = (typeof window !== 'undefined') ? window.ARTICLE_COLLECTIONS : null;
  if (Array.isArray(conf) && conf.length) {
    const out = [];
    for (const c of conf) {
      if (!c || !c.id) continue;
      out.push({ id: String(c.id), name: c.name ? String(c.name) : String(c.id) });
    }
    // ★ 「未归类文章」不用写进配置文件（用户要求）：没出现在任何合集里的文章
    //   自动落到它，所以这里无条件补一项垫底。配置里若自己写了 other，就不重复加。
    if (out.length && !out.some(c => c.id === 'other')) {
      out.push({ id: 'other', name: '未归类文章' });
    }
    if (out.length) return out;
  }
  return ARTICLE_COLUMNS;
}

function articleColumnName(id) {
  for (const c of articleColumnDefs()) if (c.id === id) return c.name;
  return '未归类文章';
}

// 配置文件 → 文件名 → { column, order }。文件里写的是 `readmes/x.html`，
// 匹配时去掉 contentPath 的 `file:` 前缀；只写文件名也认（按 basename 兜底）。
let articleCollectionIndexCache = null;
function articleCollectionIndex() {
  if (articleCollectionIndexCache) return articleCollectionIndexCache;
  const out = {};
  const conf = (typeof window !== 'undefined') ? window.ARTICLE_COLLECTIONS : null;
  if (Array.isArray(conf)) {
    for (const c of conf) {
      if (!c || !c.id || !Array.isArray(c.articles)) continue;
      c.articles.forEach((name, i) => {
        if (typeof name !== 'string' || !name.trim()) return;
        out[name.trim().replace(/^file:/, '')] = { column: String(c.id), order: i };
      });
    }
  }
  articleCollectionIndexCache = out;
  return out;
}

function articleCollectionOf(contentPath) {
  const idx = articleCollectionIndex();
  // 跨板块引用（note:/coin: 前缀）不影响归属：配置里照常写 readmes/x.html。
  const p = String(contentPath || '').replace(/^file:/, '').replace(/^(notes?|coins?):/i, '');
  if (!p) return null;
  if (idx[p]) return idx[p];
  return idx[p.split('/').pop()] || null;
}

// readme 上的可选项 → 文章条目的元数据。全部手写，这里只做**格式兜底**，
// 不做任何"从标题猜"的事情：
//   column      单值，必须是 ARTICLE_COLUMNS 里的 id；没写 / 写错 / 写成数组都归入「未归类文章」
//   tags        多值，跨体裁的关联放这里
//   group       分组名（同时就是折叠行的显示名），同名的条目在列表里折叠成一行
//   groupOrder  组内排序（生肖用年份），没有就保持原顺序
function readArticleMeta(rm) {
  const meta = { column: 'other', columnOrder: NaN, tags: [], group: '', groupOrder: NaN };
  if (!rm || typeof rm !== 'object') return meta;

  let col = rm.column;
  if (Array.isArray(col)) {
    // 一稿多投是明确不允许的：这里不猜"该取哪一个"，只取第一个并留一条警告。
    console.warn('[article] column 只允许单值，已忽略多余的值：', rm.title || rm.content, col);
    col = col[0];
  }
  if (typeof col === 'string' && col.trim()) {
    const t = col.trim();
    if (articleColumnDefs().some(c => c.id === t)) meta.column = t;
    else console.warn('[article] 未知的 column，已归入「未归类文章」：', t, rm.title || rm.content);
  }

  if (Array.isArray(rm.tags)) {
    const seen = new Set();
    for (const t of rm.tags) {
      if (typeof t !== 'string') continue;
      const s = t.trim();
      if (!s || seen.has(s)) continue;
      seen.add(s);
      meta.tags.push(s);
    }
  }

  // 文集视图里的组内排序（手工维护）：不标就落到"默认顺序"（采集顺序）。
  const cOrd = (typeof rm.columnOrder === 'number') ? rm.columnOrder
    : (typeof rm.columnOrder === 'string' && rm.columnOrder.trim() ? Number(rm.columnOrder) : NaN);
  if (Number.isFinite(cOrd)) meta.columnOrder = cOrd;

  if (typeof rm.group === 'string' && rm.group.trim()) meta.group = rm.group.trim();

  const ord = (typeof rm.groupOrder === 'number') ? rm.groupOrder
    : (typeof rm.groupOrder === 'string' && rm.groupOrder.trim() ? Number(rm.groupOrder) : NaN);
  if (Number.isFinite(ord)) meta.groupOrder = ord;

  return meta;
}

// ---------- 归属反查（零数据改动） ----------
// 同一份正文被多个系列/品种引用很常见（冬奥钞冰上 / 雪上共用同一篇发行公告）。
// 采集时顺手记下"这篇正文被谁引用"，列表合并成一条后把这里的内容显示成「所属」。
//   key = contentPath；value = [{ kind:'data'|'series'|'variety', name }]
let articleOwnerIndex = {};

// 正文的**归一化身份**：去掉 file: 和跨板块前缀（note:/coin:）。
// 同一份正文既在纸币板块挂一次、又在硬币板块挂一次时，两边的 contentPath 长得不一样，
// 若按原样比较就会被当成两篇 → 列表里出现两条内容完全一样的文章（用户："重复了"）。
// 取正文/图片仍用各自的 contentPath（前缀决定板块），只有"是不是同一篇"用这个键判断。
function articleContentKey(contentPath) {
  return String(contentPath || '').replace(/^file:/, '').replace(/^(notes?|coins?):/i, '');
}

function articleAddOwner(contentPath, owner) {
  if (!contentPath || !owner || !owner.name) return;
  const key = articleContentKey(contentPath);
  const list = articleOwnerIndex[key] || (articleOwnerIndex[key] = []);
  for (const o of list) {
    if (o.kind === owner.kind && o.name === owner.name) return;   // 同一系列里重复引用只留一条
  }
  list.push(owner);
}

// ---------- 收集文章 ----------
function collectAllArticles() {
  collectedArticles = [];
  articleOwnerIndex = {};
  articleCollectionIndexCache = null;   // 配置可能被手改过，每次重新采集都重读一遍

  for (const dataKey of allDataKeys) {
    const data = window.DATA_MAP && window.DATA_MAP[dataKey];
    if (!data || !data.series) continue;
    collectFromSource(data, dataKey, MODE.NOTES);
  }

  for (const dataKey of coinAllDataKeys) {
    const data = window.COIN_DATA_MAP && window.COIN_DATA_MAP[dataKey];
    if (!data || !data.series) continue;
    collectFromSource(data, dataKey, MODE.COINS);
  }

  // 每条条目都挂上完整的「所属」列表：列表合并重复正文时，另一条的数量/名字仍然完整。
  for (const a of collectedArticles) {
    a.owners = articleOwnerIndex[articleContentKey(a.contentPath)] || [];
  }

  // ★ 顺手把深链要用的稳定键表建出来（见上面 articleSlugOf 的说明）。
  //   放在这里而不是惰性地第一次用到时建：这张表必须与 collectedArticles 同一份数据快照，
  //   分开建迟早会出现"表里有、数组里没有"的错位。
  buildArticleSlugIndex();

  buildArticleCategoryTree();
  buildArticleColumnTree();
}

// ★ 分享模式用：这篇文章"可能属于哪几个分类 id"。
//   为什么不能只看 a.category：子类文章的 category 常常就是**父类 id**（站点自己的兜底
//   判据见下面 1485 行那段 `a.category === current || a.parentCategory === current`），
//   拿它去比"子类范围"必然落空 ⇒ 概览会被清空（实测：概览=0）。所以再按 dataKey 到分类树
//   里查一次真实归属（树的每个节点都有 dataKey），把候选都收集起来，命中任一即保留。
function shareArticleCatIds(a) {
  var ids = [];
  if (!a) return ids;
  if (a.category) ids.push(a.category);
  if (a.parentCategory && ids.indexOf(a.parentCategory) < 0) ids.push(a.parentCategory);
  try {
    // ★ 用 config.js 的**完整** categoryTree 查（分享模式下 articleCategoryTree 会被裁成
    //   只剩共享的那一个分类 ⇒ 查不到子类归属 ⇒ 子类范围会筛出 0 篇，用户实测"为什么是 0 篇"）。
    var t0 = (typeof categoryTree !== "undefined") ? categoryTree : null;
    var t = (t0 && t0.length) ? t0 : ((typeof articleCategoryTree !== "undefined") ? articleCategoryTree : null);
    if (t && a.dataKey) {
      for (var i = 0; i < t.length; i++) {
        var c = t[i];
        if (!c) continue;
        if (c.dataKey && c.dataKey === a.dataKey && ids.indexOf(c.id) < 0) ids.push(c.id);
        if (c.children) {
          for (var j = 0; j < c.children.length; j++) {
            var s = c.children[j];
            if (s && s.dataKey === a.dataKey && ids.indexOf(s.id) < 0) ids.push(s.id);
          }
        }
      }
    }
  } catch (e) { }
  return ids;
}

function collectFromSource(data, dataKey, sourceType) {
  const catInfo = findArticleCategoryInfo(dataKey, sourceType);
  const groupPath = buildGroupPath(sourceType, catInfo);

  // 一条引用 → 一条文章条目，同时把"这篇正文属于谁"登记进反查表。
  // 原来这里是 5 段几乎一样的 push（data.readme / data.readmes / series.readme /
  // series.readmes / variety.readme(s)），加字段时容易漏掉某一段，收成一个入口。
  const addArticle = (rm, ownerKind, ownerName, si, vi, seriesName, varietyName) => {
    if (!rm || !rm.title || !rm.content) return;
    const meta = readArticleMeta(rm);
    // ★ 合集配置文件优先：文件名在配置里出现过，就用配置里的文集与顺序。
    //   配置文件没提这篇 → 退回 readme 上的 column（旧写法仍然有效），
    //   两边都没有 → 「未归类文章」。
    const cfg = articleCollectionOf(rm.content);
    if (cfg) {
      meta.column = cfg.column;
      meta.columnOrder = cfg.order;
    }
    const fullPath = buildFullPath(sourceType, catInfo, seriesName || null, varietyName || null);
    // ★ 跨板块复用同一份正文：content 写 "note:readmes/x.html" / "coin:readmes/x.html"，
    //   条目仍归属当前板块（分类、路径、排序都不变），但正文和图片都去那个板块取 ——
    //   这样同一份公告只存一个物理文件，纸币/硬币两边都能挂（用户的要求）。
    const refMatch = String(rm.content || '').match(/^(notes?|coins?):/i);
    const contentSourceType = refMatch
      ? (/^note/i.test(refMatch[1]) ? MODE.NOTES : MODE.COINS)
      : sourceType;
    // ★ 同一份正文只成一条条目：纸币板块挂一次、硬币板块再挂一次时，
    //   contentPath 前缀不同（file: vs note:），但归一化后是同一个文件 ——
    //   这里只补归属，不再 push 第二条（用户报的"重复了"）。
    const dupKey = articleContentKey(rm.content);
    if (collectedArticles.some(a => articleContentKey(a.contentPath) === dupKey)) {
      articleAddOwner(rm.content, { kind: ownerKind, name: ownerName, path: fullPath });
      return;
    }
    collectedArticles.push({
      title: rm.title,
      contentPath: rm.content,
      category: catInfo.category,
      parentCategory: catInfo.parentCategory,
      dataKey,
      sourceType: contentSourceType,
      fullPath,
      groupPath,
      seriesIndex: si,
      varietyIndex: vi,
      seriesName: seriesName || data.name || '',
      // ★ 文集 / 分组 / 标签：全部来自手工标注（见 readArticleMeta）。
      column: meta.column,
      columnOrder: meta.columnOrder,
      tags: meta.tags,
      group: meta.group,
      groupOrder: meta.groupOrder
    });
    articleAddOwner(rm.content, { kind: ownerKind, name: ownerName, path: fullPath });
  };

  if (data.readme) addArticle(data.readme, 'data', data.name || '', -1, -1, null, null);
  if (data.readmes && Array.isArray(data.readmes)) {
    for (const rm of data.readmes) addArticle(rm, 'data', data.name || '', -1, -1, null, null);
  }

  for (let si = 0; si < data.series.length; si++) {
    const series = data.series[si];
    // 归属名：系列挂在系列名上；品种挂在品种名上（系列名作二级，例如"冰上运动"）。
    const seriesOwner = series.seriesName || data.name || '';

    if (series.readme) addArticle(series.readme, 'series', seriesOwner, si, -1, series.seriesName, null);
    if (series.readmes && Array.isArray(series.readmes)) {
      for (const rm of series.readmes) addArticle(rm, 'series', seriesOwner, si, -1, series.seriesName, null);
    }

    if (series.varieties && series.varieties.length > 0) {
      for (let vi = 0; vi < series.varieties.length; vi++) {
        const variety = series.varieties[vi];
        const varietyOwner = variety.varietyName || seriesOwner;

        if (variety.readme) addArticle(variety.readme, 'variety', varietyOwner, si, vi, series.seriesName, variety.varietyName);
        if (variety.readmes && Array.isArray(variety.readmes)) {
          for (const rm of variety.readmes) addArticle(rm, 'variety', varietyOwner, si, vi, series.seriesName, variety.varietyName);
        }
      }
    }
  }
}

function buildFullPath(sourceType, catInfo, seriesName, varietyName) {
  const top = sourceModeName(sourceType);
  const parts = [top];
  if (catInfo.parentCategory && catInfo.parentCategory !== top && catInfo.parentCategory !== catInfo.category) {
    parts.push(catInfo.parentCategory);
  }
  parts.push(catInfo.category);
  if (seriesName) parts.push(seriesName);
  if (varietyName) parts.push(varietyName);
  return parts;
}

function buildGroupPath(sourceType, catInfo) {
  const top = sourceModeName(sourceType);
  const parts = [top];
  if (catInfo.parentCategory && catInfo.parentCategory !== top && catInfo.parentCategory !== catInfo.category) {
    parts.push(catInfo.parentCategory);
  }
  parts.push(catInfo.category);
  return parts;
}

// ★ 板块中文名与分类树统一从注册表取，不再写 `=== MODE.COINS ? '硬币' : '纸币'`。
//   那种二元写法在出现第三个数据板块时会静默显示错名字。
//   注意：局部变量不叫 modeLabel，避免遮蔽 core.js 里的同名注册表取值函数。
function sourceModeName(sourceType) {
  return (typeof modeLabel === 'function') ? modeLabel(sourceType) : (sourceType || '');
}
function sourceTreeOf(sourceType) {
  const def = (typeof getModeDef === 'function') ? getModeDef(sourceType) : null;
  return (def && typeof def.tree === 'function') ? (def.tree() || null) : null;
}

// 在某一棵树里按 dataKey 找分类信息；找不到返回 null。
// 顶层命中时 parentCategory 用分类自己的名字（保持原行为：顶层分类自成一级）。
function findInTree(tree, dataKey) {
  if (!tree) return null;
  for (const cat of tree) {
    if (cat.dataKey === dataKey) return { category: cat.name, parentCategory: cat.name };
    if (cat.children) {
      for (const sub of cat.children) {
        if (sub.dataKey === dataKey) return { category: sub.name, parentCategory: cat.name };
      }
    }
  }
  return null;
}

function findArticleCategoryInfo(dataKey, sourceType) {
  // 先在来源板块自己的树里找；找不到再退到"另一个数据板块"的树
  // （历史行为：文章里的藏品可能标着纸币的 dataKey 却挂在硬币来源下，反之亦然）。
  const primary = findInTree(sourceTreeOf(sourceType), dataKey);
  if (primary) return primary;

  const otherType = (sourceType === MODE.COINS) ? MODE.NOTES : MODE.COINS;
  const secondary = findInTree(sourceTreeOf(otherType), dataKey);
  if (secondary) return secondary;

  return { category: dataKey, parentCategory: '其他' };
}

function buildArticleCategoryTree() {
  articleCategoryTree = [];
  const notesArticles = collectedArticles.filter(a => a.sourceType === MODE.NOTES);
  const coinsArticles = collectedArticles.filter(a => a.sourceType === MODE.COINS);
  const notesCount = {};
  for (const a of notesArticles) { if (!notesCount[a.dataKey]) notesCount[a.dataKey] = 0; notesCount[a.dataKey]++; }
  const coinsCount = {};
  for (const a of coinsArticles) { if (!coinsCount[a.dataKey]) coinsCount[a.dataKey] = 0; coinsCount[a.dataKey]++; }

  for (const cat of categoryTree) {
    if (cat.children) {
      const children = [];
      let parentTotal = notesCount[cat.dataKey] || 0;
      for (const sub of cat.children) {
        const count = notesCount[sub.dataKey] || 0;
        parentTotal += count;
        if (count > 0) children.push({ id: sub.id, name: sub.name + '（' + count + '篇）', dataKey: sub.dataKey });
      }
      // ★ 父分类自己也能挂文章（如台币上的「台钞图录」）：父级自己的篇数也要算进父级，
      //   并且父级只因子级有文章才出现的话，父级文章就永远看不见 —— 故用 parentTotal 判定。
      //   父级条目带上自己的 dataKey，getFilteredArticles 的父级分支要用它取父级文章；
      //   一个子级文章都没有时退回叶子形态（children: null），由叶子分支按 dataKey 过滤。
      if (children.length > 0 || parentTotal > 0) {
        articleCategoryTree.push({ id: cat.id, name: cat.name + '（' + parentTotal + '篇）', dataKey: cat.dataKey || null, children: children.length > 0 ? children : null });
      }
    } else {
      const count = notesCount[cat.dataKey] || 0;
      if (count > 0) articleCategoryTree.push({ id: cat.id, name: cat.name + '（' + count + '篇）', dataKey: cat.dataKey, children: null });
    }
  }

  // ★ 硬币这边原来只跑顶层（跟 buildPriceFilterCategories 是一模一样的病）：
  //   tree 里作为 children 的流通硬币分类，即使有文章也永远进不了文章分类树。
  //   现在与上面纸币那段同构：有 children 就展开，聚合父级篇数。
  for (const cat of coinCategoryTree) {
    if (cat.children) {
      const children = [];
      let parentTotal = coinsCount[cat.dataKey] || 0;
      for (const sub of cat.children) {
        const count = coinsCount[sub.dataKey] || 0;
        parentTotal += count;
        if (count > 0) children.push({ id: sub.id, name: sub.name + '（' + count + '篇）', dataKey: sub.dataKey });
      }
      // ★ 与纸币那段同构：硬币父分类自己也能挂文章。
      if (children.length > 0 || parentTotal > 0) {
        articleCategoryTree.push({ id: cat.id, name: cat.name + '（' + parentTotal + '篇）', dataKey: cat.dataKey || null, children: children.length > 0 ? children : null });
      }
    } else {
      const count = coinsCount[cat.dataKey] || 0;
      if (count > 0) articleCategoryTree.push({ id: cat.id, name: cat.name + '（' + count + '篇）', dataKey: cat.dataKey, children: null });
    }
  }
}

// ---------- 文集视图 ----------
// 文集是**第二视图**（默认仍是"按板块"）：板块分类树表达"藏品归属"，
// 文集表达"内容体裁"，两个维度正交 —— 塞进同一棵树只会让层级变深、同一条重复出现。
// 文集 id 直接写成 `col-<column>` / `col-<column>-<notes|coins>`，因为它要进 URL
// 的 `c-` 段（router.js 的 buildRoute / gate.js 的分享范围都按这个字符串原样比对），
// 所以只能用它、不能另设一份内存态，否则深链接和分享链接会各自认不出对方。
let articleViewMode = 'board';        // 'board' | 'column'
let articleColumnTree = [];

// 分组折叠的展开态（值 = group 名）。搜索时一律不折叠（见 buildArticleFlatList），
// 所以它只在"浏览态"被读到。
let articleGroupExpanded = new Set();

function buildArticleColumnTree() {
  articleColumnTree = [];
  const seen = new Set();
  const stat = {};                    // columnId → { total, notes, coins }
  for (const a of collectedArticles) {
    if (!a || !a.contentPath) continue;
    if (seen.has(a.contentPath)) continue;   // 同一份正文只算一篇（冬奥钞被冰上/雪上两个系列共用）
    seen.add(a.contentPath);
    const cid = a.column || 'other';
    const st = stat[cid] || (stat[cid] = { total: 0, notes: 0, coins: 0 });
    st.total++;
    if (a.sourceType === MODE.COINS) st.coins++;
    else st.notes++;
  }

  // ★ 文集视图**不给「全部文集」这一项**（用户要求）：不选中任何文集就是"全部"，
  //   列表按文集分组即可，侧栏不需要再多一行。所以这里只列具体文集，
  //   未归类的「未归类文章」照旧排在最后。
  //   不选中的状态用 `col-all` 表示（只存在于 currentArticleCategory 与 URL 里，
  //   不进侧栏），这样 `#articles/c-col-all` 仍能与按板块的 `#articles` 区分开。

  // ★ 文集视图里不再按纸币/硬币做二级筛选（用户要求）：文集是"内容体裁"，
  //   再按板块切一刀既啰嗦也和按板块视图重复。列表顺序改为**手工维护**的顺序
  //   （columnOrder），未归类的落到最后的「未归类文章」并按默认顺序。
  for (const col of articleColumnDefs()) {
    const st = stat[col.id];
    if (!st || !st.total) continue;
    articleColumnTree.push({
      id: 'col-' + col.id,
      name: col.name + '（' + st.total + '篇）',
      dataKey: null,
      children: null
    });
  }
}

// 文集视图里列表的分组键 = 文集名；按板块视图仍然是分类路径。
// 两边共用 buildArticleFlatList，靠这里换口径。
function articleListGroupKey(a) {
  if (articleViewMode === 'column') return articleColumnName((a && a.column) || 'other');
  return (a && a.groupPath) ? a.groupPath.join(' - ') : '未分类';
}

function articleTreeForView() {
  return (articleViewMode === 'column') ? articleColumnTree : articleCategoryTree;
}

// 深链接 / 会话恢复只带 currentArticleCategory 这个字符串，视图模式得从它反推
// （`col-…` = 文集视图，其余 = 板块视图），否则恢复成 `col-release` 时侧栏还在画板块树。
//
// ★ 没带分类的链接（典型是首页封面直接点进某一篇：`#articles/a-xxx`）不能一律当成
//   "按板块" —— 用户当时可能正停在按文集视图里，返回列表却变成按板块。
//   所以这里记住上次选的视图（localStorage），分类段缺失时沿用它；
//   但如果链接**明确带了板块分类**（如 `c-notes-rmb`），那就得按板块，不能自作主张。
const ARTICLE_VIEW_KEY = 'collection-article-view';
function articleViewPref() {
  try { return localStorage.getItem(ARTICLE_VIEW_KEY) === 'column' ? 'column' : 'board'; } catch (e) { return 'board'; }
}
function setArticleViewPref(mode) {
  try { localStorage.setItem(ARTICLE_VIEW_KEY, mode === 'column' ? 'column' : 'board'); } catch (e) { }
}

function syncArticleViewModeFromCategory() {
  const cat = String(currentArticleCategory || '');
  if (/^col-/.test(cat)) { articleViewMode = 'column'; return; }
  if (!cat || cat === 'all') {
    if (articleViewPref() === 'column') {
      articleViewMode = 'column';
      currentArticleCategory = 'col-all';     // 文集视图里"都不选"的状态
      return;
    }
  }
  articleViewMode = 'board';
}

// 两个视图各自记住"上次停在哪个分类/文集"，切走再切回来就还原（用户要求：视图要有记忆）。
// 值都是分类 id：板块视图是 `all` / 某个分类，文集视图是 `col-all`（没选中）/ `col-xxx`。
let articleViewMemory = { board: 'all', column: 'col-all' };

function setArticleViewMode(mode) {
  const next = (mode === 'column') ? 'column' : 'board';
  if (next === articleViewMode) return;
  // 先把"当前视图停在哪儿"记下来，再换成目标视图**上次停的地方**。
  // 不这样做的话，从"文集 · 发行公告"切到板块再切回来，会掉回"全部文集"。
  articleViewMemory[articleViewMode] = currentArticleCategory || articleViewMemory[articleViewMode];
  articleViewMode = next;
  setArticleViewPref(next);       // 记住这次选择：从封面直接点进文章时沿用它
  const remembered = articleViewMemory[next];
  currentArticleCategory = remembered || (next === 'column' ? 'col-all' : 'all');
  articleGroupExpanded.clear();
  if (typeof renderArticleSidebar === 'function') renderArticleSidebar();
  // 列表内容确实变了（两个视图不再是同一份"全部文章"），FLIP 会播删除飞出 + 新增滑入，
  // 视图切换的动画就来自这里 —— 不再靠"两个视图共用一份全部文章"来省掉它。
  renderArticleList(true);
  if (typeof syncRoute === 'function') syncRoute();
}

function getArticleBasePath(sourceType) {
  if (sourceType === MODE.COINS) {
    return SITE_BASE + 'coincollection/';
  }
  return SITE_BASE + 'notecollection/';
}

// ★ 正在进行的预加载（Promise）。存在的理由：
//   原来是 `if (isArticlePreloading) return;` —— 第二次调用**立刻 resolve**，
//   于是 `await preloadAllArticles()` 会在索引其实还没建好时就继续往下走。
//   深链接还原全文搜索时正好踩这个：applyRoute 先启动预热，enterArticlesTab
//   里再 await 一次，拿到的却是"已经在加载中"的立即返回 → 过滤出空列表，
//   用户看到"链接打开了但没有结果"。
//   现在重复调用会拿到**同一个 Promise**，await 它一定等到真正建好。
let articlePreloadPromise = null;

// 等文章列表就绪。
//
// ★ 为什么必须等：collectedArticles 是由数据文件（<script> 加载）汇总出来的，
//   在页面很早期还是空数组。此时直接 map，promises 是**空数组**，这个 IIFE 会
//   "成功"完成并把 isArticlePreloading 置 false；于是下面 finally 里那句
//   "失败也要放掉"的兜底**不会触发**，articlePreloadPromise 就被永久钉死成
//   "索引已建好"，而 articlePlainTextCache 其实是空的 —— 正文索引再也建不起来。
//   实测踩到的路径：① 深链接直接进全文搜索；② 切到全文模式后刷新页面（模式会被
//   记住，恢复时立刻触发预热）。表现是全文搜索只剩标题命中，正文里的词搜不到。
function waitForArticleList(timeoutMs) {
  const ready = () => (typeof collectedArticles !== 'undefined' && collectedArticles.length > 0);
  if (ready()) return Promise.resolve(true);
  return new Promise(resolve => {
    const t0 = Date.now();
    (function tick() {
      if (ready()) return resolve(true);
      if (Date.now() - t0 >= timeoutMs) return resolve(false);   // 站点真的没有文章时不至于卡死
      setTimeout(tick, 50);
    })();
  });
}

async function preloadAllArticles() {
  if (articlePreloadPromise) return articlePreloadPromise;
  articlePreloadPromise = (async () => {
    articleFulltextState = 'loading';
    const tip = document.getElementById('searchTip');
    if (tip) tip.textContent = articleSearchTip('loading');
    // ★ 文章列表还没收集过就先收集。
    //   为什么会出现"还没收集"：collectAllArticles() 全仓库只有一个调用点，在
    //   tab-switcher.js 的 enterArticlesTab() 里；而 router.applyRoute() 的顺序是
    //   「先 await preloadAllArticles()，再 await enterArticlesTab()」——
    //   预热跑在收集**之前**，collectedArticles 还是空数组，map 出来是空的。
    //   深链接直进全文搜索、以及切到全文后刷新页面（模式被记住）都会踩到，
    //   表现是正文索引永远建不起来、全文搜索只剩标题命中。
    if (typeof collectedArticles !== 'undefined' && collectedArticles.length === 0
        && typeof collectAllArticles === 'function') {
      collectAllArticles();
    }
    // 兜底：万一数据还没到（理论上 applyInitialRoute 在 loadAllData 之后，
    // 不该发生），短暂等一下，不要用空数组去建索引。
    await waitForArticleList(3000);
    const promises = collectedArticles.map(article => preloadArticle(article));
    await Promise.allSettled(promises);
    // ★ 状态先落地，再写文案；而且**重新取一次** tip 元素 ——
    //   建索引这段时间里用户可能切过板块，「我的」页返回都会重建搜索栏，
    //   上面抓到的那个 tip 节点可能已经脱离文档，写它等于白写。
    articleFulltextState = 'ready';
    const tipNow = document.getElementById('searchTip');
    if (tipNow) tipNow.textContent = articleSearchTip('ready');
    isArticlePreloading = false;
    // ★ 索引建好后必须重渲染一次。首次渲染可能发生在索引就绪之前（那时只有标题
    //   命中），不补这一次，深链接进来的用户会一直停在"空列表 / 结果不全"的界面上，
    //   而 articleResultMeta 却已经是新数字。renderArticleList 不会反过来调用
    //   preloadAllArticles，所以这里不会形成循环。
    if (typeof renderArticleList === 'function' && articleSearchKeyword
        && articleSearchMode === 'fulltext'
        && typeof currentArticleView !== 'undefined' && currentArticleView === VIEW.LIST) {
      renderArticleList(true);
    }
  })();
  isArticlePreloading = true;
  try {
    return await articlePreloadPromise;
  } finally {
    // 失败也要放掉，否则一次网络抖动会让全文搜索永久失效
    if (isArticlePreloading) { isArticlePreloading = false; articlePreloadPromise = null; }
    // ★ 再兜一道：一篇正文都没索引到，说明这次是在数据就绪前跑的（或者整批网络失败）。
    //   上一条 `if (isArticlePreloading)` 在这种情况下判断为 false（IIFE 成功完成时
    //   已经把标志置 false），所以单靠它拦不住"空索引被记成已建好"。
    if (articlePreloadPromise && Object.keys(articlePlainTextCache).length === 0) {
      articlePreloadPromise = null;
    }
  }
}

async function preloadArticle(article) {
  if (articleContentCache[article.contentPath]) return;
  let filePath = article.contentPath;
  if (filePath.startsWith('file:')) filePath = filePath.substring(5);
  // ★ 跨板块引用：content 可能是 "note:readmes/x.html"，前缀只决定去哪个板块取
  //   （article.sourceType 已改成对应板块），拼 URL 时必须剥掉，否则 404。
  filePath = filePath.replace(/^(notes?|coins?):/i, '');
  try {
    const basePath = getArticleBasePath(article.sourceType);
    const response = await fetch(basePath + filePath);
    if (!response.ok) throw new Error('加载失败');
    const html = await response.text();
    articleContentCache[article.contentPath] = html;
    articlePlainTextCache[article.contentPath] = stripHtml(html);
  } catch (e) {}
}

function stripHtml(html) {
  if (!html) return '';
  let text = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
  text = text.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
  text = text.replace(/<[^>]+>/g, '');
  text = text.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  text = text.replace(/\s+/g, ' ').trim();
  return text;
}

// ★ 收口写 URL：搜索模式是深链接的一部分（sm-title / sm-fulltext），
//   切模式后地址栏必须跟着变 —— 否则分享出去的链接还带着旧的模式，
//   而"标/全"下同一个词的结果集完全不同。
function toggleArticleSearchMode() {
  try {
    toggleArticleSearchModeInner();
  } finally {
    if (typeof syncRoute === 'function') syncRoute();
  }
}

function toggleArticleSearchModeInner() {
  if (articleSearchMode === 'title') {
    articleSearchMode = 'fulltext';
    const input = document.getElementById('searchInput');
    if (input) { input.removeEventListener('input', onSearchInput); input.addEventListener('input', onSearchInput); }
    preloadAllArticles().then(() => { if (articleSearchKeyword) renderArticleList(true); });
  } else {
    articleSearchMode = 'title';
    if (articleSearchKeyword) renderArticleList(true);
  }
  updateSearchUIForMode();
}

// ========== 文章侧边栏 ==========
function renderArticleSidebar() {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return;
  // 视图模式先按当前分类反推一次：深链接 / 会话恢复只带分类字符串，
  // 不反推的话恢复成 `col-release` 时侧栏还在画板块树，那一条永远高亮不上。
  syncArticleViewModeFromCategory();
  let html = '';
  for (const cat of articleTreeForView()) {
    const hasChildren = cat.children && cat.children.length > 0;
    const isActive = cat.id === currentArticleCategory || (hasChildren && cat.children.some(sub => sub.id === currentArticleCategory));
    const isExpanded = (isActive && hasChildren) || (hasChildren && cat.children.some(sub => sub.id === currentArticleCategory));
    html += `<div class="sidebar-item ${isActive ? 'active' : ''}" onclick="onArticleSidebarClick('${cat.id}')">`;
    html += `<span>${cat.name}</span>`;
    if (hasChildren) html += `<span class="expand-icon ${isExpanded ? 'expanded' : ''}">▸</span>`;
    html += `</div>`;
    if (hasChildren) {
      html += `<div class="sidebar-children ${isExpanded ? 'open' : ''}">`;
      for (const sub of cat.children) {
        const subActive = currentArticleCategory === sub.id;
        // ★ 关键修改：用 .child-text 包裹子项文字，支持压缩
        html += `<div class="sidebar-child ${subActive ? 'active' : ''}" onclick="onArticleSidebarClick('${sub.id}'); event.stopPropagation();"><span class="child-text">${sub.name}</span></div>`;
      }
      html += `</div>`;
    }
  }
  sidebar.innerHTML = '<div class="sidebar-inner">' + html + '</div>';
  // ★ 入场动画：与纸币/硬币/专题共用同一套（见 sidebar.js 的 replaySidebarEnter）。
  //   容器每次都是新建的，动画自动从头播。
  if (typeof replaySidebarEnter === 'function') {
    replaySidebarEnter(sidebar);
  }
  // ★ 展开/收起要带动画：和纸币/硬币/专题走同一套差分逻辑
  //   （见 sidebar.js 的 syncSidebarAccordion）。不调用的话，文章侧边栏因为
  //   每次整体重建 innerHTML、新面板一出现就带着 .open，切换分类是硬切没有过渡。
  //   这里的面板没有 id 也没关系 —— 那边按 .sidebar-item 的相邻兄弟推导。
  if (typeof syncSidebarAccordion === 'function') {
    syncSidebarAccordion();
  }
  if (typeof fitSidebarLabels === 'function') {
    fitSidebarLabels();
  }
}

// ★ 修正：父分类点击行为同纸币/硬币
// ★ try/finally 统一收口写 URL（本函数有 6 个提前 return 分支）。
//   之前这里**没有** syncRoute()，所以点文章侧边栏的分类/子分类完全不改地址栏，
//   深链接"不灵敏"的观感就来自这里（加上 openArticleReader 也漏了）。
function onArticleSidebarClick(categoryId) {
  try {
    onArticleSidebarClickInner(categoryId);
  } finally {
    if (typeof syncRoute === 'function') syncRoute();
  }
}

function onArticleSidebarClickInner(categoryId) {
  // 判断点击的是父分类还是子分类
  let isParent = false;
  let parentId = null;
  let targetCat = null;

  for (const cat of articleTreeForView()) {
    if (cat.id === categoryId) {
      isParent = true;
      targetCat = cat;
      break;
    }
    if (cat.children) {
      for (const sub of cat.children) {
        if (sub.id === categoryId) {
          isParent = false;
          parentId = cat.id;
          targetCat = sub;
          break;
        }
      }
      if (targetCat) break;
    }
  }

  if (!targetCat) return;

  // 点击的是子分类
  if (!isParent) {
    if (currentArticleCategory === categoryId) {
      // 已选中子分类 → 取消选中，回到父分类
      currentArticleCategory = parentId;
      renderArticleList(false); // 位置由该分类自己的滚动记忆决定（首次进入自然是 0）
      renderArticleSidebar();
      return;
    }
    // 未选中 → 选中该子分类
    currentArticleCategory = categoryId;
    renderArticleList(false); // 位置由该分类自己的滚动记忆决定（首次进入自然是 0）
    renderArticleSidebar();
    return;
  }

  // 点击的是父分类
  const parentCat = targetCat;

  // ★ 文集视图：点某个文集 = 只看它；再点一次 = 取消选中，回到"全部文集"
  //   （按文集分组的那一屏）。和板块视图的父项切换是同一套手感。
  if (articleViewMode === 'column') {
    if (parentCat.id === 'col-all') currentArticleCategory = 'col-all';
    else if (currentArticleCategory === parentCat.id) currentArticleCategory = 'col-all';
    else currentArticleCategory = parentCat.id;
    renderArticleList(false);
    renderArticleSidebar();
    return;
  }

  // 如果当前选中了这个父分类下的某个子分类 → 关闭父分类，显示全部文章
  if (parentCat.children && parentCat.children.some(sub => sub.id === currentArticleCategory)) {
    currentArticleCategory = 'all';
    renderArticleList(false); // 位置由该分类自己的滚动记忆决定（首次进入自然是 0）
    renderArticleSidebar();
    return;
  }

  // 如果当前选中的就是这个父分类 → 切换到全部文章
  if (currentArticleCategory === parentCat.id) {
    currentArticleCategory = 'all';
    renderArticleList(false); // 位置由该分类自己的滚动记忆决定（首次进入自然是 0）
    renderArticleSidebar();
    return;
  }

  // 否则进入该父分类
  currentArticleCategory = parentCat.id;
  renderArticleList(false); // 位置由该分类自己的滚动记忆决定（首次进入自然是 0）
  renderArticleSidebar();
}

// ========== 增量渲染辅助函数 ==========

function ensureArticleStaticHeader(container) {
  let header = container.querySelector('.article-static-header');
  if (!header) {
    header = document.createElement('div');
    header.className = 'article-static-header';
    header.style.cssText = `
      position: sticky;
      top: 0;
      z-index: 10;
      background: var(--bg);
      padding: 2px 0 4px 0;
      margin: 0 0 10px 0;
      border-bottom: 1px solid var(--border);
      box-shadow: 0 1px 4px rgba(0,0,0,0.04);
    `;
    header.innerHTML = `
      <div class="overview-header" style="margin:0; padding:0;">
        <div style="display:flex; align-items:center; gap:10px;">
          <h2 style="margin:0; font-size:1.1rem;">文章</h2>
          ${articleViewSwitchHtml()}
        </div>
        <p id="articleResultMeta" style="margin:2px 0 0 0; font-size:0.8rem;">共0篇</p>
      </div>
    `;
    container.prepend(header);
  }
  syncArticleViewSwitch(header);
  return header;
}

// 视图切换：按板块（默认）/ 按文集。
// 两个视图是**正交**的两套分类，所以放在标题右边做成一个分段控件（跟「我的」里
// 那套 .segmented 同一个外观/滑块），而不是在侧栏里换一棵树 —— 侧栏只画当前视图的树。
function articleViewSwitchHtml() {
  const btn = (mode, label) =>
    `<button type="button" class="seg-btn" data-value="${mode}" role="radio"
       onclick="setArticleViewMode('${mode}')">${label}</button>`;
  return `<div class="segmented seg-no-anim article-view-switch" id="articleViewSeg" role="radiogroup" aria-label="文章视图">
    <span class="seg-pill" aria-hidden="true"></span>
    ${btn('board', '按板块')}${btn('column', '按文集')}
  </div>`;
}

// 切换后同步按钮的选中态并让滑块滑到新位置（复用 settings.js 的 layoutSegmented：
// 几何从按钮上量，不写死宽度）。列表每次重渲染都会调到这里，所以"没换视图"时不播动画。
function syncArticleViewSwitch(header) {
  const box = (header || document).querySelector('.article-view-switch');
  if (!box) return;
  let changed = false;
  box.querySelectorAll('.seg-btn').forEach(function (b) {
    const on = b.getAttribute('data-value') === articleViewMode;
    if (b.classList.contains('active') !== on) changed = true;
    b.classList.toggle('active', on);
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  });
  if (typeof layoutSegmented === 'function') {
    layoutSegmented(box, changed && !box.classList.contains('seg-no-anim'));
  }
}

function updateArticleMeta(count) {
  const meta = document.getElementById('articleResultMeta');
  if (meta) {
    meta.textContent = `共${count}篇`;
  }
}

function ensureArticleDynamicWrapper(container) {
  let wrapper = container.querySelector('.article-dynamic-wrapper');
  if (!wrapper) {
    wrapper = document.createElement('div');
    wrapper.className = 'article-dynamic-wrapper';
    wrapper.style.cssText = 'position: relative; width: 100%; height: auto; max-height: none; overflow: visible;';
    container.appendChild(wrapper);
  }
  return wrapper;
}

// ========== 相关性打分（只在模糊开启时使用） ==========
// ★ 用户要求：「模糊搜索下，请仅按照相关性排序……也不要求按照默认顺序，只按照相关性。」
//   所以模糊开时列表是**单一列表、纯相关性顺序** —— 不分「精确匹配 / 同义扩展命中」，
//   也不按分类分组（分类分组会把相关性顺序打断）。
//   打分**只决定顺序**，不决定"是否命中"：命中与否仍由词表扩展决定，
//   不在这里引入新的召回（宁可召回宽一点，让排序把不相关的压下去）。
//   权重取法：
//     · 查询词本身命中 ≫ 同义扩展命中（10 : 1）
//     · 标题命中 > 正文命中（×3）—— 标题里的词才是这篇的主题
//     · 词越长越特异（× 词长）—— 「中国银行成立一百周年」比「钞」有信息量得多
//     · 出现次数越多越相关（1 + log2(1+tf)）—— 用 log 压一下，避免长文靠堆词刷分
const ARTICLE_QUERY_WEIGHT = 10;

function countOccurrences(hay, needle) {
  if (!hay || !needle) return 0;
  let n = 0, i = 0;
  for (;;) {
    const p = hay.indexOf(needle, i);
    if (p < 0) return n;
    n++;
    i = p + needle.length;
  }
}

function articleRelevanceScore(title, body, kw, expansions) {
  const tfWeight = (n) => 1 + Math.log2(1 + n);
  let score = 0;

  const titleTf = countOccurrences(title, kw);
  const bodyTf = countOccurrences(body, kw);
  if (titleTf) score += ARTICLE_QUERY_WEIGHT * 3 * kw.length * tfWeight(titleTf);
  else if (bodyTf) score += ARTICLE_QUERY_WEIGHT * kw.length * tfWeight(bodyTf);

  const hits = [];
  let hitInTitle = false;
  for (const t of expansions) {
    const tl = t.toLowerCase();
    const a = countOccurrences(title, tl);
    const b = countOccurrences(body, tl);
    if (!a && !b) continue;
    hits.push(t);
    if (a) hitInTitle = true;
    score += (a ? 3 : 1) * tl.length * tfWeight(a + b);
  }
  return { score, hits, hitInTitle };
}

// ========== 多关键词：无空格分词 + 兜底阶梯 ==========
// ★ 用户要求：「尽量不要空格就能搜，例如输入澳门荷花也可以搜出来」，
//   并且「输入澳门荷花666 也要能搜出来，因为 666 是无关的」。
//
// 核心设计（**零新增数据文件**，词表就是语料本身）：
//   一个候选词能不能成立，就看它在当前范围（标题/全文）里命中几篇 —— df。
//   候选词只有两类：
//     · 汉字子串，2..8 字
//     · **完整的非汉字连续段**（"2002" 整段算一个候选，不允许切成 "20"+"02"）
//       这一条是修掉"数字被乱切"的关键。
//   然后用 DP 在查询串上选一条"最像人话"的切分：长度权重压倒性优先
//   （偏好少而长的词），df 做微调，切不动的字符直接忽略。
//
// ★★ 最重要的性质：整条逻辑**只在整串搜索 0 条时才介入**（见 getFilteredArticles）。
//    所以现在能用的搜索一次都不会被碰到 —— 功能只可能"多搜出来"，不可能变差。
const ARTICLE_SEG_MAX_HAN = 8;      // 候选汉字词最长字数
const ARTICLE_SEG_SKIP = 0.6;       // 忽略一个字符的代价
const ARTICLE_SEG_LEN_W = 10;       // 长度权重（压倒性优先：偏好"少而长"的词）
const ARTICLE_SEG_DF_W = 0.5;       // 语料支撑权重（微调）
const ARTICLE_SEG_MIN_NONHAN = 2;   // 非汉字连续段至少这么长才算候选

function articleIsHanChar(c) {
  return /[\u4e00-\u9fa5]/.test(c);
}

// 这个词在语料里"算不算命中" —— 与搜索口径一致：字面命中，或（模糊开时）同义扩展命中。
// hay 是预先把 title/body 转小写的数组（避免每个候选词都对整篇正文重复 toLowerCase）。
function articleTermHitsHay(h, kwLower, expsLower) {
  if (h.title.includes(kwLower) || h.body.includes(kwLower)) return true;
  for (const e of expsLower) {
    if (h.title.includes(e) || h.body.includes(e)) return true;
  }
  return false;
}

// 把查询串切成"能在语料里命中的词"。返回 [{ t, w, han }]。
function articleSegmentQuery(q, hay) {
  const n = q.length;
  if (!n) return [];

  const dfCache = new Map();
  const dfOf = (t) => {
    const k = t.toLowerCase();
    if (dfCache.has(k)) return dfCache.get(k);
    const exps = getArticleExpansions(t).map(e => e.toLowerCase()).filter(e => e !== k);
    let count = 0;
    for (const h of hay) if (articleTermHitsHay(h, k, exps)) count++;
    dfCache.set(k, count);
    return count;
  };
  const weightOf = (t, df) => ARTICLE_SEG_LEN_W * (t.length - 1) + ARTICLE_SEG_DF_W * Math.log2(1 + df);

  // 位置 i 能取到的候选词
  const candidatesAt = (i) => {
    const out = [];
    if (articleIsHanChar(q[i])) {
      for (let len = 2; len <= ARTICLE_SEG_MAX_HAN && i + len <= n; len++) {
        const t = q.slice(i, i + len);
        if (![...t].every(articleIsHanChar)) break;   // 汉字词不跨到非汉字
        const df = dfOf(t);
        if (df > 0) out.push({ t, df, han: true });
      }
    } else {
      // ★ 非汉字：只允许在**一段连续非汉字的开头**取候选，而且整段算一个词。
      //   两条都是必须的：
      //     · 整段算一个词 → "2002" 不会被切成 "20"+"02"
      //     · 只从段首起头 → "澳门荷花666" 不会在中间起出 "66" 这种半截词
      //       （否则 "66" 会混进词表，万一某篇正好同时含澳门/荷花/66，
      //         第 ① 步就会只返回那一篇，反而把结果收窄了）
      if (i > 0 && !articleIsHanChar(q[i - 1])) return out;
      let len = 0;
      while (i + len < n && !articleIsHanChar(q[i + len])) len++;
      if (len >= ARTICLE_SEG_MIN_NONHAN) {
        const t = q.slice(i, i + len);
        const df = dfOf(t);
        if (df > 0) out.push({ t, df, han: false });
      }
    }
    return out;
  };

  const best = new Array(n + 1).fill(null);
  best[0] = { score: 0, terms: [] };
  for (let i = 0; i < n; i++) {
    const cur = best[i];
    if (!cur) continue;
    // ① 忽略一个字符（匹配不到的部分，比如 666 这种尾巴）
    const skip = { score: cur.score - ARTICLE_SEG_SKIP, terms: cur.terms };
    if (!best[i + 1] || skip.score > best[i + 1].score) best[i + 1] = skip;
    // ② 取一个候选词
    for (const c of candidatesAt(i)) {
      const w = weightOf(c.t, c.df);
      const cand = { score: cur.score + w, terms: cur.terms.concat([{ t: c.t, w, han: c.han }]) };
      const at = i + c.t.length;
      if (!best[at] || cand.score > best[at].score) best[at] = cand;
    }
  }
  const r = best[n];
  if (!r) return [];
  // 同一个词被切出两次时只留一个
  const seen = new Set(), out = [];
  for (const x of r.terms) {
    const k = x.t.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(x);
  }
  return out;
}

// 用一组词去搜。requireAll=true 是 AND（每个词都要命中），false 是 OR。
// ★ terms 长度为 1 时，行为与改动前的整串搜索**逐字节一致**：
//   matchType / matchedTerms / matchedField / score 的取法全部照旧，
//   排序里多出来的 covered 在单词时恒为 1，不影响顺序。
function articleSearchWithTerms(articles, terms, useBody, ranked, requireAll) {
  const prepared = terms.map(t => {
    const kw = t.toLowerCase();
    return { kw, exps: getArticleExpansions(t).filter(e => e.toLowerCase() !== kw) };
  });

  const out = [];
  for (const a of articles) {
    const title = (a.title || '').toLowerCase();
    const body = useBody ? (articlePlainTextCache[a.contentPath] || '').toLowerCase() : '';

    let score = 0, covered = 0, hitInTitle = false, literalAny = false, literalInTitle = false;
    const hits = [];
    // ★ 高亮用：每个真正命中的词，连同"是精准命中还是同义命中"一起记下来，
    //   这样"澳门荷花666"这种查询也能把「澳门」「荷花」按精准色高亮出来。
    const hl = [];

    for (const p of prepared) {
      const litT = title.includes(p.kw);
      const litB = useBody && body.includes(p.kw);
      const r = articleRelevanceScore(title, body, p.kw, p.exps);
      if (!litT && !litB && !r.hits.length) continue;

      covered++;
      score += r.score;
      if (litT || litB) {
        literalAny = true;
        if (litT) literalInTitle = true;
        hl.push({ t: p.kw, exact: true });
      } else {
        for (const h of r.hits) hl.push({ t: h, exact: false });
      }
      if (litT || r.hitInTitle) hitInTitle = true;
      for (const h of r.hits) hits.push(h);
    }

    if (!covered) continue;
    if (requireAll && covered < prepared.length) continue;

    const isLiteral = literalAny;
    out.push({
      article: a,
      matchType: isLiteral ? 'literal' : 'expanded',
      matchedTerms: isLiteral ? [] : [...new Set(hits)],
      matchedField: isLiteral ? (literalInTitle ? 'title' : 'body') : (hitInTitle ? 'title' : 'body'),
      score: ranked ? score : undefined,
      covered,
      highlightTerms: hl
    });
  }

  // 模糊开：**只按相关性**排。多词时先按"命中了几个词"（覆盖率），再按相关性；
  // 分数并列时用命中词数、再退到默认顺序 —— 只是为了结果稳定可复现。
  if (ranked) {
    out.sort((x, y) => (y.covered - x.covered)
      || (y.score - x.score)
      || (y.matchedTerms.length - x.matchedTerms.length)
      || (collectedArticles.indexOf(x.article) - collectedArticles.indexOf(y.article)));
  }

  return out;
}

// ★ 兜底阶梯。**只在整串搜索 0 条时**才走这里。
//   每一步都先试更精确的，所以结果只可能变好：
//     ① 全部词 AND                → 最精确（"澳门荷花" → 澳门 AND 荷花）
//     ② 丢掉全部非汉字词再 AND     → ★ "澳门荷花666" / "生肖钞999" 的尾巴在这里被丢掉
//     ③ 按权重从低到高逐个丢汉字词再 AND
//     ④ 都不行 → OR 全部词（覆盖率 + 相关性排序）
function articleSegmentedSearch(articles, useBody, ranked) {
  const q = (articleSearchKeyword || '').trim();
  if (!q) return null;

  // 预算一次小写正文，供 df 计算复用（否则每个候选词都要对整篇正文 toLowerCase）
  const hay = articles.map(a => ({
    title: (a.title || '').toLowerCase(),
    body: useBody ? (articlePlainTextCache[a.contentPath] || '').toLowerCase() : ''
  }));

  const seg = articleSegmentQuery(q, hay);
  if (!seg.length) return null;

  const and = (list) => articleSearchWithTerms(articles, list.map(x => x.t), useBody, ranked, true);

  // ① 全部词 AND
  let r = and(seg);
  if (r.length) return r;

  const han = seg.filter(x => x.han);
  const nonHan = seg.filter(x => !x.han);

  // ② 丢掉全部非汉字词再 AND
  if (nonHan.length && han.length) {
    r = and(han);
    if (r.length) return r;
  }

  // ③ 按权重从低到高逐个丢词再 AND（丢到只剩一个为止）
  const cur = (han.length ? han : seg).slice();
  while (cur.length > 1) {
    let low = 0;
    for (let i = 1; i < cur.length; i++) if (cur[i].w < cur[low].w) low = i;
    cur.splice(low, 1);
    r = and(cur);
    if (r.length) return r;
  }

  // ④ 兜底：OR 全部词
  return articleSearchWithTerms(articles, seg.map(x => x.t), useBody, ranked, false);
}

// entries: getFilteredArticles() 返回的条目数组。
// ★ 模糊开（条目带 score）→ **单一列表，只按相关性排序**，不分组。
// ★ 模糊关（条目不谈 score）→ 与改动前**完全一样**：按分类分组、保持默认顺序，
//   所以关掉模糊时观感与原来逐像素一致。
function buildArticleFlatList(entries, keyword) {
  const flatList = [];

  if (entries.length && entries.every(e => typeof e.score === 'number')) {
    for (const e of entries) {
      flatList.push({
        // ★ 键仍是 article|<序号>，与改动前一致 —— FLIP 的复用/位移动画不受影响。
        key: `article|${collectedArticles.indexOf(e.article)}`,
        type: 'item',
        data: {
          article: e.article,
          keyword,
          matchType: e.matchType,
          matchedTerms: e.matchedTerms,
          matchedField: e.matchedField,
          // ★ 每个真正命中的词 + "精准还是同义"，供标题/摘要高亮按词上色。
          //   多关键词（分词兜底）时它和 keyword 不是一个东西，所以必须单独传。
          highlightTerms: e.highlightTerms
        }
      });
    }
    return flatList;
  }

  const groupMap = new Map();
  for (const e of entries) {
    const key = articleListGroupKey(e.article);
    if (!groupMap.has(key)) groupMap.set(key, []);
    groupMap.get(key).push(e);
  }

  // ★ 组的顺序：文集视图按 ARTICLE_COLUMNS 的定义顺序（发行公告 → 转载 → … →
  //   未归类文章垫底），也就是"手工维护"的那套；板块视图保持数据里出现的顺序。
  //   ★ 组内顺序：文集视图按 columnOrder（手工排序字段，没标的保持默认顺序），
  //   板块视图不动 —— 用户明确要求"未分类除外就按照默认的来"。
  let groupNames = Array.from(groupMap.keys());
  if (articleViewMode === 'column') {
    const order = articleColumnDefs().map(c => c.name);
    const rank = (n) => { const i = order.indexOf(n); return i < 0 ? order.length : i; };
    groupNames = groupNames.sort((x, y) => rank(x) - rank(y));
    for (const n of groupNames) {
      groupMap.get(n).sort((a, b) => {
        const x = a.article.columnOrder, y = b.article.columnOrder;
        const nx = (typeof x === 'number' && isFinite(x)) ? x : Infinity;
        const ny = (typeof y === 'number' && isFinite(y)) ? y : Infinity;
        return nx === ny ? 0 : nx - ny;
      });
    }
  }

  const itemNode = (e, nested) => ({
    key: `article|${collectedArticles.indexOf(e.article)}`,
    type: 'item',
    data: {
      article: e.article,
      keyword,
      matchType: e.matchType,
      matchedTerms: e.matchedTerms,
      matchedField: e.matchedField,
      // ★ 折叠组展开出来的条目多缩进一级、并挂一条左侧竖线（renderArticleItemElement 里画），
      //   这样"哪几条属于上面那一组"是看得出来的。
      nested: !!nested,
      // ★ 每个真正命中的词 + "精准还是同义"，供标题/摘要高亮按词上色。
      //   多关键词（分词兜底）时它和 keyword 不是一个东西，所以必须单独传。
      highlightTerms: e.highlightTerms
    }
  });

  for (const groupName of groupNames) {
    const items = groupMap.get(groupName);
    flatList.push({
      key: `group|${groupName}`,
      type: 'group',
      data: { label: groupName, count: items.length }
    });

    // ★ 组内再折一层：同一 `group` 的条目（生肖 12 篇这类）平时只占一行，
    //   点开就地展开（articleGroupExpanded）—— 不跳分组页、也不合并正文。
    //   只有 1 条的分组不折叠（折了反而多一次点击）。
    //   ★ 有关键词时不折叠（关掉模糊搜索时仍走这条分组分支）：搜出来的每一条都要看得见，
    //     否则会出现"明明命中 12 篇，列表里只有一行"的困惑。
    const allowFold = !keyword;
    const folds = new Map();
    if (allowFold) {
      for (const e of items) {
        const g = e.article.group || '';
        if (!g) continue;
        if (!folds.has(g)) folds.set(g, []);
        folds.get(g).push(e);
      }
    }

    const emitted = new Set();
    for (const e of items) {
      const g = e.article.group || '';
      const members = g ? folds.get(g) : null;
      if (members && members.length > 1) {
        if (emitted.has(g)) continue;
        emitted.add(g);
        const expanded = articleGroupExpanded.has(g);
        flatList.push({ key: `fold|${groupName}|${g}`, type: 'fold', data: articleFoldData(g, members, expanded) });
        if (expanded) {
          for (const m of articleSortGroupMembers(members)) flatList.push(itemNode(m, true));
        }
        continue;
      }
      flatList.push(itemNode(e));
    }
  }
  return flatList;
}

// 折叠行的显示数据。
// ★ 名字**就是 group 原文**，代码不再往里拼年份区间（用户明确要求"不要这样加东西"）。
//   想显示「（2023–2026）」就自己写进 group；groupOrder 只负责组内排序，不参与显示。
// path 取组内第一条的分类路径 —— 折叠行要长得和普通条目一模一样，第二条就得是路径。
// range 是组内条目的**序号区间**（"#4～15"）：折叠行右侧不写「12 篇」而写它，
// 与普通条目右侧的「#4」是同一套编码，一眼就能对上展开后是哪些条目（用户要求）。
function articleFoldData(group, members, expanded) {
  const first = members[0] && members[0].article;
  // 折叠行第二行 = 组内各篇 fullPath 的**最长公共前缀**：
  // 同系列折叠时正好落到系列名上（硬币 > 纪念币 > 普通纪念币 > 2023～2026年 中国京剧艺术普通纪念币），
  // 不会像 groupPath 那样只到分类层级、也自然不会带出某个具体品种。
  const fps = members.map(m => (m.article && Array.isArray(m.article.fullPath)) ? m.article.fullPath : null).filter(Boolean);
  let pathParts = (first && Array.isArray(first.groupPath)) ? first.groupPath.slice() : [];
  if (fps.length) {
    let n = fps[0].length;
    for (const p of fps) {
      let i = 0;
      while (i < n && i < p.length && p[i] === fps[0][i]) i++;
      n = i;
    }
    pathParts = fps[0].slice(0, n);
  }
  const path = pathParts.join(' > ');
  const idxs = articleSortGroupMembers(members)
    .map(m => collectedArticles.indexOf(m.article) + 1)
    .filter(n => n > 0);
  const from = idxs.length ? Math.min.apply(null, idxs) : 0;
  const to = idxs.length ? Math.max.apply(null, idxs) : 0;
  const range = (from && to) ? (from === to ? '#' + from : '#' + from + '～' + to) : '';
  return { group, label: group, path, range, count: members.length, expanded };
}

// 组内顺序：有 groupOrder（年份）就按它排，没有的保持数据里的原顺序。
// Array.prototype.sort 在 V8 里是稳定的，所以"没有 groupOrder"的条目不会被打乱。
function articleSortGroupMembers(members) {
  return members.slice().sort((a, b) => {
    const x = a.article.groupOrder, y = b.article.groupOrder;
    const nx = (typeof x === 'number' && isFinite(x)) ? x : Infinity;
    const ny = (typeof y === 'number' && isFinite(y)) ? y : Infinity;
    if (nx === ny) return 0;
    return nx - ny;
  });
}

function toggleArticleGroupFold(group) {
  const g = String(group || '');
  if (!g) return;
  if (articleGroupExpanded.has(g)) articleGroupExpanded.delete(g);
  else articleGroupExpanded.add(g);
  // 就地展开 / 收起：把当前滚动位置传进去，展开后不会被拉回顶部。
  const c = getRenderContainer();
  renderArticleList(false, c ? c.scrollTop : null);
}

function renderArticleGroupElement(data) {
  const countHtml = `<span class="count" style="font-weight:normal; color:var(--text-secondary); margin-left:auto; font-size:0.7rem;">${data.count}篇</span>`;

  // 分类标题。模糊开启时列表是纯相关性顺序、不会有分类标题；
  // 只有模糊关闭时才走到这里（与改动前完全一致）。
  return `<div class="search-result-group" data-key="group|${escapeHtml(data.label)}" style="margin: 0 !important; padding: 0 !important; width: 100%;">
    <div class="search-group-header" style="display:flex; align-items:center; gap:4px; padding: 1px 6px !important; background:var(--sidebar-bg); border-radius:4px; font-size:0.8rem; font-weight:bold; margin: 0 !important; width:100%; box-sizing:border-box; line-height:1.4;">
      <span>${escapeHtml(data.label)}</span>
      ${countHtml}
    </div>
  </div>`;
}

// ★ 折叠行：同 group 的条目（生肖 12 篇这类）平时只占这一行，点开就地展开。
//   不跳分组页、也不合并正文 —— 法规上是独立公告的，仍然是独立文档。
//
// ★ 样式口径（用户："不要特殊标注了，折叠后的卡片就和折叠前一模一样"）：
//   它就是**一条普通文章行** —— 相同的 .search-result-item / .info / .name /
//   .article-category 结构、相同的内联内边距、右侧同样是 .index-num 那一格
//   （普通条目是 #18，这里是一个序号区间 #4～15），不加箭头、不加徽章。
//   展开后才有区别：子条目整行缩进，左侧一条连着的竖线（见 renderArticleItemElement）。
function renderArticleFoldElement(data) {
  const pathHtml = data.path ? escapeHtml(data.path) : '';
  return `<div class="search-result-item article-fold-row"
      aria-expanded="${data.expanded ? 'true' : 'false'}"
      data-group="${encodeURIComponent(data.group)}"
      onclick="toggleArticleGroupFold(decodeURIComponent(this.getAttribute('data-group')))"
      style="display: flex; align-items: center; gap: 4px !important; width: 100% !important; box-sizing: border-box; cursor: pointer; padding: 8px 10px !important; margin: 0 !important; background: transparent; border-radius: 3px; transition: background 0.15s; border: none; outline: none; flex-wrap: wrap;">
    <div class="info" style="flex: 1 1 0; min-width: 0; overflow: hidden; line-height:1.3;">
      <div class="name" style="font-weight: bold; font-size: 0.8rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin:0;"><span class="article-fold-icon" aria-hidden="true"></span>${escapeHtml(data.label)}</div>
      <div class="article-category" style="font-size:0.7rem; color:var(--text-secondary); margin:0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${pathHtml}</div>
    </div>
    <div class="index-num" style="flex-shrink: 0; margin-left: auto; padding-left: 6px; font-size: 0.65rem; color: var(--text-secondary); text-align: right; line-height:1;">${data.range || (data.count + ' 篇')}</div>
  </div>`;
}

// 把"只差末尾品种名"的多个归属压成 { base, subs }：
//   ["2022年 …纪念钞（冰上运动）","2022年 …纪念钞（雪上运动）"]
//     → { base: "2022年 …纪念钞", subs: ["冰上运动","雪上运动"] }
// 压不出来（公共前缀太短、或剥完是空串）时返回 null，调用方退回完整枚举。
function compactOwnerNames(names) {
  if (!Array.isArray(names) || names.length < 2) return null;
  let lcp = String(names[0] || '');
  for (const n of names) {
    const s = String(n || '');
    let i = 0;
    while (i < lcp.length && i < s.length && lcp[i] === s[i]) i++;
    lcp = lcp.slice(0, i);
  }
  const base = lcp.replace(/[（(\s]+$/, '').trim();
  const subs = names.map(n => String(n || '').slice(lcp.length).replace(/^[）)\s]+|[）)\s]+$/g, '').trim());
  if (base.length < 2 || subs.some(s => !s)) return null;
  return { base, subs };
}

function renderArticleItemElement(data) {
  const article = data.article;
  const keyword = data.keyword || '';
  const isExpanded = data.matchType === 'expanded';
  const terms = Array.isArray(data.matchedTerms) ? data.matchedTerms : [];
  // ★ 高亮用的词表：[{ t, exact }]。由 getFilteredArticles 给出 ——
  //   单关键词时它就等价于原来的"精准用 keyword、同义用 matchedTerms"，
  //   多关键词（分词兜底）时 keyword 是"澳门荷花666"这种整串、根本匹配不上，
  //   所以必须按**实际命中的那几个词**来高亮，且各自带自己的颜色。
  const hlTerms = Array.isArray(data.highlightTerms) && data.highlightTerms.length ? data.highlightTerms : null;

  // 标题高亮：精准命中金色；同义命中同色系浅一档（见 HL_SYNONYM_STYLE），
  // 这样用户一眼能看出"为什么这条会出现"（标题里并没有他打的字）。
  const titleHtml = hlTerms
    ? highlightAny(escapeHtml(article.title), hlTerms, keyword)
    : highlightText(escapeHtml(article.title), keyword);

  // ★ 「所属」：同一份正文被多个系列/品种引用时（冬奥钞冰上 / 雪上共用一篇公告，
  //   生肖公告同时挂在纸币和硬币两个板块），列表合并成一条，靠第二行说清它到底在哪几处。
  //   规则按"差别出在哪一层"来定（用户逐条定的）：
  //     ① 只有最后一级不同（同系列不同品种）→ 共享前缀 + ` > ` + 「品种A、品种B」
  //        硬币 > 纪念币 > 普通纪念币 > 2023～2026年 中国国家公园普通纪念币 > 三江源国家公园、大熊猫国家公园
  //     ② 最后一级只是"系列名（品种）"的写法不同 → 收进括号，保持紧凑
  //        纸币 > 纪念钞 > 2022年 …纪念钞（冰上运动、雪上运动）
  //     ③ 从顶层就分叉（跨纸币/硬币）→ 两条完整路径用「、」连接
  //        纸币 > 纪念钞 > 2026年 马年贺岁纪念钞、硬币 > 纪念币 > 普通纪念币 > 2015～2026年 第二轮贺岁普通纪念币 > 丙午马年
  const ownerPaths = (Array.isArray(article.owners) ? article.owners : [])
    .map(o => (o && Array.isArray(o.path) && o.path.length) ? o.path : (o && o.name ? [String(o.name)] : null))
    .filter(Boolean);
  let pathParts = article.fullPath ? article.fullPath.slice() : [];
  if (ownerPaths.length > 1) {
    let n = ownerPaths[0].length;
    for (const p of ownerPaths) {
      let i = 0;
      while (i < n && i < p.length && p[i] === ownerPaths[0][i]) i++;
      n = i;
    }
    const rest = ownerPaths.map(p => p.slice(n));
    if (rest.every(r => r.length === 1)) {
      const compact = compactOwnerNames(rest.map(r => r[0]));
      pathParts = ownerPaths[0].slice(0, n);
      pathParts.push(compact
        ? compact.base + '（' + compact.subs.join('、') + '）'
        : rest.map(r => r[0]).join('、'));
    } else {
      pathParts = [ownerPaths.map(p => p.join(' > ')).join('、')];
    }
  }
  const pathHtml = pathParts.length ? pathParts.map(escapeHtml).join(' &gt; ') : '';
  const metaLineHtml = pathHtml;

  let snippetHtml = '';
  // ★ 正文摘要**只在全文模式下**出现（用户报的问题）。
  //   原来的条件是 `keyword && articlePlainTextCache[...]` —— 没看搜索模式，
  //   于是标题搜索里，只要后台 preloadAllArticles() 恰好把这篇的正文缓存好了，
  //   就会冒出一行"内容匹配"摘要（那是全文搜索的样式），
  //   而且这一行还会随预加载进度忽隐忽现。
  //   现在口径与 getFilteredArticles() 的过滤口径一致：标题模式只认标题，
  //   摘要这一行只在 fulltext 下出现。
  //   （同义/多词命中沿用同一口径：探针换成"在正文里命中的那个词"。）
  if (keyword && articleSearchMode === 'fulltext' && articlePlainTextCache[article.contentPath]) {
    const plain = articlePlainTextCache[article.contentPath];
    const probes = hlTerms ? hlTerms.map(x => x.t) : terms;
    const probe = isExpanded
      ? (probes.find(t => t && plain.toLowerCase().includes(t.toLowerCase())) || '')
      : keyword;
    if (probe) {
      const snippet = getContextSnippet(plain, probe);
      if (snippet) {
        const body = hlTerms ? highlightAny(escapeHtml(snippet), hlTerms, keyword) : highlightText(escapeHtml(snippet), keyword);
        snippetHtml = `<div class="article-snippet" style="font-size:0.7rem; color:var(--text-secondary); margin-top:2px; padding:2px 6px; background:var(--bg-light); border-radius:3px; border-left:2px solid var(--theme-light); line-height:1.3;">${body}</div>`;
      }
    }
  }

  // ★ 这里原本有一行小字，把命中的同义词列出来解释"这条为什么会出现"。
  //   已按用户要求删掉：**不要把实际按什么搜的告诉用户**。
  //   同理，多关键词/分词/放宽这类机制以后也不要加任何说明性文案 ——
  //   列表就只呈现结果本身。

  const idx = collectedArticles.indexOf(article);

  // 折叠组里展开出来的条目：整行缩进 20px，左侧一条连着的竖线
  // （.article-row-child::before，见 layout.css）。
  // ★ 缩进必须写在这里而不是只写在 CSS 里：本行的内联样式带了 margin/width 的
  //   !important，样式表里再写 !important 也压不过内联 —— 之前"展开后和普通条目一样"
  //   就是这个原因。
  const nested = !!data.nested;
  const rowWidth = nested ? 'calc(100% - 20px)' : '100%';
  const rowMargin = nested ? '0 0 0 20px' : '0';

  return `<div class="search-result-item${nested ? ' article-row-child' : ''}" data-key="article|${idx}"
            data-hl="${encodeURIComponent(JSON.stringify(hlTerms || []))}"
            onclick="openArticleReaderFromSearch(${idx}, this)"
            style="display: flex; align-items: center; gap: 4px !important; width: ${rowWidth} !important; box-sizing: border-box; cursor: pointer; padding: 8px 10px !important; margin: ${rowMargin} !important; background: transparent; border-radius: 3px; transition: background 0.15s; border: none; outline: none; flex-wrap: wrap;">
    <div class="info" style="flex: 1 1 0; min-width: 0; overflow: hidden; line-height:1.3;">
      <div class="name" style="font-weight: bold; font-size: 0.8rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin:0;">${titleHtml}</div>
      <div class="article-category" style="font-size:0.7rem; color:var(--text-secondary); margin:0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${metaLineHtml}</div>
      ${snippetHtml}
    </div>
    <div class="index-num" style="flex-shrink: 0; margin-left: auto; padding-left: 6px; font-size: 0.65rem; color: var(--text-secondary); text-align: right; line-height:1;">#${idx + 1}</div>
  </div>`;
}

// ★ 渲染世代号：每重建一次列表就自增，供异步回调判断自己是否已过期。
//   与 search.js 里 `searchRenderGeneration` 是同一类问题的同一套收口方式：
//   空状态的 400ms 定时器 + FLIP 的 requestAnimationFrame 都可能被更新的渲染抢先，
//   旧回调一旦落地就会覆盖新结果、或按旧位置表去改新 DOM。
//   （复现路径：搜「2222」无结果 → 快速连删两个 2 回到「222」有 10 条 →
//     旧的"还没有文章哦"定时器醒来把 10 条抹掉。）
let articleRenderGeneration = 0;

function reconcileArticleWithFLIP(wrapper, oldKeyMap, newFlatList, container, savedScrollTop) {
  const generation = ++articleRenderGeneration;

  // 清理残留的删除节点
  const absNodes = document.querySelectorAll('.article-delete-anim');
  for (const node of absNodes) node.remove();

  // ★ 不再把滚动强制归零 —— 那是配合旧做法（整表清空、全部当作新增）的。
  //   现在做真正的增量 FLIP：保留项位移、删除项飞出、新增项滑入，滚动位置必须全程保持，
  //   否则前后两次测量的基准不一致，用户正在阅读的位置也会丢。
  //   重建 DOM 会让浏览器重置/锚定滚动，统一在这里拉回。
  const keepScroll = function () {
    if (container.scrollTop !== savedScrollTop) container.scrollTop = savedScrollTop;
  };
  keepScroll();
  void container.offsetHeight;
  const containerRect = container.getBoundingClientRect();

  const oldRects = new Map();
  for (const child of wrapper.children) {
    const key = child.dataset.key;
    if (key) {
      const rect = child.getBoundingClientRect();
      oldRects.set(key, {
        top: rect.top - containerRect.top,
        left: rect.left - containerRect.left,
        width: rect.width,
        height: rect.height
      });
    }
  }

  const newKeySet = new Set(newFlatList.map(item => item.key));
  const oldKeys = Array.from(oldKeyMap.keys());
  const deleteKeys = oldKeys.filter(k => !newKeySet.has(k));
  const retainKeys = oldKeys.filter(k => newKeySet.has(k));

  const deleteElements = [];

  for (const key of deleteKeys) {
    const el = oldKeyMap.get(key);
    if (!el) continue;
    const oldRect = oldRects.get(key);
    if (!oldRect) continue;

    const left = containerRect.left + oldRect.left;
    const top = containerRect.top + oldRect.top;

    el.remove();
    el.classList.add('article-delete-anim');
    el.style.position = 'fixed';
    el.style.left = left + 'px';
    el.style.top = top + 'px';
    el.style.width = oldRect.width + 'px';
    el.style.margin = '0';
    el.style.pointerEvents = 'none';
    el.style.zIndex = '100';
    el.style.transition = 'none';
    el.style.transform = 'translate(0,0)';
    el.style.opacity = '1';
    document.body.appendChild(el);

    void el.offsetHeight;
    el.style.transition = 'transform 0.3s ease, opacity 0.3s ease';
    el.style.transform = 'translateX(40px)';
    el.style.opacity = '0';

    const onFinish = () => {
      el.removeEventListener('transitionend', onFinish);
      if (el.parentNode) el.remove();
    };
    el.addEventListener('transitionend', onFinish);
    deleteElements.push(el);
  }

  if (newFlatList.length === 0) {
    wrapper.innerHTML = '';
    setTimeout(() => {
      // ★ 过期就直接放弃（详见上面 articleRenderGeneration 的说明）
      if (generation !== articleRenderGeneration) return;
      wrapper.innerHTML = emptyPage('articles', '还没有文章哦，赶快连夜肝一篇出来╮(╯▽╰)╭');
      if (typeof fitEmptyFillsSoon === 'function') fitEmptyFillsSoon(wrapper);
      for (const el of deleteElements) {
        if (el.parentNode) el.remove();
      }
    }, 400);
    return;
  }

  const finalNodes = [];
  for (const item of newFlatList) {
    let el;
    if (oldKeyMap.has(item.key)) {
      el = oldKeyMap.get(item.key);
      el.innerHTML = item.type === 'group' ? renderArticleGroupElement(item.data)
        : (item.type === 'fold' ? renderArticleFoldElement(item.data) : renderArticleItemElement(item.data));
      // 增量更新会重建节点；缓存命中的图立即标为已加载，避免每次输入都重新淡入
      if (typeof sweepLoadedImages === 'function') sweepLoadedImages(el);
      el.style.position = '';
      el.style.left = '';
      el.style.top = '';
      el.style.width = '';
      el.style.margin = '';
      el.style.pointerEvents = '';
      el.style.zIndex = '';
      el.style.transform = '';
      el.style.opacity = '';
      el.style.transition = '';
      el.classList.remove('article-delete-anim');
    } else {
      el = document.createElement('div');
      el.dataset.key = item.key;
      // ★ 外层只是"给 FLIP 用的节点壳"（按 data-key 复用/测量），真正的行是 innerHTML 里那一层。
      //   以前外层也挂 .search-result-item，样式表那套 padding（6px 10px）就叠在了
      //   内层行（内联 2px 6px）外面 —— 普通条目比折叠行多缩进 10px 正是这么来的。
      //   现在外层一律用中性类名，行样式只由内层那一份决定，两种行天然对齐。
      if (item.type === 'group') {
        el.className = 'article-list-node';
        el.innerHTML = renderArticleGroupElement(item.data);
        el.style.opacity = '1';
        el.style.transform = '';
      } else if (item.type === 'fold') {
        el.className = 'article-list-node';
        el.innerHTML = renderArticleFoldElement(item.data);
        // ★ 和普通条目同一套入场：先整体右移 40px + 透明，下面那个 rAF 里再滑到位。
        //   之前这里直接 opacity:1，于是折叠行是"凭空出现"，而普通条目从右侧滑入。
        el.style.transition = 'none';
        el.style.transform = 'translateX(40px)';
        el.style.opacity = '0';
      } else {
        el.className = 'article-list-node';
        el.innerHTML = renderArticleItemElement(item.data);
        el.style.transition = 'none';
        el.style.transform = 'translateX(40px)';
        el.style.opacity = '0';
      }
    }
    finalNodes.push(el);
  }

  wrapper.innerHTML = '';
  for (const el of finalNodes) {
    wrapper.appendChild(el);
  }

  keepScroll();
  void container.offsetHeight;

  requestAnimationFrame(() => {
    // ★ 同一类竞态：这一帧之前若又重建过，下面的 oldRects/oldKeyMap 描述的是
    //   **上一版** DOM 的位置，照着它给现在的节点加位移会让条目乱飞。交给最新那一代。
    if (generation !== articleRenderGeneration) return;
    keepScroll();
    void container.offsetHeight;
    const containerRect2 = container.getBoundingClientRect();

    const newRects = new Map();
    for (const key of retainKeys) {
      const el = oldKeyMap.get(key);
      if (el && el.parentNode) {
        const rect = el.getBoundingClientRect();
        newRects.set(key, {
          top: rect.top - containerRect2.top,
          left: rect.left - containerRect2.left
        });
      }
    }

    const clientH = container.clientHeight || container.offsetHeight;
    const fadeDelay = '0.22s';

    for (const key of retainKeys) {
      const el = oldKeyMap.get(key);
      if (!el || !el.parentNode) continue;
      const oldRect = oldRects.get(key);
      const newRect = newRects.get(key);
      if (!oldRect || !newRect) continue;

      const dx = oldRect.left - newRect.left;
      const dy = oldRect.top - newRect.top;
      const wasVisible = oldRect.top < clientH;

      if (dx === 0 && dy === 0) continue;

      if (!wasVisible) {
        el.style.transition = 'none';
        el.style.transform = '';
        el.style.opacity = '0';
        void el.offsetHeight;
        el.style.transition = 'opacity 0.2s ease';
        el.style.transitionDelay = fadeDelay;
        el.style.opacity = '1';
        const clearDelay = () => {
          el.removeEventListener('transitionend', clearDelay);
          el.style.transition = '';
          el.style.transitionDelay = '';
        };
        el.addEventListener('transitionend', clearDelay);
        continue;
      }

      el.style.transition = 'none';
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      el.style.opacity = '1';
      void el.offsetHeight;
      el.style.transition = 'transform 0.3s ease, opacity 0.3s ease';
      el.style.transform = '';
      el.style.opacity = '1';
    }

    for (const item of newFlatList) {
      if (!oldKeyMap.has(item.key) && (item.type === 'item' || item.type === 'fold')) {
        const el = wrapper.querySelector(`[data-key="${item.key}"]`);
        if (el) {
          void el.offsetHeight;
          el.style.transition = 'transform 0.3s ease, opacity 0.3s ease';
          el.style.transform = '';
          el.style.opacity = '1';
        }
      }
    }
  });

  setTimeout(() => {
    for (const el of deleteElements) {
      if (el.parentNode) el.remove();
    }
  }, 400);
}

// 同一份正文被多个系列/品种引用时（冬奥钞冰上 / 雪上共用同一篇发行公告），
// 列表只留第一条；"涉及哪些品种"由条目上的 owners 表达（见 articleAddOwner）。
function dedupeArticlesByPath(list) {
  const seen = new Set();
  const out = [];
  for (const a of list) {
    const key = a.contentPath || ('#' + a.title);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(a);
  }
  return out;
}

function getFilteredArticles() {
  let articles = [];
  // ★ 文集视图：分类 id 形如 `col-all`（全部文集）/ `col-release`（某一个文集）。
  //   必须最先判 —— 它和板块分类是两套 id 空间，下面那套按分类树找 dataKey 的逻辑对它无效。
  //   `col-all` 是"没选中任何文集"的那一屏，列表由 buildArticleFlatList 按文集分组。
  const colMatch = String(currentArticleCategory || '').match(/^col-([a-z]+)$/);
  if (colMatch) {
    const colId = colMatch[1];
    articles = (colId === 'all')
      ? [...collectedArticles]
      : collectedArticles.filter(a => (a.column || 'other') === colId);
  } else if (currentArticleCategory === 'all') {
    articles = [...collectedArticles];
  } else {
    const isParent = articleCategoryTree.some(cat => cat.id === currentArticleCategory && cat.children && cat.children.length > 0);
    if (isParent) {
      const parentCat = articleCategoryTree.find(c => c.id === currentArticleCategory);
      const subKeys = parentCat && parentCat.children ? parentCat.children.map(s => s.dataKey || s.id) : [];
      // ★ 父分类自己挂的文章也要列出来：父级条目现在带自己的 dataKey，补进 subKeys。
      //   不补的话，点进"台币"只看得到子分类的文章，父级那篇（台钞图录）仍然不见。
      if (parentCat && parentCat.dataKey && !subKeys.includes(parentCat.dataKey)) subKeys.push(parentCat.dataKey);
      articles = collectedArticles.filter(a => subKeys.includes(a.dataKey));
    } else {
      let targetDataKey = null;
      for (const cat of articleCategoryTree) {
        if (cat.id === currentArticleCategory) { targetDataKey = cat.dataKey || null; break; }
        if (cat.children) {
          for (const sub of cat.children) {
            if (sub.id === currentArticleCategory) { targetDataKey = sub.dataKey; break; }
          }
          if (targetDataKey) break;
        }
      }
      if (targetDataKey) {
        let targetSource = null;
        for (const cat of categoryTree) {
          if (cat.id === currentArticleCategory) { targetSource = MODE.NOTES; break; }
          if (cat.children) {
            for (const sub of cat.children) {
              if (sub.id === currentArticleCategory) { targetSource = MODE.NOTES; break; }
            }
            if (targetSource) break;
          }
        }
        if (!targetSource) {
          for (const cat of coinCategoryTree) {
            if (cat.id === currentArticleCategory) { targetSource = MODE.COINS; break; }
          }
        }
        if (targetSource) {
          articles = collectedArticles.filter(a => a.dataKey === targetDataKey && a.sourceType === targetSource);
        } else {
          articles = collectedArticles.filter(a => a.dataKey === targetDataKey);
        }
      } else {
        articles = collectedArticles.filter(a => a.category === currentArticleCategory || a.parentCategory === currentArticleCategory);
      }
    }
  }

  // ★ 同一份正文被多个系列/品种引用 → 这一屏只留一条（归属由 owners 显示）。
  //   放在分类筛选之后：各分类的篇数仍按 dataKey 数（分类树不受影响），
  //   只有列表去重；分享过滤照旧用 collectedArticles.indexOf，不受顺序影响。
  articles = dedupeArticlesByPath(articles);

  // ★ 分享模式：只保留**分享范围内**的文章（用户口径："父类/子类的概览只显示可以展示的文章"）。
  //   判据用站点自己的字段：category = 子类 id，parentCategory = 父类 id；路由里带上文章在
  //   collectedArticles 里的**全局序号**，交给门禁那套 shareRouteAllowed —— 它在非分享模式
  //   下一律放行，父类范围会自动放行它的子类（share-core 的 __shareCatIsUnder 钩子）。
  //   拿不到分类的条目不擅自藏（宁可多显示）。放在分类筛选之后、搜索排序之前 ⇒
  //   分享模式下搜索也只在可见范围内（搜索结果是在这个数组上继续算的）。
  if (typeof shareRouteAllowed === 'function') {
    // ★ 先确保"子类 → 父类"表已挂上（尽最大努力；分类树可能还没建好，失败也不影响下面）。
    try { if (typeof window.publishShareArticleCatTree === 'function') window.publishShareArticleCatTree(); } catch (e) { }
    // ★ 本地算一份"范围内的分类集合"：scope 的那个分类 + （它是父类时）它的所有子类。
    //   为什么不能只靠 shareRouteAllowed + 钩子：钩子在"分类树还没建好"那一段挂不上
    //   （articleCategoryTree 是 let，初始化前 typeof 会抛 TDZ），父类范围的子类文章
    //   就会被按"必须完全相等"判掉 —— 实测概览=0。这里直接用同一棵树自己算，稳。
    var scopeCatForList = '';
    try {
      var sc0 = (typeof window.shareScopeNow === 'function') ? String(window.shareScopeNow() || '') : '';
      var mc0 = sc0.match(/c-([^/]+)/);
      if (mc0) scopeCatForList = decodeURIComponent(mc0[1]);
    } catch (e) { }
    var allowCatForList = null;
    if (scopeCatForList) {
      allowCatForList = {};
      allowCatForList[scopeCatForList] = 1;
      try {
        var t0 = (typeof articleCategoryTree !== 'undefined') ? articleCategoryTree : null;
        if (t0) {
          for (var ci = 0; ci < t0.length; ci++) {
            var c0 = t0[ci];
            if (!c0 || c0.id !== scopeCatForList || !c0.children) continue;
            for (var cj = 0; cj < c0.children.length; cj++) {
              var s0 = c0.children[cj];
              if (s0 && s0.id) allowCatForList[s0.id] = 1;
            }
          }
        }
      } catch (e) { }
    }
    articles = articles.filter(function (a) {
      var ids = shareArticleCatIds(a);
      if (!ids.length) return true;
      var gi = collectedArticles.indexOf(a);
      var idx = (gi >= 0 ? gi : 0);
      // ① 本地集合命中 ⇒ 范围内
      if (allowCatForList) {
        for (var k = 0; k < ids.length; k++) if (allowCatForList[ids[k]]) return true;
      }
      // ② 再走门禁那套（非分享模式 / 整块范围一律放行）
      //   ★ 篇段必须用 articleRouteSegment()（稳定键），与 buildRoute 写进 hash 的**逐字相同** ——
      //     范围是 hash 前缀，这里拼成序号而地址栏里是 a-<slug> 的话，
      //     分享页会把范围内本该能看的文章全过滤掉（"共 0 篇"）。
      for (var i = 0; i < ids.length; i++) {
        if (shareRouteAllowed('articles/' + articleRouteSegment(idx) + '/c-' + encodeURIComponent(ids[i]))) return true;
      }
      return false;
    });
  }

  // ★ 返回值是「条目数组」：每条带 matchType / matchedTerms / matchedField。
  //   模糊开启时额外带 score，列表据此**只按相关性排序**（见 buildArticleFlatList）；
  //   模糊关闭 / 没关键词时不带 score，顺序就是默认顺序（与改动前一致）。
  if (!articleSearchKeyword) {
    return articles.map(a => ({ article: a, matchType: 'literal', matchedTerms: [], matchedField: 'title' }));
  }

  const useBody = (articleSearchMode === 'fulltext');
  const ranked = articleFuzzyOn();

  // 整串搜索 —— 与改动前**逐字节一致**的那条路径（单词、AND 退化为单条件）。
  let out = articleSearchWithTerms(articles, [articleSearchKeyword], useBody, ranked, true);

  // ★ 兜底阶梯：**只在整串搜索 0 条时**才介入。
  //   这条判断是整个改动的安全阀：现在能用的搜索一次都不会被碰到，
  //   功能只可能"多搜出来"，不可能变差。
  //   用户的两个例子：
  //     「澳门荷花」    → 切成 澳门 + 荷花，AND → 命中
  //     「澳门荷花666」 → 666 匹配不到，被当成尾巴丢掉 → 澳门 AND 荷花 → 命中
  if (!out.length) {
    const fb = articleSegmentedSearch(articles, useBody, ranked);
    if (fb && fb.length) out = fb;
  }

  return out;
}

// ========== 主渲染函数（支持滚动保留） ==========
function renderArticleList(resetScroll = false, keepScroll = null) {
  currentArticleView = VIEW.LIST;
  switchToCurrentContainer();

  // 每次真正渲染时把"当前视图停在哪"记下来（任何入口改分类都会走到这里），
  // 切走再切回来就靠它还原（见 setArticleViewMode）。
  articleViewMemory[articleViewMode] = currentArticleCategory || articleViewMemory[articleViewMode];

  // ★ 同义词表在进文章板块时就后台拉一次（文件很小，失败静默降级）。
  //   拉到之后如果用户已经在搜了，补一次渲染，让扩展词立刻参与召回与排序 ——
  //   否则第一次搜索会因为没有表而退化成纯词法，用户以为功能没生效。
  //   articleSynonymPromise 是记忆化的，所以失败后不会反复重试、也不会递归。
  if (!articleSynonymPromise) {
    loadArticleSynonyms().then(() => { if (articleSearchKeyword && currentArticleView === VIEW.LIST) renderArticleList(); });
  }

  const container = getRenderContainer();
  container.style.position = 'relative';
  container.style.overflowX = 'hidden';
  container.style.overflowY = 'auto';
  container.style.boxSizing = 'border-box';
  container.style.width = '100%';

  // ★ 保存当前滚动位置，若重置则置为0。
  //   keepScroll 用于"列表 DOM 已被调用方清空/重建"的情况（见 enterArticlesTab）：
  //   那时 container.scrollTop 已经被清空成 0，直接读会把要恢复的位置丢掉，
  //   所以由调用方把清空**之前**量到的位置传进来。
  //
  // ★ 否则一律以"这个列表自己的滚动记忆"为准（getRememberedArticleScroll 内部会按
  //   当前文章分类取对应的那一份）：列表容器只有一个，多个分类共用它，现场读
  //   container.scrollTop 读到的是**上一个分类**的位置，切分类时会张冠李戴
  //   （实测会把上一个分类的位置夹到新分类的最大值上，看起来就是"乱跳"）。
  //   记忆为空就是 0 —— 这个分类没来过，从顶部开始，正是想要的行为。
  //   这一条正是"全局滚到某处 → 点侧栏板块看文章 → 回到全局却回到顶部"的修复点。
  if (typeof noteArticleListOwner === 'function') noteArticleListOwner(currentArticleCategory);
  const rememberedListY = (typeof getRememberedArticleScroll === 'function')
    ? getRememberedArticleScroll('articles_list') : 0;
  const savedScrollTop = resetScroll
    ? 0
    : (keepScroll !== null ? keepScroll : rememberedListY);

  ensureArticleStaticHeader(container);

  const articles = getFilteredArticles();
  updateArticleMeta(articles.length);

  const wrapper = ensureArticleDynamicWrapper(container);
  wrapper.style.overflowX = 'hidden';
  wrapper.style.overflowY = 'hidden';

  // ★ 增量 FLIP：按 data-key 复用已有节点，让保留项位移、删除项飞出、新增项滑入
  //   —— 与搜索列表同一套做法（原来这里整表清空，导致每次渲染全列表重播滑入动画）。
  const oldKeyMap = new Map();
  for (const child of wrapper.children) {
    const key = child.dataset.key;
    if (key) oldKeyMap.set(key, child);
  }

  const newFlatList = buildArticleFlatList(articles, articleSearchKeyword);

  reconcileArticleWithFLIP(wrapper, oldKeyMap, newFlatList, container, savedScrollTop);

  // ★ 兜底恢复滚动位置（reconcile 内部已全程保持，这里再确认一次）
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (container.scrollTop !== savedScrollTop) container.scrollTop = savedScrollTop;
    });
  });
}

// ========== 其他原有函数 ==========

function getContextSnippet(plainText, keyword) {
  if (!plainText || !keyword) return '';
  const lower = plainText.toLowerCase();
  const kwLower = keyword.toLowerCase();
  const idx = lower.indexOf(kwLower);
  if (idx === -1) return '';
  const start = Math.max(0, idx - 20);
  const end = Math.min(plainText.length, idx + keyword.length + 20);
  let snippet = plainText.substring(start, end);
  if (start > 0) snippet = '...' + snippet;
  if (end < plainText.length) snippet = snippet + '...';
  return snippet;
}

// ★ 高亮的两种颜色。
//   用户要求：非精准（同义）命中的高亮要能区分出来，但"不要太大的视觉差异"。
//   所以只用**同一色系里更浅的一档**，形状、内边距、字色完全一致 ——
//   远看是一类东西，近看能分辨。
//   精准命中 = 金色（原样未动）；同义命中 = 同色系浅一档。
//   另挂 class 作为钩子，方便验收脚本分别数出两类高亮各有几个。
const HL_EXACT_STYLE = 'background:#ffd700;padding:0 2px;border-radius:2px;color:#000;';
const HL_SYNONYM_STYLE = 'background:#ffe9a0;padding:0 2px;border-radius:2px;color:#000;';

function highlightText(text, keyword) {
  if (!keyword) return text;
  const escapedKw = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp('(' + escapedKw + ')', 'gi');
  // 用函数式替换而不是 '$1'：替换串里的 $ 不会被二次解释，更安全
  return text.replace(regex, (m) => `<mark class="article-hl-exact" style="${HL_EXACT_STYLE}">${m}</mark>`);
}

// 一次高亮多个词（同义 / 多关键词命中时用：标题里出现的不是用户打的整串）。
// 长的排前面，避免「中国人民银行」被「银行」先切碎。
//
// terms 支持两种元素：
//   · 字符串        —— 是否用精准色由"它是否等于 keyword"自动判定（原来的用法）
//   · { t, exact }  —— 显式指定颜色。多关键词时用户打的是「澳门荷花666」这种整串，
//                      实际命中的是「澳门」「荷花」两个词，靠字符串比较判不出精准，
//                      必须由 getFilteredArticles 逐个标好。
function highlightAny(text, terms, keyword) {
  if (!text || !terms || !terms.length) return text;
  const kwLower = (keyword || '').toLowerCase();
  const colorOf = new Map();     // 小写词 → 是否精准色
  for (const x of terms) {
    const t = (typeof x === 'string') ? x : (x && x.t);
    if (typeof t !== 'string' || !t) continue;
    const k = t.toLowerCase();
    if (colorOf.has(k)) continue;
    colorOf.set(k, (typeof x === 'string') ? !!(kwLower && k === kwLower) : !!x.exact);
  }
  const keys = [...colorOf.keys()].sort((a, b) => b.length - a.length);
  if (!keys.length) return text;
  const regex = new RegExp('(' + keys.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
  return text.replace(regex, (m) => {
    const isExact = colorOf.get(m.toLowerCase());
    return isExact
      ? `<mark class="article-hl-exact" style="${HL_EXACT_STYLE}">${m}</mark>`
      : `<mark class="article-hl-synonym" style="${HL_SYNONYM_STYLE}">${m}</mark>`;
  });
}

// ==================== ★ 文章搜索命中：滚到第一处 + 闪一下 ====================
// 从文章搜索结果点进来时，openArticleReader 会带上当时的 articleSearchKeyword。
// 正文渲染完（含异步 fetch）后由 renderArticleReader 调 revealArticleSearchHit()：
//   · 把正文里所有命中词包成 <mark class="article-search-hit">（只动文本节点）；
//   · 滚到第一处（center），第一处再闪两下（CSS 动画），其余保持高亮。
let pendingArticleSearchTerm = '';
let articleSearchFadeTimer = null;

function openArticleReaderFromSearch(index, el) {
  // 优先用这条结果的 highlightTerms（含同义词/扩展词）：全文搜索可能命中的是
  // "银圆"这类同义词，只拿用户输入去正文里找会找不到。没有就退回输入词。
  // ★ highlightTerms 的元素是 { t: '词', exact: bool }，不是字符串。
  let terms = [];
  try {
    const raw = (el && el.getAttribute) ? el.getAttribute('data-hl') : '';
    if (raw) terms = JSON.parse(decodeURIComponent(raw));
  } catch (e) { }
  if (Array.isArray(terms)) {
    terms = terms.map(function (x) {
      if (typeof x === 'string') return x;
      return (x && typeof x.t === 'string') ? x.t : '';
    }).filter(Boolean);
  } else {
    terms = [];
  }
  const typed = (typeof articleSearchKeyword === 'string') ? articleSearchKeyword.trim() : '';
  if (typed && terms.indexOf(typed) < 0) terms.push(typed);
  // ★ 没有高亮词就是"普通点开"：文章板块的列表也用这套行模板（data-hl="[]"），
  //   这里直接 return 会让整个文章列表点不动 —— 2026-12-19 就是这样把入口点死的。
  if (!terms.length) { openArticleReader(index); return; }
  openArticleReader(index, undefined, terms.join(' '));
}

function articleEscapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function clearArticleSearchMarks(root) {
  if (!root) return;
  const marks = root.querySelectorAll('mark.article-search-hit');
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i];
    const p = m.parentNode;
    if (!p) continue;
    while (m.firstChild) p.insertBefore(m.firstChild, m);
    p.removeChild(m);
  }
  root.normalize();
}

function revealArticleSearchHit(term) {
  const terms = String(term || '').split(/\s+/).map(function (s) { return s.trim(); }).filter(Boolean);
  if (!terms.length) return;
  if (articleSearchFadeTimer) { clearTimeout(articleSearchFadeTimer); articleSearchFadeTimer = null; }
  const app = getRenderContainer();
  const root = app && app.querySelector('.article-reader');
  if (!root) return;

  clearArticleSearchMarks(root);

  const patternSrc = terms.slice().sort(function (a, b) { return b.length - a.length; })
    .map(articleEscapeRegExp).join('|');
  const probe = new RegExp(patternSrc, 'gi');
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: function (node) {
      const p = node.parentElement;
      if (!p) return NodeFilter.FILTER_REJECT;
      const tag = p.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA' || tag === 'MARK') {
        return NodeFilter.FILTER_REJECT;
      }
      probe.lastIndex = 0;
      return probe.test(node.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    }
  });
  const nodes = [];
  let n;
  while ((n = walker.nextNode())) nodes.push(n);

  let first = null;
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const text = node.nodeValue;
    const re = new RegExp(patternSrc, 'gi');
    let m;
    let last = 0;
    const frag = document.createDocumentFragment();
    while ((m = re.exec(text))) {
      if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      const mark = document.createElement('mark');
      mark.className = 'article-search-hit';
      mark.textContent = m[0];
      if (!first) first = mark;
      frag.appendChild(mark);
      last = m.index + m[0].length;
    }
    if (!frag.childNodes.length) continue;
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    node.parentNode.replaceChild(frag, node);
  }

  if (!first) return;
  first.classList.add('article-search-hit-first');

  const go = function () {
    if (!first.isConnected) return;
    if (typeof scrollIntoViewSmooth === 'function') scrollIntoViewSmooth(first, 'center');
    else first.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  setTimeout(go, 120);
  // 文章里的图可能晚到，位置会变；600ms 后只在第一处已经不在视口里时才补滚
  setTimeout(function () {
    if (!first.isConnected) return;
    const r = first.getBoundingClientRect();
    if (r.top < 48 || r.bottom > window.innerHeight - 48) go();
  }, 600);

  // 闪两下（2.2s）后，约 3.2s 时一起淡出，再摘掉 mark；下一次命中会重置这个计时
  articleSearchFadeTimer = setTimeout(function () {
    const marks = root.querySelectorAll('mark.article-search-hit');
    if (!marks.length) { articleSearchFadeTimer = null; return; }
    for (let i = 0; i < marks.length; i++) marks[i].classList.add('article-search-hit-out');
    articleSearchFadeTimer = setTimeout(function () {
      clearArticleSearchMarks(root);
      articleSearchFadeTimer = null;
    }, 650);
  }, 3200);
}

function openArticleReader(index, restoreScroll, searchTerm) {
  pendingArticleSearchTerm = String(searchTerm || '').trim();
  if (articleSearchFadeTimer) { clearTimeout(articleSearchFadeTimer); articleSearchFadeTimer = null; }
  // ★ 列表位置一律从"滚动记忆"取，而不是现场量 listContainer.scrollTop：
  //   此刻列表容器已经隐藏（display:none），隐藏元素的 scrollTop 恒为 0，
  //   量出来的 0 会把已经记住的位置冲掉 —— 这是原来 articleState.listScrollY
  //   被清成 0 的原因（返回列表时只是碰巧因为 DOM 没被清空才没露馅）。
  if (typeof getRememberedArticleScroll === 'function') {
    articleState.listScrollY = getRememberedArticleScroll('articles_list');
  }

  currentArticleIndex = index;
  currentArticleView = VIEW.READER;
  const article = collectedArticles[index];
  if (!article) return;

  // ★ 写 URL（深链接）：打开文章是这个板块最主要的导航动作，之前**漏了**这一步，
  //   所以点进文章地址栏仍停在 #articles（"深链接不灵敏"的直接原因）。
  //   放在越界检查之后：index 非法时上面已经 return，不会写出一个指向不存在文章的链接。
  syncRoute();

  switchToCurrentContainer();
  const app = getRenderContainer();

  // ★ 阅读位置不在这里设：renderArticleReader 结尾会按这篇自己的滚动记忆恢复
  //   （没读过的文章记忆为 0，innerHTML 本来就已经把它归零）。
  //   restoreScroll 参数保留是为了不改调用方，两条路径现在结果一致。
  if (articleContentCache[article.contentPath]) {
    renderArticleReader(article, articleContentCache[article.contentPath]);
    return;
  }

  let html = `<div class="back-bar"><button class="back-btn" onclick="closeArticleReader()">← 返回文章列表</button></div>`;
  html += `<div class="overview-header"><h2>${escapeHtml(article.title)}</h2></div><div class="empty-state">全力加载中……</div>`;
  app.innerHTML = html;

  let filePath = article.contentPath;
  if (filePath.startsWith('file:')) filePath = filePath.substring(5);
  filePath = filePath.replace(/^(notes?|coins?):/i, '');   // 跨板块前缀不参与拼 URL
  const basePath = getArticleBasePath(article.sourceType);

  fetch(basePath + filePath, { cache: 'no-store' })
    .then(response => { if (!response.ok) throw new Error('加载失败'); return response.text(); })
    .then(content => {
      articleContentCache[article.contentPath] = content;
      articlePlainTextCache[article.contentPath] = stripHtml(content);
      if (currentArticleView === VIEW.READER && currentArticleIndex === index) {
        renderArticleReader(article, content);
      }
    })
    .catch(() => {
      if (currentArticleView === VIEW.READER && currentArticleIndex === index) {
        app.innerHTML =
          `<div class="back-bar">` +
          `<button class="back-btn" onclick="closeArticleReader()">← 返回文章列表</button>` +
          `<button class="back-btn" onclick="reloadArticle()" style="margin-left:8px;">⟳ 重新加载</button>` +
          `</div>` +
          `<div class="overview-header"><h2>${escapeHtml(article.title)}</h2></div>` +
          emptyPage('articles', '文章不见了哦~');
        if (typeof fitEmptyFillsSoon === 'function') fitEmptyFillsSoon(app);
      }
    });
}

// 文章顶部那条元信息（文集 / 所属 / 标签）—— 已整条去掉（用户："牛皮癣"）。
// 合集分组在侧栏与列表里表达就够了，正文里再挂一条灰底横条只是噪声。
function articleMetaBarHtml() {
  return '';
}

function renderArticleReader(article, content) {
  const app = getRenderContainer();
  let htmlContent = content;
  const imageBase = getArticleBasePath(article.sourceType) + 'readmes/image/';
  htmlContent = htmlContent.replace(/(src\s*=\s*["']?)\s*readmes\/image\//gi, '$1' + imageBase);

  // ★ 左列 = 上面那两个按钮 + 它下面的目录（用户："可以和 ← 返回文章列表 / ⟳ 重新加载
  //   这两个按钮同宽度"、"就放在它们下面"），正文在右边。所以按钮要跟着进这一列，
  //   不然目录和按钮不在同一条竖直线上（量出来会差半个屏）。
  let html = `<div class="article-layout"><div class="article-side">`;
  html += `<div class="back-bar">`;
  html += `<button class="back-btn" onclick="closeArticleReader()">← 返回文章列表</button>`;
  html += `<button class="back-btn" onclick="reloadArticle()" style="margin-left:8px;">⟳ 重新加载</button>`;
  html += `</div>`;
  html += `</div><div class="article-reader">${articleMetaBarHtml(article)}${htmlContent}</div></div>`;
  app.innerHTML = html;
  requestAnimationFrame(() => { app.classList.remove('content-enter'); void app.offsetWidth; app.classList.add('content-enter'); });

  // ★ 恢复这篇自己的阅读位置。没读过 → 记忆为 0 → 什么也不做（innerHTML 已归零）。
  //   放在这里而不是调用方：缓存命中、fetch 回来、重新加载三条路径都会经过本函数，
  //   只写一处就不会漏。
  if (typeof restoreArticleScroll === 'function') {
    restoreArticleScroll(articleReaderContainerKey(currentArticleIndex));
  }

  // ★ 目录放在**恢复阅读位置之后**：它的"当前高亮"要按恢复后的位置算，
  //   否则每次进来都会先亮第一条、再跳一下。
  articleTocSetup(app, article, htmlContent);

  // 从文章搜索结果点进来的：正文/TOC 都就绪后，滚到命中处并闪一下
  const hitTerm = pendingArticleSearchTerm;
  pendingArticleSearchTerm = '';
  if (hitTerm) setTimeout(function () { revealArticleSearchHit(hitTerm); }, 60);
}

// ==================== ★★★ 文章目录（TOC）★★★ ====================
// 用户要求（原话）：
//   · "文章板块有一些长文章，我在想能不能做一个目录点击跳转（同时目前滚动到哪里就哪里高亮）"；
//   · "这就需要文章板块的 html 代码里有类似于 <h1><h2><h3><h4> 这样的标签，其他的标签不视为标题"；
//   · "现在文章两侧不是有宽度是空白的吗，这些地方就可以用来放跳转的目录"；
//   · "目录按照标题的层级缩进，例如一篇文章同时含有 <h1><h2><h4> 那就是 <h1> 为不缩进，
//      <h2> 缩进一下，<h4> 缩进两下（注意不是四下）"；
//   · "其中文章标题"中国代印之阿尔巴尼亚列克"无条件识别为 <h1> 类型（即便没有用这样的标签）"；
//   · "注意点击跳转的时候不要突变，应该滚动到目标位置"。
//
// 三条口径，别改错：
//   ① 只认原生 <h1>~<h6>。别的标签一律不算标题 —— 所以目录**不看** .overview-header 那种
//      "样式上的大标题"，也不看阿尔巴尼亚那篇开头那种 `<b><span style="font-size:1.1em">`。
//   ② 缩进 = **这篇里出现过的标题级别**排序之后的名次，而不是级别本身（用户特意强调"不是四下"）：
//      h1/h2/h4 → 0/1/2 级；只写了 h4 的文章，h4 就是第 0 级、不缩进 —— 中间级别缺失不留空档。
//   ③ 文章标题无条件算第 0 级条目（用户点名要求）：它没有 <h1> 标签，但必须是目录第一条，
//      点它回到文章开头。它**也参与**②的排序，否则"只写 h4 的文章"里 h4 会被算成第 0 级。
const ARTICLE_TOC_TAGS = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6'];
let articleTocState = null;      // { items, scroller, onScroll, raf, nav, list, fitWidth, btn }
// ★ "点别处收起手机面板"那个 document 监听只挂一次（模块级；挂在函数里会每次换文章都多挂一个）。
document.addEventListener('click', function () {
  const st = articleTocState;
  if (!st || !st.nav || !st.nav.classList.contains('toc-open')) return;
  st.nav.classList.remove('toc-open');
  if (st.btn) st.btn.classList.remove('active');
});

// 把正文里的标题收成目录数据。返回 null = 这篇没有原生标题（只有标题那一条的目录没有意义）。
function articleTocCollect(reader, article) {
  if (!reader) return null;
  const heads = Array.prototype.slice.call(reader.querySelectorAll('h1, h2, h3, h4, h5, h6'));
  if (!heads.length) return null;
  const title = String((article && article.title) || '').trim();
  const present = [];
  heads.forEach(h => {
    const lv = ARTICLE_TOC_TAGS.indexOf(h.tagName);
    if (lv >= 0 && present.indexOf(lv) < 0) present.push(lv);
  });
  if (present.indexOf(0) < 0) present.push(0);     // 文章标题无条件算一级（口径③）
  present.sort((a, b) => a - b);
  const items = [];
  if (title) items.push({ label: title, rank: 0, el: null, id: '' });
  heads.forEach((h, i) => {
    const label = String(h.textContent || '').replace(/\s+/g, ' ').trim();
    if (!label) return;                            // 空标题不进目录（点进去也不知道去哪）
    // ★ 文章标题已经作为第一条无条件进目录了（口径③）：正文里若**真的**写了 <h1> 而且文字
    //   与文章标题一模一样，别再出一条 —— 用户说的是"即便没有用这样的标签也算"，不是"要两条"。
    if (h.tagName === 'H1' && title && label === title) return;
    let id = h.id;
    if (!id) { id = 'article-toc-' + i; h.id = id; }
    items.push({ label: label, rank: present.indexOf(ARTICLE_TOC_TAGS.indexOf(h.tagName)), el: h, id: id });
  });
  if (items.length < 2) return null;               // 只剩"文章标题"一条时不摆目录
  return { items: items };
}

function articleTocSetup(app, article, content) {
  // 换文章/重新渲染时先把上一份收干净：滚动监听挂在**容器**上，不清就会越挂越多
  if (articleTocState && articleTocState.scroller && articleTocState.onScroll) {
    try { articleTocState.scroller.removeEventListener('scroll', articleTocState.onScroll); } catch (e) { }
    if (articleTocState.raf) { try { cancelAnimationFrame(articleTocState.raf); } catch (e) { } }
  }
  if (articleTocState && articleTocState.fitWidth) {
    try { window.removeEventListener('resize', articleTocState.fitWidth); } catch (e) { }
  }
  articleTocState = null;
  if (!app) return;
  const layout = app.querySelector('.article-layout');
  const side = app.querySelector('.article-side');
  const reader = app.querySelector('.article-reader');
  if (!layout || !side || !reader) return;
  const info = articleTocCollect(reader, article);
  if (!info) return;
  const scroller = getRenderContainer();
  if (!scroller) return;

  const nav = document.createElement('nav');
  nav.className = 'article-toc';
  nav.setAttribute('aria-label', '文章目录');
  const head = document.createElement('div');
  head.className = 'article-toc-title';
  head.textContent = '目录';
  nav.appendChild(head);
  const list = document.createElement('div');
  list.className = 'article-toc-list';
  info.items.forEach(function (it, i) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'article-toc-item';
    b.setAttribute('data-rank', String(it.rank));
    // 缩进量走 CSS 变量：样式里算，JS 不拼内联 padding（暗色/窄屏都能一处改）
    b.style.setProperty('--toc-indent', String(it.rank));
    b.title = it.label;
    b.textContent = it.label;
    b.addEventListener('click', function () { articleTocGoTo(i); });
    list.appendChild(b);
  });
  nav.appendChild(list);
  nav.style.display = 'none';                      // 先量完再显示，避免量到"目录已经把正文挤窄"的中间态
  side.appendChild(nav);                           // ★ 放在那两个按钮**下面**（同一列）

  articleTocState = { items: info.items, scroller: scroller, onScroll: null, raf: 0, nav: nav, list: list };
  // ★ 目录栏的宽度 = 上面那排按钮宽度的 **1.5 倍**（用户："应该是 ← 返回文章列表 /
  //   ⟳ 重新加载 这两个按钮的宽度的 1.5 倍"）：量第一个按钮的左边缘到最后一个按钮的
  //   右边缘（两个按钮并排，中间间距一起算），再乘 1.5。
  //   左列是绝对定位浮在空白上的（见 layout.css），所以这个宽度**不会推动正文** ——
  //   用户同一句里还要求"文章本体不用移动位置"。
  const fitWidth = function () {
    if (!nav.isConnected) return;
    const bar = side.querySelector('.back-bar');
    const btns = bar ? bar.querySelectorAll('.back-btn') : null;
    if (!btns || !btns.length) return;
    const a = btns[0].getBoundingClientRect();
    const b = btns[btns.length - 1].getBoundingClientRect();
    const w = Math.round((b.right - a.left) * 1.5);
    if (w > 0) nav.style.width = w + 'px';
  };
  fitWidth();
  window.addEventListener('resize', fitWidth);
  articleTocState.fitWidth = fitWidth;

  // ★★★ 手机/窄屏的另一套目录 ★★★
  // 用户："手机上这样的目录会有问题，你看看怎么处理比较好"、"因为手机太窄了"，
  // 同时明确"电脑上的不要改"。所以窄屏不再沿用"站在正文两侧空白里"那套，而是：
  // 一个浮起来的「目录」按钮 + 点开的面板；样式全在 layout.css 的窄屏媒体查询里，
  // 桌面（>1180px）下这两个元素被藏起来，**桌面那条路一个像素都不动**。
  // 这里只负责开关：点按钮开/关、点条目跳完自动收起、点别处收起（那条监听在模块级只挂一次）。
  const tocBtn = document.createElement('button');
  tocBtn.type = 'button';
  tocBtn.className = 'article-toc-btn';
  tocBtn.setAttribute('aria-label', '文章目录');
  tocBtn.textContent = '目录';
  tocBtn.addEventListener('click', function (e) {
    try { e.stopPropagation(); } catch (err) { }
    const open = nav.classList.toggle('toc-open');
    tocBtn.classList.toggle('active', open);
    if (open) articleTocSync();                    // 打开时按当前位置刷一次高亮
  });
  side.appendChild(tocBtn);
  // 点面板里的条目：articleTocGoTo 负责跳（平滑），这里只管窄屏下把面板收起来
  list.addEventListener('click', function () {
    if (!window.matchMedia || !window.matchMedia('(max-width: 820px)').matches) return;
    nav.classList.remove('toc-open');
    tocBtn.classList.remove('active');
  });
  articleTocState.btn = tocBtn;
  // ★ 滚动监听挂在真正的滚动容器上，用 rAF 节流（滚动事件每秒几十次，不节流会拖慢长文章）
  const onScroll = function () {
    if (!articleTocState) return;
    if (articleTocState.raf) return;
    articleTocState.raf = requestAnimationFrame(function () {
      if (!articleTocState) return;
      articleTocState.raf = 0;
      articleTocSync();
    });
  };
  articleTocState.onScroll = onScroll;
  scroller.addEventListener('scroll', onScroll, { passive: true });
  nav.style.display = '';
  articleTocSync();
  // 图片是懒加载的：它们撑开高度会让后面的标题整体下移，位置变了高亮也得跟着重算。
  // 监听放在正文上（图片都在正文里），一次渲染只挂一次。
  try {
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(function () { articleTocSync(); });
      ro.observe(reader);
      articleTocState.ro = ro;
    }
  } catch (e) { }
}

// 当前该亮哪一条：判定线以下的最后一个标题（滚到底时点亮最后一条）。
function articleTocSync() {
  const st = articleTocState;
  if (!st) return;
  const sc = st.scroller;
  const line = sc.getBoundingClientRect().top + 90;   // 留出"标题刚滚到上方"的一点余量
  let idx = 0;
  for (let i = 0; i < st.items.length; i++) {
    const el = st.items[i].el;
    if (!el) continue;
    if (el.getBoundingClientRect().top <= line) idx = i; else break;
  }
  if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4) idx = st.items.length - 1;
  articleTocActive(idx);
}

function articleTocActive(idx) {
  const st = articleTocState;
  if (!st || !st.list) return;
  const kids = st.list.children;
  for (let i = 0; i < kids.length; i++) {
    if (i === idx) kids[i].classList.add('active'); else kids[i].classList.remove('active');
  }
  // 目录本身太长时要看得到当前这条（只动目录自己的滚动，绝不碰页面/正文的滚动）
  const cur = kids[idx];
  if (cur && st.nav) {
    const top = cur.offsetTop, bottom = top + cur.offsetHeight;
    if (top < st.nav.scrollTop) st.nav.scrollTop = top - 8;
    else if (bottom > st.nav.scrollTop + st.nav.clientHeight) st.nav.scrollTop = bottom - st.nav.clientHeight + 8;
  }
}

function articleTocGoTo(i) {
  const st = articleTocState;
  if (!st) return;
  const sc = st.scroller;
  const it = st.items[i];
  let top = 0;
  if (it && it.el) {
    // 目标位置 = 标题相对滚动容器的偏移（不能用 offsetTop：它是相对最近的定位祖先，
    // 正文里有一堆 position:relative 的块，量出来会偏）
    top = it.el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
    top = Math.max(0, Math.round(top) - 8);
  }
  // ★ "不要突变"（用户明确要求）：一律平滑滚动。**不写 CSS 的 scroll-behavior** ——
  //   那会把"恢复上次阅读位置"那种一次性定位也变成动画（那条必须瞬时到位）。
  try { sc.scrollTo({ top: top, behavior: 'smooth' }); }
  catch (e) { sc.scrollTop = top; }
  articleTocActive(i);        // 点了立刻高亮，不等滚动结束（否则点了没反馈）
}


function closeArticleReader() {
  if (articleSearchFadeTimer) { clearTimeout(articleSearchFadeTimer); articleSearchFadeTimer = null; }
  // ★ 收口写 URL（返回列表 → 地址栏回到 #articles）
  try {
    closeArticleReaderInner();
  } finally {
    if (typeof syncRoute === 'function') syncRoute();
  }
}

function closeArticleReaderInner() {
  currentArticleView = VIEW.LIST;
  // 切换到列表时不重置滚动（保留原有位置）
  switchToCurrentContainer();
  renderArticleList(false); // 不重置滚动
  // ★ 再从滚动记忆兜一次底：renderArticleList(false) 读的是容器**当时**的 scrollTop，
  //   万一容器在中间被清过一次就量不到了，记忆里那份才是权威。
  if (typeof restoreArticleScroll === 'function') {
    restoreArticleScroll('articles_list');
  } else {
    const listContainer = getRenderContainer();
    if (articleState.listScrollY > 0) {
      requestAnimationFrame(() => {
        listContainer.scrollTop = articleState.listScrollY;
      });
    }
  }
}

function reloadArticle() {
  const article = collectedArticles[currentArticleIndex];
  if (!article) return;
  delete articleContentCache[article.contentPath];
  delete articlePlainTextCache[article.contentPath];
  openArticleReader(currentArticleIndex);
}
