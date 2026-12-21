(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.__agCsUsageCore = factory();
})(typeof globalThis < 'u' ? globalThis : window, () => {
  const fin = Number.isFinite, isA = Array.isArray, M = Math, mx = M.max, mn = M.min, fl = M.floor, rd = M.round, S = String;
  const isS = (v) => typeof v === 'string', isN = (v) => typeof v === 'number', isB = (v) => typeof v === 'bigint';
  const numOr = (v) => (isB(v) ? Number(v) : v), isObj = (v) => !!(v && typeof v === 'object');
  const toNum = (v) => { const n = isN(v) || isB(v) || isS(v) ? Number(v) : 0; return fin(n) ? n : 0; };
  const L8 = 'zh-CN,zh-TW,en,ja,ko,es,fr,de,tr,vi,pt-BR'.split(',');
  const resolveLang = (l) => {
    if (l === true) return 'zh-CN';
    const lo = S(l || '').trim().toLowerCase().replace(/_/g, '-');
    return !lo ? 'en' : /^(?:yue|zh)(?:$|-)/.test(lo) ? (lo[0] === 'z' && /tw|hk|mo|hant/.test(lo) ? 'zh-TW' : 'zh-CN') : /^(?:pt(?:$|-)|portugu[eê]s|portuguese)/.test(lo) ? 'pt-BR' : /^(?:vi(?:$|-)|vietnamese|ti[eế]ng\s*vi[eệ]t)/.test(lo) ? 'vi' : lo.match(/^(en|ja|ko|es|fr|de|tr)(?:$|-)/)?.[1] || 'en';
  };
  const pick8 = (arr, l) => { const i = L8.indexOf(resolveLang(l)); return arr[i >= 0 ? i : 2] ?? arr[2]; };
  const HOME_RANGES = 'all|0|全部,全部,All,全期間,전체,Todo,Tout,Alle,Tümü,Tất cả,Tudo;30d|30|30 天,30 天,30d,30日間,30일,30d,30j,30T,30 gün,30 ngày,30d;7d|7|7 天,7 天,7d,7日間,7일,7d,7j,7T,7 gün,7 ngày,7d'.split(';').map((s) => {
    const [id, d, ls] = s.split('|'), a = ls.split(',');
    return { id, days: +d, labelZh: a[0], labelEn: a[2], labels: Object.fromEntries(L8.map((k, i) => [k, a[i]])) };
  });

  const wrapTitle = (s, l, r) => (s[0] === l ? s : l + s + r);
  const HOME_BOOKS = `tao|7607|道德经|道德經|老子（道徳経）|Tao Te Ching
yellow|7778|黄色壁纸|黃色壁紙|黄色い壁紙|The Yellow Wallpaper
meta|27557|变形记|變形記|変身|Metamorphosis
jekyll|34713|化身博士||ジーキル博士とハイド氏|The Strange Case of Dr Jekyll and Mr Hyde
alice|37248|爱丽丝漫游奇境|愛麗絲夢遊仙境|不思議の国のアリス|Alice's Adventures in Wonderland
animal|39000|动物农场|動物農莊|動物農場|Animal Farm
carol|40306|圣诞颂歌|小氣財神|クリスマス・キャロル|A Christmas Carol
wild|42383|野性的呼唤|野性的呼喚|野生の呼び声|The Call of the Wild
time|42817|时间机器|時間機器|タイム・マシン|The Time Machine
oz|51004|绿野仙踪|綠野仙蹤|オズの魔法使い|The Wonderful Wizard of Oz
darkness|52163|黑暗之心||闇の奥|Heart of Darkness
faust|53930|浮士德||ファウスト|Faust
screw|57484|螺丝在拧紧|碧廬冤孽|ねじの回転|The Turn of the Screw
aesop|60707|伊索寓言||イソップ寓話|Aesop's Fables
peter|63821|彼得·潘|小飛俠彼得潘|ピーター・パン|Peter Pan
gatsby|65763|了不起的盖茨比|大亨小傳|グレート・ギャツビー|The Great Gatsby
prince|66670|君主论|君王論|君主論|The Prince
invisible|68163|隐形人|隱形人|透明人間|The Invisible Man
andersen|73931|安徒生童话|安徒生童話|アンデルセン童話集|Andersen's Fairy Tales
worlds|80168|世界大战|世界大戰|宇宙戦争|The War of the Worlds
beyond|89836|善恶的彼岸|善惡的彼岸|善悪の彼岸|Beyond Good and Evil
whitefang|96418|白牙||白い牙|White Fang
meditations|96973|沉思录|沉思錄|自省録|Meditations
frankenstein|97886|弗兰肯斯坦|科學怪人|フランケンシュタイン|Frankenstein
stone|100000|哈利·波特与魔法石|哈利波特：神秘的魔法石|ハリー・ポッターと賢者の石|Harry Potter and the Philosopher's Stone
dorian|106339|道林·格雷的画像|格雷的畫像|ドリアン・グレイの肖像|The Picture of Dorian Gray
tolive|115000|活着|活著|生きる|To Live
hobbit|123000|霍比特人|哈比人歷險記|ホビットの冒険|The Hobbit
grimm|132467|格林童话|格林童話|グリム童話集|Grimms' Fairy Tales
1984|136278|一九八四||1984年|Nineteen Eighty-Four
sherlock|138725|福尔摩斯冒险史|福爾摩斯冒險史|シャーロック・ホームズの冒険|The Adventures of Sherlock Holmes
gulliver|138958|格列佛游记|格列佛遊記|ガリヴァー旅行記|Gulliver's Travels
walden|152659|瓦尔登湖|湖濱散記|ウォールデン 森の生活|Walden
crusoe|153596|鲁滨逊漂流记|魯賓遜漂流記|ロビンソン・クルーソー|Robinson Crusoe
huck|154263|哈克贝利·费恩历险记|頑童歷險記|ハックルベリー・フィンの冒険|Adventures of Huckleberry Finn
divine|157765|神曲||神曲|The Divine Comedy
bovary|159575|包法利夫人||ボヴァリー夫人|Madame Bovary
zarathustra|161488|查拉图斯特拉如是说|查拉圖斯特拉如是說|ツァラトゥストラはこう語った|Thus Spoke Zarathustra
pride|171701|傲慢与偏见|傲慢與偏見|高慢と偏見|Pride and Prejudice
odyssey|173150|奥德赛|奧德賽|オデュッセイア|The Odyssey
twocities|187333|双城记|雙城記|二都物語|A Tale of Two Cities
threebody|202000|三体|三體|三体|The Three-Body Problem
dracula|213648|德古拉||ドラキュラ|Dracula
expectations|252176|远大前程|孤星血淚|大いなる遺産|Great Expectations
janeeyre|256179|简·爱|簡·愛|ジェイン・エア|Jane Eyre
republic|279539|理想国|理想國|国家|The Republic
crime|285009|罪与罚|罪與罰|罪と罰|Crime and Punishment
leviathan|304696|利维坦|利維坦|リヴァイアサン|Leviathan
moby|306522|白鲸|白鯨記|白鯨|Moby-Dick
darkforest|307000|三体Ⅱ·黑暗森林|三體Ⅱ·黑暗森林|三体II 黒暗森林|The Dark Forest
deathsend|336000|三体Ⅲ·死神永生|三體Ⅲ·死神永生|三体III 死神永生|Death's End
anna|481659|安娜·卡列尼娜||アンナ・カレーニナ|Anna Karenina
karamazov|487590|卡拉马佐夫兄弟|卡拉馬佐夫兄弟|カラマーゾフの兄弟|The Brothers Karamazov
quixote|574243|堂吉诃德|唐吉訶德|ドン・キホーテ|Don Quixote
lotr|625000|魔戒||指輪物語|The Lord of the Rings
kingdoms|638009|三国演义|三國演義|三国志演義|Romance of the Three Kingdoms
montecristo|651128|基督山伯爵|基督山恩仇記|モンテ・クリスト伯|The Count of Monte Cristo
warpeace|769001|战争与和平|戰爭與和平|戦争と平和|War and Peace
journeywest|783200|西游记|西遊記|西遊記|Journey to the West
miserables|801791|悲惨世界|悲慘世界|レ・ミゼラブル|Les Misérables
redchamber|903956|红楼梦|紅樓夢|紅楼夢|Dream of the Red Chamber
watermargin|958242|水浒传|水滸傳|水滸伝|Water Margin
ordinary|998000|平凡的世界||平凡な世界|Ordinary World
harrypotter|1409000|《哈利·波特》全集|《哈利波特》全集|『ハリー・ポッター』全巻|the entire Harry Potter series
losttime|1647000|追忆似水年华|追憶似水年華|失われた時を求めて|In Search of Lost Time`.split('\n').map((row) => {
    const [key, tk, z0, t0, j0, en] = row.split('|');
    const zh = wrapTitle(z0, '《', '》');
    return { key, tokens: +tk, zh, zhTW: t0 ? wrapTitle(t0, '《', '》') : zh, ja: wrapTitle(j0, '『', '』'), en };
  });

  const hBkT = (b, l) => (!b ? '' : (l = resolveLang(l), l === 'zh-CN' ? b.zh : l === 'zh-TW' ? b.zhTW || b.zh : l === 'ja' ? b.ja || b.en : b.en));
  const pad2 = (v) => (v < 10 ? '0' + v : S(v));
  const hDayK = (date) => { const d = date instanceof Date ? date : new Date(numOr(date)); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
  const hRngS = (days, now) => { if (!days) return null; const s = now ? new Date(now.getTime()) : new Date(); s.setHours(0, 0, 0, 0); s.setDate(s.getDate() - days + 1); return hDayK(s); };
  const fmtHC = (c) => S(rd(toNum(c))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fmtHH = (hour, langOrZh) => {
    const h = ((fl(toNum(hour)) % 24) + 24) % 24, h12 = h % 12 || 12, pm = h >= 12 ? 1 : 0, l = resolveLang(langOrZh);
    if (l === 'fr') return h + 'h';
    if (l === 'de') return h + ' Uhr';
    if (l === 'es' || l === 'tr' || l === 'vi' || l === 'pt-BR') return h + ':00';
    if (l === 'en') return h12 + (pm ? ' PM' : ' AM');
    const [a, b, s] = pick8(['上午 |下午 | 点', '上午 |下午 | 點', '', '午前 |午後 | 時', '오전 |오후 |시', '', '', '', '', '', ''], l).split('|');
    return (pm ? b : a) + h12 + s;
  };
  const tsToMs = (ts) => {
    if (!ts) return 0;
    if (isN(ts)) return fin(ts) ? ts : 0;
    if (isS(ts) || isB(ts)) {
      const p = isS(ts) ? Date.parse(ts) : NaN;
      if (p > 0) return p;
      const n = toNum(ts);
      return n > 0 ? (n > 1e11 ? n : n * 1000) : 0;
    }
    const s = toNum(ts.seconds);
    return s > 0 ? s * 1000 + fl(toNum(ts.nanos) / 1e6) : 0;
  };
  const cleanM = (val) => {
    const d = S(val?.responseModelFull || val?.responseModel || val?.modelDisplayName || val?.selectedModel || val?.modelName || '').trim();
    if (d) return d;
    const m = val?.model, ms = isS(m) ? m.trim() : '';
    return ms ? (/^\d+$/.test(ms) ? 'Model #' + ms : ms) : m ? 'Model #' + m : 'unknown';
  };
  const eqId = (a, b) => !!(a && b && S(a).trim().toLowerCase() === S(b).trim().toLowerCase());
  const pickS = (...a) => S(a.find(Boolean) || '').trim();
  const isSub = (sum, selfId) => {
    if (!isObj(sum)) return false;
    const s = pickS(selfId, sum.cascadeId, sum.id), m = sum.trajectoryMetadata || {}, p = pickS(m.parentConversationId, sum.parentConversationId, sum.parentId), r = pickS(m.rootConversationId, sum.rootConversationId, sum.rootId);
    return !!((p && !eqId(p, s)) || (s && r && !eqId(r, s)) || toNum(m.nestingDepth) > 0 || (sum.subagent === true && !eqId(p, s) && !eqId(r, s)));
  };
  const normWs = (raw) => { let s = S(raw || '').trim(); if (!s) return ''; try { s = decodeURIComponent(s.replace(/^file:\/\//i, '')); } catch {} return s.replace(/[\\/]+$/, '').split(/[\\/]/).filter(Boolean).pop() || ''; };
  const extWs = (sum, traj) => {
    if (isS(sum?.workspace) && sum.workspace.trim()) return normWs(sum.workspace);
    const tm = sum?.trajectoryMetadata, ws = sum?.workspaces || tm?.workspaces || traj?.metadata?.workspaces, f = isA(ws) ? ws[0] : null;
    return normWs(f?.workspaceFolderAbsoluteUri || f?.gitRootAbsoluteUri || f?.uri || f?.path || sum?.workspaceUri || sum?.workspacePath || tm?.workspaceUri || '');
  };
  const extPar = (sum, traj, selfId) => {
    const s = pickS(selfId, sum?.cascadeId, sum?.id, traj?.cascadeId), tm = sum?.trajectoryMetadata, p = pickS(tm?.parentConversationId, sum?.parentConversationId, sum?.parentId, traj?.metadata?.parentConversationId);
    if (p) return eqId(p, s) ? '' : p;
    const r = pickS(tm?.rootConversationId, sum?.rootConversationId, sum?.rootId);
    return r && s && !eqId(r, s) ? r : '';
  };

  const M_KEYS = 'input,output,cacheRead,cacheWrite,total,calls'.split(',');
  const mkMod = () => Object.fromEntries(M_KEYS.map((k) => [k, 0]));
  const mkDay = () => ({ ...mkMod(), hours: new Array(24).fill(0), models: {} });
  const addHrs = (t, s) => {
    if (isA(s)) for (let h = 0; h < 24; h++) t[h] += toNum(s[h]);
    else if (s) for (const k in s) { const h = +k; if (h >= 0 && h < 24) t[h] += toNum(s[k]); }
  };

  const hGrid = (dayTotalsMap, nowDate) => {
    const today = nowDate ? new Date(nowDate.getTime()) : new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(today);
    start.setDate(start.getDate() - 181);
    start.setDate(start.getDate() - start.getDay());
    const cells = [];
    let peak = 0;
    for (const cur = new Date(start); cur <= today; cur.setDate(cur.getDate() + 1)) {
      const key = hDayK(cur), tokens = toNum(dayTotalsMap[key]);
      if (tokens > peak) peak = tokens;
      cells.push({ date: key, tokens, level: 0 });
    }
    for (const c of cells) if (c.tokens > 0 && peak > 0) c.level = mx(1, mn(5, M.ceil((c.tokens / peak) * 5)));
    return { cells, peak };
  };

  const L8_T = `你的 Token 用量相当于 {c} 本{t}。|您的 Token 用量相當於 {c} 本{t}。|You've used ~{c}× the tokens in {t}.|消費トークン数は{t} {c} 冊分に相当します。|사용한 토큰은 {t} 약 {c}권 분량입니다.|Has usado ~{c}× los tokens de {t}.|Vous avez utilisé ~{c}× les tokens de {t}.|Verbraucht: ~{c}× die Token von {t}.|Yaklaşık {c} adet {t} kadar token kullandınız.|Bạn đã dùng lượng token tương đương ~{c}× cuốn {t}.|Você usou ~{c}× os tokens de {t}.
预计 {e}后耗尽|預計 {e}後耗盡|Est. empty in {e}|約{e}で枯渇予測|약 {e} 후 소진|Se agota en ~{e}|Vide dans ~{e}|Leer in ~{e}|Tahmini {e} içinde biter|Dự kiến cạn sau {e}|Esgota em ~{e}
{e}后重置 · 预计结余 {p}%|{e}後重設 · 預計結餘 {p}%|Resets in {e} · Est. {p}% left|{e}後に更新 · 予測残 {p}%|{e} 후 초기화 · 예상 잔여 {p}%|Reinicio en {e} · Est. {p}%|Reset dans {e} · Est. {p}%|Reset in {e} · Ca. {p}%|{e} sonra yenilenir · Tahmini %{p} kalır|Làm mới sau {e} · Dự kiến còn {p}%|Renova em {e} · Est. {p}% restante
模型配额|模型配額|Quota Pool|クォータ|할당량 풀|Cuota|Quota|Kontingent|Kota Havuzu|Quota|Grupo de Cota
即将刷新|即將重設|Refreshing|間もなく更新|곧 초기화|Actualizando|Actualisation|Aktualisiert|Yenileniyor|Đang làm mới|Atualizando
提前耗尽|提前耗盡|Depleting early|早期枯渇予測|조기 소진 예상|Se agota pronto|Épuisement rapide|Bald erschöpft|Erken tükeniyor|Sắp cạn sớm|Esgotando cedo
配速偏紧|配速偏緊|Burning fast|消費やや速め|소모 빠름|Consumo rápido|Conso rapide|Hoher Verbrauch|Hızlı tüketim|Tiêu thụ nhanh|Consumo rápido
配额充裕|配額充裕|On track|ペース良好|정상 페이스|En rango|Dans les temps|Im Plan|Normal tempo|Ổn định|No ritmo
待命充裕|待命充裕|Standby|待機中|대기 중|En espera|En veille|Bereit|Beklemede|Sẵn sàng|Em espera
你的计费 Token 用量相当于 {c} 本{t}。|您的計費 Token 用量相當於 {c} 本{t}。|Your billable token usage equals ~{c}× {t}.|課金トークン使用量は{t} {c} 冊分に相当します。|과금 토큰 사용량은 {t} 약 {c}권 분량입니다.|Tu uso de tokens facturables equivale a ~{c}× {t}.|Vos jetons facturés équivalent à ~{c}× {t}.|Dein berechneter Token-Verbrauch entspricht ~{c}× {t}.|Ücretli token kullanımınız yaklaşık {c} adet {t} değerindedir.|Lượng token tính phí tương đương ~{c}× cuốn {t}.|Seu uso de tokens cobráveis equivale a ~{c}× {t}.`.split('\n').map((s) => s.split('|'));
  const t8 = (i, l) => pick8(L8_T[i], l);

  // ── v0.9.1 Unified Quota Pools (Gemini + Claude / GPT) & Linear Depletion Forecast ──
  const Q_CL = /claude|anthropic|gpt|openai/i, Q_GM = /gemini|google|neon|carbon|hydrogen|argon|helium|orchestrator|wtu/i;
  const qKindOf = (s) => (Q_CL.test(s) ? 'claude' : Q_GM.test(s) ? 'gemini' : '');
  const quotaGroupKind = (g) => (!isObj(g) ? 'other' : qKindOf([g.id, g.groupId, g.name, g.label, g.displayName, g.windows?.['5h']?.id || g.fiveHour?.id, g.windows?.weekly?.id || g.weekly?.id].join(' ')) || (g.description && qKindOf(g.description)) || 'other');
  const Q_KIND_LBL = { claude: 'Claude / GPT', gemini: 'Gemini' };
  const quotaRemaining = (b, nowMs = Date.now()) => {
    if (!isObj(b) || b.available === false || b.disabled === true) return null;
    const nowV = numOr(nowMs), now = fin(nowV) ? nowV : Date.now(), t = b.resetAt ?? b.resetTime, r0 = numOr(t);
    const rMs = isN(r0) ? (r0 > 1e11 ? r0 : r0 * 1000) : isS(t) && t.trim() ? (/^\d+(?:\.\d+)?$/.test(t.trim()) ? (+t > 1e11 ? +t : +t * 1000) : Date.parse(t)) : isObj(t) && t.seconds != null ? Number(t.seconds) * 1000 : NaN;
    if (b.expired === true || (fin(rMs) && rMs <= now)) return 1;
    const r = numOr(b.remaining ?? b.remainingFraction), n = isN(r) ? r : isS(r) && r.trim() ? Number(r) : NaN;
    return fin(n) ? mx(0, mn(1, n)) : null;
  };
  const quotaWindows = (g) => (isObj(g) ? [['5h', g.windows?.['5h'] || g.fiveHour], ['weekly', g.windows?.weekly || g.weekly]].filter(([, b]) => b && quotaRemaining(b) !== null) : []);
  const ETA_U = '天|小时|分|分钟|,天|小時|分|分鐘|,d|h|m|m| ,日|時間|分|分|,일|시간|분|분| ,d|h|m|m| ,j|h|m|m| ,T|Std|m|m| ,g|sa|dk|dk| , ngày| giờ| phút| phút| ,d|h|m|min| '.split(',');
  const fmtEtaSec = (s, l) => {
    const d = fl(s / 86400), h = fl((s % 86400) / 3600), m = fl((s % 3600) / 60), u = pick8(ETA_U, l).split('|');
    return d > 0 ? `${d}${u[0]}${u[4]}${h}${u[1]}` : h > 0 ? `${h}${u[1]}${u[4]}${m}${u[2]}` : `${mx(1, m)}${u[3]}`;
  };
  const shortEta = (ms, l) => { l = resolveLang(l); const v = numOr(ms); return v > 0 && fin(v) ? fmtEtaSec(mx(1, rd(v / 1000)), l) : t8(4, l); };
  const quotaForecast = (bucket, windowKey, nowMs = Date.now()) => {
    const rem = quotaRemaining(bucket, nowMs);
    if (rem === null) return null;
    const now = numOr(nowMs), spanMs = windowKey === 'weekly' ? 6048e5 : 18e6, r0 = numOr(bucket?.resetAt ?? bucket?.resetTime);
    const resetMs = isN(r0) ? (r0 > 1e11 ? r0 : r0 * 1000) : (tsToMs(r0) || NaN);
    const mk = (endRemaining, forecastDrop, willExhaust, exhaustInMs, paceRatio, status, resetAtMs, resetInMs) => ({ window: windowKey, remaining: rem, endRemaining, forecastDrop, willExhaust, exhaustInMs, paceRatio, status, resetAtMs, resetInMs });
    if (!fin(resetMs) || resetMs <= now) return mk(rem, 0, false, null, 0, rem < 1 ? 'ok' : 'idle', fin(resetMs) ? resetMs : null, 0);
    const leftMs = mx(0, mn(spanMs, resetMs - now)), elapsedMs = mx(0, spanMs - leftMs), used = mx(0, 1 - rem);
    if (used < 0.005 || elapsedMs < 18e4) return mk(rem, 0, rem <= 0.005, rem <= 0.005 ? 0 : null, 0, rem <= 0.005 ? 'exhaust' : 'idle', resetMs, leftMs);
    const burn = used / mx(elapsedMs, windowKey === 'weekly' ? 72e5 : 9e5), endRem = mx(0, mn(rem, rem - burn * leftMs));
    const ideal = spanMs > 0 ? elapsedMs / spanMs : 0, pace = ideal > 0.02 ? used / ideal : used / 0.02, toZero = burn > 0 ? rem / burn : Infinity;
    const exh = rem <= 0.01 || (toZero < leftMs * 0.95 && used >= 0.06);
    return mk(endRem, mx(0, rem - endRem), exh, fin(toZero) && exh ? mx(0, rd(toZero)) : null, +pace.toFixed(2), exh ? 'exhaust' : pace > 1.18 && used >= 0.05 ? 'tight' : used < 0.01 ? 'idle' : 'ok', resetMs, leftMs);
  };
  const durSec = (d) => (!d ? 0 : isObj(d) ? toNum(d.seconds) + toNum(d.nanos) / 1e9 : toNum(d));
  const tsSec = (ts) => (!ts ? 0 : isS(ts) ? (fin(Date.parse(ts)) ? Date.parse(ts) / 1000 : toNum(ts)) : durSec(ts));
  const Q_IDX = { exhaust: 5, tight: 6, ok: 7, idle: 8 };
  const ROLLUP_ALIAS = { model_placeholder_m318: 'Gemini 3.8 Flash (High)', model_placeholder_m319: 'Gemini 3.8 Flash (Medium)', model_placeholder_m320: 'Gemini 3.8 Flash (Low)', model_placeholder_m427: 'Gemini Carbon (High)', model_placeholder_m535: 'Gemini Neon (XHigh)', model_placeholder_m35: 'Claude Sonnet 4.6 (Thinking)', model_placeholder_m26: 'Claude Opus 4.6 (Thinking)', model_openai_gpt_oss_120b_medium: 'GPT-OSS 120B (Medium)' };
  const capW = (w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : '');
  const fmtEff = (e) => (!e || e === 'n' || e === 'tiered' || e === 'default' ? '' : e === 'xhigh' ? 'XHigh' : e === 'extra-high' ? 'Extra High' : capW(e));
  const normRollupModel = (raw) => {
    if (!isS(raw) || !raw) return S(raw || 'Unknown');
    const t = raw.trim();
    if (!t) return 'Unknown';
    const al = ROLLUP_ALIAS[t.toLowerCase()];
    if (al) return al;
    const cl = t.replace(/\s*\[\s*\d+(?:\.\d+)?\s*[km](?:-context)?\s*\]/ig, '').trim();
    const n = cl.toLowerCase().replace(/^model[-_]+(?!placeholder)/, '').replace(/(\d)[._-](\d)/g, '$1.$2').replace(/[\s()_]+/g, '-').replace(/(?:^|-)tiered(?=-|$)/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
    let m = n.match(/^gemini-(3(?:\.\d+)?|2\.5)-(flash-lite|flash|pro|ultra|lite)(?:-(n|xhigh|extra-high|extra|high|medium|low|thinking|default))?(?:-[a-z])?$/);
    if (m) { const f = m[2].split('-').map(capW).join(' '), e = fmtEff(m[3]); return `Gemini ${m[1]} ${f}${e ? ` (${e})` : ''}`; }
    m = n.match(/^gemini-(?:4-)?(neon|carbon|argon|hydrogen|helium|pro|flash|ultra|lite)(?:-(?:[a-z]-)?(xhigh|extra-high|extra|high|medium|low|thinking|default|n)(?:-[a-z])?|-[a-z])?$/);
    if (m) { const e = fmtEff(m[2]); return `Gemini ${capW(m[1])}${e ? ` (${e})` : ''}`; }
    m = n.match(/^gemini-4(?:\.\d+)?(?:-(n|xhigh|extra-high|extra|high|medium|low|thinking|default))?$/);
    if (m) { const e = fmtEff(m[1]); return `Gemini 4${e ? ` (${e})` : ''}`; }
    m = n.match(/^claude-(sonnet|opus|haiku)-(\d+(?:\.\d+)?)(?:-(thinking|extra-high|xhigh|high|medium|low|max))?(?:-\d{8})?$/);
    if (m) { const e = fmtEff(m[3]); return `Claude ${capW(m[1])} ${m[2]}${e ? ` (${e})` : ''}`; }
    return t;
  };

  return {
    HOME_CHART_DAYS: 30, HOME_MODEL_ROWS: 6, HOME_RANGES, HOME_BOOKS,
    resolveLang, homeDayKey: hDayK, formatHomeCount: fmtHC, formatHomeHour: fmtHH,
    isSubagentSummary: isSub, extractWorkspaceId: extWs, homeHeatGrid: hGrid, quotaGroupKind, quotaRemaining, quotaWindows, shortEta, quotaForecast, durSec, tsSec,
    analyzeTrajectoryForUsage: (t0, s0, cid) => {
      const t = t0?.response?.trajectory || t0?.trajectory || t0 || {}, st = isA(t.steps) ? t.steps : [], gmL = isA(t.generatorMetadata) ? t.generatorMetadata : [], sTm = new Map();
      for (let i = 0; i < st.length; i++) { const ms = tsToMs(st[i]?.metadata?.createdAt || st[i]?.createdAt); if (ms > 0) sTm.set(i, ms); }
      const cMs = tsToMs(s0?.createdTime) || tsToMs(t?.metadata?.createdAt) || 0, lMs = tsToMs(s0?.lastModifiedTime) || 0, fbMs = lMs || cMs || 0;
      const span = mx(1, toNum(s0?.stepCount ?? t0?.numTotalSteps ?? st.length ?? 1)), days = {};
      let calls = 0;
      for (const gm of gmL) {
        const val = gm?.metadata?.value || gm?.chatModel, u = val && (val.usage || val.retryInfos?.[val.retryInfos.length - 1]?.usage || gm?.usage);
        if (!u) continue;
        const i0 = toNum(u.inputTokens), cr = toNum(u.cacheReadTokens), cw = toNum(u.cacheWriteTokens), o0 = toNum(u.outputTokens), tot = i0 + cr + cw + o0;
        if (tot <= 0 && !i0 && !o0) continue;
        calls += 1;
        const sI = isA(gm.stepIndices) ? gm.stepIndices : [];
        let ts = 0;
        for (const idx of sI) if ((ts = sTm.get(numOr(idx)) || 0)) break;
        if (!ts) {
          const cm = tsToMs(val?.chatStartMetadata?.createdAt);
          ts = cm > 0 ? cm : !st.length && cMs > 0 && lMs > cMs && sI.length > 0 ? rd(cMs + mn(1, mx(0, toNum(sI[0]) / span)) * (lMs - cMs)) : fbMs;
        }
        if (!ts) continue;
        const d = new Date(ts), day = days[hDayK(d)] ||= mkDay(), mod = day.models[cleanM(val)] ||= mkMod();
        for (const o of [day, mod]) { o.calls += 1; o.input += i0; o.output += o0; o.cacheRead += cr; o.cacheWrite += cw; o.total += tot; }
        day.hours[d.getHours()] = (day.hours[d.getHours()] || 0) + 1;
      }
      return {
        cascadeId: S(cid || t.cascadeId || ''),
        stepCount: mx(toNum(s0?.stepCount), toNum(t0?.numTotalSteps), st.length),
        lastModifiedSec: toNum(s0?.lastModifiedSec) || toNum(s0?.lastModifiedTime?.seconds) || (lMs > 0 ? fl(lMs / 1000) : 0),
        gmCount: toNum(t0?.numTotalGeneratorMetadata ?? gmL.length),
        subagent: isSub(s0, cid), workspace: extWs(s0, t), parentId: extPar(s0, t, cid), calls, days,
      };
    },
    mergeUsageRecordDelta: (b0, d0, nm = {}) => {
      if (!b0?.days) return d0;
      const days = {};
      for (const src of [b0.days, d0?.days]) {
        for (const dk in src || {}) {
          const dd = src[dk];
          if (!dd) continue;
          const dst = days[dk] ||= mkDay();
          for (const k of M_KEYS) dst[k] += toNum(dd[k]);
          addHrs(dst.hours, dd.hours);
          for (const mk in dd.models || {}) if (dd.models[mk]) { const dm = dst.models[mk] ||= mkMod(); for (const k of M_KEYS) dm[k] += toNum(dd.models[mk][k]); }
        }
      }
      const cid = S(nm.cascadeId ?? d0?.cascadeId ?? b0.cascadeId ?? '');
      const p = S(nm.parentId ?? d0?.parentId ?? b0.parentId ?? '').trim(), r = S(nm.rootId ?? d0?.rootId ?? b0.rootId ?? '').trim();
      const sp = eqId(p, cid) || (!p && eqId(r, cid)), bp = eqId(b0.parentId, cid) || (!b0.parentId && eqId(b0.rootId || b0.rootConversationId, cid));
      return {
        cascadeId: cid, stepCount: toNum(nm.stepCount ?? d0?.stepCount ?? b0.stepCount ?? 0),
        lastModifiedSec: toNum(nm.lastModifiedSec ?? d0?.lastModifiedSec ?? b0.lastModifiedSec ?? 0),
        gmCount: toNum(nm.gmCount ?? d0?.gmCount ?? b0.gmCount ?? 0),
        subagent: sp ? false : Boolean(nm.subagent ?? d0?.subagent ?? (bp ? false : b0.subagent)),
        workspace: S(nm.workspace ?? d0?.workspace ?? b0.workspace ?? ''), parentId: sp ? '' : p, calls: toNum(b0.calls) + toNum(d0?.calls), days,
      };
    },
    aggregateUsageRollup: (recs, rId, bPk, zh, nowD, opts = {}) => {
      const list = isA(recs) ? recs : [], rObj = HOME_RANGES.find((r) => r.id === rId) || HOME_RANGES[0], st0 = hRngS(rObj.days, nowD);
      const inR = (d) => st0 === null || d >= st0, wsF = isS(opts?.workspace) && opts.workspace && opts.workspace !== 'all' ? opts.workspace : '', incA = opts?.includeArchived !== false;
      const metricMode = opts?.metricMode === 'billable' ? 'billable' : 'all';
      const pickTok = (o) => {
        if (!o) return 0;
        const tot = toNum(o.total);
        if (metricMode !== 'billable') return tot;
        return o.input != null || o.output != null || o.cacheWrite != null
          ? mx(0, toNum(o.input) + toNum(o.cacheWrite) + toNum(o.output))
          : mx(0, tot - toNum(o.cacheRead));
      };
      const byId = new Map();
      for (const r of list) if (r?.cascadeId) byId.set(r.cascadeId, r);
      const walk = (rec, fn) => { for (let c = rec, h = 0; c && h < 5; h++) { const v = fn(c); if (v) return v; if (!c.parentId || eqId(c.parentId, c.cascadeId)) break; c = byId.get(c.parentId); } return ''; };

      let totT = 0, mT = 0, subT = 0, totC = 0, totIn = 0, totCR = 0, hasA = false;
      const cc = [0, 0, 0, 0], sets = [new Set(), new Set(), new Set(), new Set()], actD = new Set();
      const hrs = new Array(24).fill(0), mTot = {}, dTot = {}, dMod = {}, wsM = {};

      for (let i = 0; i < list.length; i++) {
        const rec = list[i];
        if (!rec?.days) continue;
        const rid = rec.cascadeId || S(i), isC = !!rec._cold, cN = isC ? mx(1, toNum(rec._sc || 1)) : 1;
        const bump = (idx) => (isC ? (cc[idx] += cN) : sets[idx].add(rid));
        const isS0 = !!(rec.subagent && !eqId(rec.parentId, rec.cascadeId) && (rec.parentId || !eqId(rec.rootId || rec.rootConversationId, rec.cascadeId)));
        const isA0 = !!walk(rec, (c) => c.archived);
        if (!isS0 && isA0) hasA = true;
        const wsId = S(walk(rec, (c) => c.workspace) || ''), dKs = Object.keys(rec.days), okW = !wsF || wsId === wsF;
        if (!isS0 && isA0 && okW && dKs.some((dk) => inR(dk) && (toNum(rec.days[dk]?.total) > 0 || toNum(rec.days[dk]?.calls) > 0))) bump(2);
        if (!incA && isA0) continue;

        const wsE = wsId ? (wsM[wsId] ||= { id: wsId, tokens: 0, s: new Set(), c: 0 }) : null;
        let hitS = false, hitW = false;
        const cMod = isC && !isS0 ? new Set() : null;
        for (const dk of dKs) {
          const day = rec.days[dk];
          if (!day) continue;
          const rawDT = toNum(day.total), dT = pickTok(day), dC = toNum(day.calls), okR = inR(dk);
          if (wsE && okR) { wsE.tokens += dT; if (!isS0 && (rawDT > 0 || dC > 0)) isC ? (!hitW && (wsE.c += cN, hitW = true)) : wsE.s.add(rid); }
          if (!okW) continue;
          dTot[dk] = (dTot[dk] || 0) + dT;
          if (day.models) {
            for (const mId in day.models) {
              const mt = pickTok(day.models[mId]);
              if (metricMode !== 'billable' || mt > 0) { const dm = dMod[dk] ||= {}, nm = normRollupModel(mId); dm[nm] = (dm[nm] || 0) + mt; }
            }
          }
          if (!okR) continue;
          if (rawDT > 0 || dC > 0) { if (dk !== '1970-01-01') actD.add(dk); if (!hitS) { hitS = true; if (isS0) bump(3); else { bump(0); if (!isA0) bump(1); } } }
          totT += dT;
          if (isS0) subT += dT; else mT += dT;
          totC += dC;
          const dCR = toNum(day.cacheRead);
          totIn += toNum(day.input) + dCR + toNum(day.cacheWrite);
          totCR += dCR;
          addHrs(hrs, day.hours);
          for (const mId in day.models || {}) {
            const md = day.models[mId], nm = normRollupModel(mId), en = mTot[nm] ||= { id: nm, ...mkMod(), tokens: 0, subagentTokens: 0, s: new Set(), c: 0 }, mt = pickTok(md);
            for (const k of M_KEYS) if (k !== 'total') en[k] += toNum(md[k]);
            en.tokens += mt;
            if (isS0) en.subagentTokens += mt;
            else if (cMod) { if (!cMod.has(nm)) { cMod.add(nm); en.c += cN; } }
            else en.s.add(rid);
          }
        }
      }

      let bH = 0, hS = 0;
      for (let h = 0; h < 24; h++) { hS += hrs[h]; if (hrs[h] > hrs[bH]) bH = h; }
      const models = Object.values(mTot).map(({ s, c, ...m }) => { const inp = m.input + m.cacheRead + m.cacheWrite; return { ...m, cacheHitRate: inp > 0 ? m.cacheRead / inp : null, sessions: s.size + c }; }).sort((a, b) => b.tokens - a.tokens || b.calls - a.calls || a.id.localeCompare(b.id));
      const workspaces = Object.values(wsM).map((w) => ({ id: w.id, tokens: w.tokens, sessions: w.s.size + w.c })).filter((w) => w.tokens > 0 || w.sessions > 0).sort((a, b) => b.tokens - a.tokens || a.id.localeCompare(b.id));

      let funBook = null;
      if (totT > 0) {
        const pk = isN(bPk) && fin(bPk) ? mx(0, mn(0.999999, bPk)) : 0.07;
        let idx = mn(HOME_BOOKS.length - 1, fl(pk * HOME_BOOKS.length));
        while (idx >= 0 && totT < HOME_BOOKS[idx].tokens) idx -= 1;
        if (idx >= 0) { const b = HOME_BOOKS[idx], l = resolveLang(zh); funBook = t8(metricMode === 'billable' ? 9 : 0, l).replace('{c}', fmtHC(mx(1, rd(totT / b.tokens)))).replace('{t}', hBkT(b, l)); }
      }
      const cSt = hRngS(rObj.days > 0 && rObj.days < 30 ? rObj.days : 30, nowD);
      return {
        metricMode,
        sessions: sets[0].size + cc[0], activeSessions: sets[1].size + cc[1], archivedSessions: sets[2].size + cc[2], hasArchived: hasA, subagentSessions: sets[3].size + cc[3],
        calls: totC, tokens: totT, mainTokens: mT, subagentTokens: subT, totalInput: totIn, cacheReadTokens: totCR,
        cacheHitRate: totIn > 0 ? totCR / totIn : null, activeDays: actD.size,
        peakHour: hS > 0 ? fmtHH(bH, zh) : null, model: models[0]?.id || null,
        grid: hGrid(dTot, nowD), funBook, models,
        modelDays: Object.keys(dMod).filter((dk) => dk >= cSt).sort().map((dk) => ({ date: dk, models: dMod[dk] })),
        workspaces,
      };
    },
    homeRangeLabel: (r, l) => ((r = isS(r) ? HOME_RANGES.find((x) => x.id === r) || HOME_RANGES[0] : r) ? (r.labels && (r.labels[resolveLang(l)] ?? r.labels.en)) || r.labelEn || '' : ''),
    formatCompactTokens: (c) => { const v = toNum(c); for (const [b, u] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'k']]) { const s = rd((v / b) * 10) / 10; if (s >= 1) return s + u; } return S(rd(v)); },
    homeShortDateFormat: (l) => new Intl.DateTimeFormat(pick8('zh-CN,zh-TW,en-US,ja-JP,ko-KR,es-ES,fr-FR,de-DE,tr-TR,vi-VN,pt-BR'.split(','), l), { month: 'short', day: 'numeric' }),
    homeShortDate: (f, d) => { const p = S(d || '').split('-'); return p.length === 3 ? f.format(new Date(+p[0], +p[1] - 1, +p[2])) : S(d || ''); },
    quotaGroupLabel: (g, l) => Q_KIND_LBL[quotaGroupKind(g)] || S(g?.name || g?.id || '').trim() || t8(3, l),
    chooseQuotaGroup: (groups, models, sid) => {
      const list = isA(groups) ? groups.filter(isObj) : [];
      if (!list.length) return null;
      if (sid) { const hit = list.find((g) => g.id === sid || g.name === sid); if (hit) return hit; }
      const byK = (k) => list.find((g) => quotaGroupKind(g) === k), ms = (isA(models) ? models.join(' ') : S(models || '')).toLowerCase();
      return (/claude|anthropic|sonnet|opus|haiku|gpt|openai|o1|o3|o4/.test(ms) ? byK('claude') : /gemini|carbon|hydrogen|neon|argon|helium|orchestrator|pro|flash/.test(ms) ? byK('gemini') : null) || list.find((g) => quotaWindows(g).length > 0) || list[0];
    },
    groupQuotaPace: (group, langOrZh, nowMs = Date.now()) => {
      const l = resolveLang(langOrZh), forecasts = quotaWindows(group).map(([wk, b]) => quotaForecast(b, wk, nowMs)).filter(Boolean), rank = { exhaust: 3, tight: 2, ok: 1, idle: 0 };
      let primary = null;
      for (const f of forecasts) if (!primary || (rank[f.status] ?? 0) > (rank[primary.status] ?? 0)) primary = f;
      const status = primary ? primary.status : 'idle';
      const det = !primary ? '' : primary.willExhaust && primary.exhaustInMs !== null ? t8(1, l).replace('{e}', shortEta(primary.exhaustInMs, l)) : primary.resetInMs > 0 ? t8(2, l).replace('{e}', shortEta(primary.resetInMs, l)).replace('{p}', S(rd(primary.endRemaining * 100))) : '';
      return { status, label: t8(Q_IDX[status] ?? 8, l), detail: det, primary, forecasts };
    },
    axisMax: (peak) => {
      const p = numOr(peak);
      if (!(p > 0)) return 0;
      const m = 10 ** fl(M.log10(p)), s = p / m;
      return (s <= 1 ? 1 : s <= 2 ? 2 : s <= 2.5 ? 2.5 : s <= 5 ? 5 : 10) * m;
    },
    homeChartTicks: (widths, axisW, gap = 8, colGap = 2) => {
      const n = widths.length, col = n && axisW > 0 ? (axisW - colGap * (n - 1)) / n : 0;
      if (!(col > 0)) return [];
      const w0 = mx(0, ...widths), need = w0 + gap + mx(0, (w0 - col) / 2);
      let step = 1;
      while (step < n && step * (col + colGap) < need) step += 1;
      const boxes = [], kept = [];
      for (let i = n - 1; i >= 0; i -= step) boxes.unshift({ index: i, left: mn(mx(i * (col + colGap) + (col - widths[i]) / 2, 0), mx(axisW - widths[i], 0)) });
      for (let i = boxes.length - 1; i >= 0; i--) if (!kept[0] || boxes[i].left + widths[boxes[i].index] + gap <= kept[0].left) kept.unshift(boxes[i]);
      return kept;
    },
    fmtPct: (p, d = 1) => toNum(p).toFixed(d) + '%',
    fmtSec: (s) => { const v = toNum(s); return v <= 0 ? '—' : v < 1 ? rd(v * 1000) + 'ms' : v.toFixed(1) + 's'; },
    fmtResetTime: (ts, l, nowS) => { const n0 = numOr(nowS), sec = (isObj(ts) ? tsSec(ts) : toNum(ts)) - (isN(n0) ? n0 : Date.now() / 1000); return sec <= 0 ? t8(4, l) : fmtEtaSec(sec, resolveLang(l)); },
  };
});
