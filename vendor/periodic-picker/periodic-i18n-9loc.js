// Obsidian Prism — 3D Periodic Picker 9-Locale Detail Dictionary (UMD, sliceable per target locale)
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && typeof module.exports === 'object') module.exports = api;
  if (root && typeof root === 'object') root.__agPeriodicI18n9Loc = api;
  if (typeof globalThis === 'object' && globalThis) globalThis.__agPeriodicI18n9Loc = api;
  if (typeof window === 'object' && window) window.__agPeriodicI18n9Loc = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var GRP_K = ['nonmetal', 'noble', 'alkali', 'alkaline', 'metalloid', 'halogen', 'post-transition', 'transition', 'lanthanoid', 'actinoid'];
  var EFF_K = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
  var AUX_K = ['orchestrator', 'flash', 'claude-opus', 'claude-sonnet', 'gpt-oss', 'blind'];
  var EL_K = ['1', '2', '6', '10', '18', 'fallback'];

  function mkMap(ks, vs) {
    var o = {};
    for (var i = 0; i < ks.length; i += 1) o[ks[i]] = vs[i];
    return o;
  }

  function mkLocale(groups, eff, elTag, elLore, elScenes, auxTag, auxScenes) {
    return {
      groups: mkMap(GRP_K, groups),
      eff: mkMap(EFF_K, eff.split('|')),
      elTag: mkMap(EL_K, elTag),
      elLore: { 1: elLore[0], 2: elLore[1], 6: elLore[2], 10: elLore[3], 18: elLore[4] },
      elScenes: mkMap(EL_K, elScenes.map(function (s) { return s.split('|'); })),
      auxTag: mkMap(AUX_K, auxTag),
      auxScenes: mkMap(AUX_K, auxScenes.map(function (s) { return s.split('|'); })),
    };
  }

  var ZH_TW_EL_PAIRS =
    '氢氫,锂鋰,铍鈹,钠鈉,镁鎂,铝鋁,硅矽,钾鉀,钙鈣,钪鈧,钛鈦,钒釩,铬鉻,锰錳,铁鐵,钴鈷,镍鎳,铜銅,锌鋅,镓鎵,锗鍺,铷銣,锶鍶,钇釔,锆鋯,铌鈮,钼鉬,锝鎝,钌釕,铑銠,钯鈀,银銀,镉鎘,铟銦,锡錫,锑銻,碲碲,铯銫,钡鋇,镧鑭,铪鉿,钽鉭,钨鎢,铼錸,锇鋨,铱銥,铂鉑,铊鉈,铅鉛,铋鉍,钋釙,砹砈,钫鍅,镭鐳,锕錒,𬬻鑪,𬭊𨧀,𬭳𨭎,𬭛𨨏,𬭶𨭆,鿏䥑,𫟼鐽,𬬭錀,𫓧鈇,镆鏌,𫟷鉝,铈鈰,镨鐠,钕釹,钷鉕,钐釤,铕銪,钆釓,铽鋱,镝鏑,钬鈥,铒鉺,铥銩,镱鐿,镥鑥,钍釷,镤鏷,铀鈾,镎錼,钚鈽,镅鋂,锔鋦,锫鉳,锎鉲,锿鑀,镄鐨,钔鍆,锘鍩,铹鐒';
  var ZH_TW_EL_MAP = {};
  ZH_TW_EL_PAIRS.split(',').forEach(function (pair) {
    var cs = Array.from(pair);
    if (cs.length >= 2) ZH_TW_EL_MAP[cs[0]] = cs[1];
  });

  var PACKS = {
    'zh-CN': mkLocale(
      ['活泼非金属', '稀有气体', '碱金属', '碱土金属', '类金属', '卤素', '后过渡金属', '过渡金属', '镧系稀土', '锕系元素'],
      '关闭|极低|低思考|中思考|高思考|超高|极高',
      [
        '第 1 族非金属 · 轻量高吞吐并发推理',
        '第 18 族稀有气体 · 501.6nm 翡翠青碧高速执行核',
        '第 14 族碳基 · 深度推理与复杂工程主力',
        '第 18 族稀有气体 · 低延迟多模态与前端',
        '第 18 族稀有气体 · 视觉质检与均衡分析',
        'Google 元素系列 · 原生长上下文推理',
      ],
      [
        '第 1 族 · 非金属 · 轻量高速推理',
        '第 18 族 · 稀有气体 · 高速高效执行任务核',
        '第 14 族 · 碳基 · 深度推理与工程主力',
        '第 18 族 · 稀有气体 · 低延迟多模态响应',
        '第 18 族 · 稀有气体 · 视觉与均衡分析',
      ],
      ['快速检索|长上下文|高并发', '高速执行|512K 并发|敏捷迭代', '深度推理|架构设计|代码生成', '流式编码|多模态|前端界面', '视觉验证|代码审校|精密分析', '通用推理|代码生成|长上下文'],
      [
        '双核编排开关 · 主核规划与轻量分派',
        '轻量低延迟核 · 代码检索与快速分诊',
        '深度推理模型 · 代码审计、架构与写作',
        '均衡编码模型 · 组件构建与工具调用',
        '逻辑推理模型 · 后端验证与数理分析',
        '2x3 副盘预留键位 · 扩展占位键',
      ],
      ['双核规划|智能路由|轻量分派', '快速检索|日志筛选|并发任务', '深度审阅|架构思辨|技术写作', '前端构建|敏捷迭代|工具协同', '算法推演|后端核验|逻辑分析', '扩展席位|预留键|AUX-06']
    ),
    'zh-TW': mkLocale(
      ['活潑非金屬', '稀有氣體', '鹼金屬', '鹼土金屬', '類金屬', '鹵素', '後過渡金屬', '過渡金屬', '鑭系稀土', '錒系元素'],
      '關閉|極低|低思考|中思考|高思考|超高|極高',
      [
        '第 1 族非金屬 · 輕量高吞吐並發推理',
        '第 18 族稀有氣體 · 501.6nm 翡翠青碧高速執行核',
        '第 14 族碳基 · 深度推理與複雜工程主力',
        '第 18 族稀有氣體 · 低延遲多模態與前端',
        '第 18 族稀有氣體 · 視覺質檢與均衡分析',
        'Google 元素系列 · 原生長上下文推理',
      ],
      [
        '第 1 族 · 非金屬 · 輕量高速推理',
        '第 18 族 · 稀有氣體 · 高速高效執行任務核',
        '第 14 族 · 碳基 · 深度推理與工程主力',
        '第 18 族 · 稀有氣體 · 低延遲多模態回應',
        '第 18 族 · 稀有氣體 · 視覺與均衡分析',
      ],
      ['快速檢索|長上下文|高並發', '高速執行|512K 並發|敏捷迭代', '深度推理|架構設計|程式生成', '串流編碼|多模態|前端介面', '視覺驗證|程式審校|精密分析', '通用推理|程式生成|長上下文'],
      [
        '雙核編排開關 · 主核規劃與輕量分派',
        '輕量低延遲核 · 程式碼檢索與快速分診',
        '深度推理模型 · 程式碼審計、架構與寫作',
        '均衡編碼模型 · 元件建置與工具呼叫',
        '邏輯推理模型 · 後端驗證與數理分析',
        '2x3 副盤預留鍵位 · 擴充佔位鍵',
      ],
      ['雙核規劃|智慧路由|輕量分派', '快速檢索|日誌篩選|並發任務', '深度審閱|架構思辨|技術寫作', '前端建置|敏捷迭代|工具協同', '演算法推演|後端核驗|邏輯分析', '擴充席位|預留鍵|AUX-06']
    ),
    en: mkLocale(
      ['Reactive Nonmetal', 'Noble Gas', 'Alkali Metal', 'Alkaline Earth Metal', 'Metalloid', 'Halogen', 'Post-Transition Metal', 'Transition Metal', 'Lanthanoid Series', 'Actinoid Series'],
      'Off|Minimal|Low|Medium|High|Extra|Max',
      [
        'Group 1 Nonmetal · Lightweight High-Throughput Reasoning',
        'Group 18 Noble Gas · Speed & Efficiency Execution Core',
        'Group 14 Carbon · Deep Synthesis & Architecture',
        'Group 18 Noble Gas · Low-Latency Multimodal & UI',
        'Group 18 Noble Gas · Visual QA & Balanced Precision',
        'Google Element Series · Native Long-Context Reasoning',
      ],
      [
        'Group 1 · Nonmetal · Lightweight High-Throughput Reasoning',
        'Group 18 · Noble Gas · Speed & Efficiency Execution',
        'Group 14 · Carbon · Deep Synthesis & Engineering',
        'Group 18 · Noble Gas · Low-Latency Multimodal',
        'Group 18 · Noble Gas · Balanced Precision & Visual QA',
      ],
      ['Fast Search|Long Context|Parallel', 'Fast Exec|512K Fast|Agile Flow', 'Reasoning|Architecture|Code Gen', 'Live Coding|Multimodal|UI', 'Visual QA|Audit|Precision', 'Reasoning|Code Gen|Long Ctx'],
      [
        'Dual-Mode Switch · Planner + Lightweight Offload',
        'Low-Latency Model · Rapid Code Search & Triage',
        'Deep Reasoning · Code Audit, Architecture & Writing',
        'Balanced Coding · UI Components & Tool Calling',
        'Logic Reasoning · Backend Verification & Math',
        '2x3 Aux Pad Reserved Slot · Extension Key',
      ],
      ['Dual-Mode|Smart Route|Offload', 'Fast Search|Log Triage|Parallel', 'Code Audit|Debugging|Writing', 'UI Build|Fast Iter|Tool Use', 'Algorithms|Backend|Logic Check', 'Reserved|Aux Key|AUX-06']
    ),
    ja: mkLocale(
      ['非金属元素', '希ガス', 'アルカリ金属', 'アルカリ土類金属', '半金属', 'ハロゲン', '貧金属', '遷移金属', 'ランタノイド', 'アクチノイド'],
      'オフ|極低|低|中|高|超高|最大',
      [
        '第 1 族非金属 · 軽量・高スループット並列推論',
        '第 18 族希ガス · 高速・高効率な実行タスク核',
        '第 14 族炭素 · 深層統合と複雑設計主力',
        '第 18 族希ガス · 低遅延マルチモーダルと UI',
        '第 18 族希ガス · 視覚品質検証と均衡分析',
        'Google 元素シリーズ · ネイティブ長文脈推論',
      ],
      [
        '第 1 族 · 非金属 · 軽量・高スループット推論',
        '第 18 族 · 希ガス · 高速・高効率実行コア',
        '第 14 族 · 炭素 · 深層統合と設計主力',
        '第 18 族 · 希ガス · 低遅延マルチモーダル応答',
        '第 18 族 · 希ガス · 均衡精度と視覚検証',
      ],
      ['高速検索|長文脈|並列処理', '高速実行|512K 並列|俊敏反復', '深層推論|設計|コード生成', 'ライブ実装|多モーダル|UI', '視覚検証|監査|精密分析', '汎用推論|コード生成|長文脈'],
      [
        'デュアル切替スイッチ · 主計画 + 軽量オフロード',
        '低遅延モデル · 高速コード検索と仕分け',
        '深層推論モデル · コード監査・設計・執筆支援',
        '均衡実装モデル · UI 構築とツール連携',
        '論理推論モデル · バックエンド検証と数理分析',
        '2x3 拡張パッド予約スロット · 予備キー',
      ],
      ['二重計画|ルート制御|軽量実行', '高速検索|ログ仕分け|並列処理', '深層監査|設計検証|執筆支援', 'UI 実装|高速反復|ツール連携', 'アルゴリズム|相互検証|論理検査', '予約枠|予備キー|AUX-06']
    ),
    ko: mkLocale(
      ['비금속', '비활성 기체', '알칼리 금속', '알칼리 토금속', '준금속', '할로젠', '전이후 금속', '전이 금속', '란타넘족', '악티늄족'],
      '끔|최소|낮음|보통|높음|초고|최대',
      [
        '1족 비금속 · 경량 고속 병렬 추론',
        '18족 비활성 기체 · 고속 고효율 실행 코어',
        '14족 탄소 · 심층 통합 및 아키텍처 주력',
        '18족 비활성 기체 · 저지연 멀티모달 및 UI',
        '18족 비활성 기체 · 시각 품질 검증 및 정밀 분석',
        'Google 원소 시리즈 · 네이티브 장문맥 추론',
      ],
      [
        '1족 · 비금속 · 경량 고속 추론',
        '18족 · 비활성 기체 · 빠르고 효율적인 실행',
        '14족 · 탄소 · 심층 통합 및 설계 주력',
        '18족 · 비활성 기체 · 저지연 멀티모달',
        '18족 · 비활성 기체 · 균형 정밀도 및 시각 검증',
      ],
      ['고속 검색|장문맥|병렬', '고속 실행|512K 문맥|신속 반복', '심층 추론|설계|코드 생성', '실시간 코딩|멀티모달|UI', '시각 검증|감사|정밀 분석', '범용 추론|코드 생성|장문맥'],
      [
        '듀얼 모드 스위치 · 플래너 + 경량 오프로드',
        '저지연 모델 · 빠른 코드 탐색 및 분류',
        '심층 추론 모델 · 코드 감사, 설계 및 작성',
        '균형 코딩 모델 · UI 구현 및 도구 호출',
        '논리 추론 모델 · 백엔드 검증 및 수리 분석',
        '2x3 보조 패드 예약 슬롯 · 확장 키',
      ],
      ['듀얼 계획|스마트 라우팅|오프로드', '고속 검색|로그 분류|병렬 처리', '코드 감사|심층 디버그|기술 작성', 'UI 구현|빠른 반복|도구 협업', '알고리즘|교차 감사|논리 검증', '예약 슬롯|확장 키|AUX-06']
    ),
    es: mkLocale(
      ['No metal', 'Gas noble', 'Metal alcalino', 'Metal alcalinotérreo', 'Metaloide', 'Halógeno', 'Metal de post-transición', 'Metal de transición', 'Serie de los lantánidos', 'Serie de los actínidos'],
      'Apag.|Mín.|Bajo|Medio|Alto|Extra|Máx.',
      [
        'Grupo 1 No metal · Razonamiento ágil de alto rendimiento',
        'Grupo 18 Gas noble · Ejecución rápida y eficiente',
        'Grupo 14 Carbono · Síntesis profunda y arquitectura',
        'Grupo 18 Gas noble · Multimodal de baja latencia e interfaces',
        'Grupo 18 Gas noble · Control visual y precisión equilibrada',
        'Serie Elemento Google · Razonamiento nativo de contexto largo',
      ],
      [
        'Grupo 1 · No metal · Razonamiento ágil de alto rendimiento',
        'Grupo 18 · Gas noble · Velocidad y eficiencia',
        'Grupo 14 · Carbono · Síntesis profunda e ingeniería',
        'Grupo 18 · Gas noble · Multimodal de baja latencia',
        'Grupo 18 · Gas noble · Precisión equilibrada y control visual',
      ],
      ['Búsqueda rápida|Contexto largo|Paralelo', 'Ejecución ágil|512K Rápido|Iteración', 'Razonamiento|Arquitectura|Código', 'Código fluido|Multimodal|UI', 'Control visual|Auditoría|Precisión', 'Razonamiento|Código|Contexto largo'],
      [
        'Selector dual · Planificador + descarga ligera',
        'Modelo de baja latencia · Exploración y triaje rápido',
        'Razonamiento profundo · Auditoría de código y arquitectura',
        'Codificación equilibrada · Componentes UI y herramientas',
        'Razonamiento lógico · Verificación backend y cálculo',
        'Ranura reservada de panel 2x3 · Tecla de extensión',
      ],
      ['Plan dual|Ruta inteligente|Descarga', 'Búsqueda rápida|Triaje|Paralelo', 'Auditoría|Depuración|Redacción', 'UI|Iteración|Herramientas', 'Algoritmos|Backend|Lógica', 'Reservado|Auxiliar|AUX-06']
    ),
    fr: mkLocale(
      ['Non-métal', 'Gaz noble', 'Métal alcalin', 'Métal alcalino-terreux', 'Métalloïde', 'Halogène', 'Métal pauvre', 'Métal de transition', 'Série des lanthanides', 'Série des actinides'],
      'Arrêt|Min.|Bas|Moyen|Haut|Extra|Max',
      [
        'Groupe 1 Non-métal · Raisonnement agile à haut débit',
        'Groupe 18 Gaz noble · Exécution rapide et efficace',
        'Groupe 14 Carbone · Synthèse profonde et architecture',
        'Groupe 18 Gaz noble · Multimodal faible latence et UI',
        'Groupe 18 Gaz noble · QA visuelle et précision équilibrée',
        'Série Élément Google · Raisonnement natif à long contexte',
      ],
      [
        'Groupe 1 · Non-métal · Raisonnement agile à haut débit',
        'Groupe 18 · Gaz noble · Rapidité et efficacité',
        'Groupe 14 · Carbone · Synthèse profonde et ingénierie',
        'Groupe 18 · Gaz noble · Multimodal faible latence',
        'Groupe 18 · Gaz noble · Précision équilibrée et QA visuelle',
      ],
      ['Recherche rapide|Long contexte|Parallèle', 'Exécution vive|512K Rapide|Itération', 'Raisonnement|Architecture|Code', 'Code fluide|Multimodal|UI', 'QA visuelle|Audit|Précision', 'Raisonnement|Code|Long contexte'],
      [
        'Sélecteur double · Planificateur + décharge légère',
        'Modèle faible latence · Exploration et tri rapide',
        'Raisonnement approfondi · Audit de code et architecture',
        'Codage équilibré · Composants UI et outils',
        'Raisonnement logique · Vérification backend et calcul',
        'Emplacement réservé du pavé 2x3 · Touche d’extension',
      ],
      ['Double plan|Routage|Décharge', 'Recherche|Tri logs|Parallèle', 'Audit code|Débogage|Rédaction', 'UI|Itération|Outils', 'Algorithmes|Backend|Logique', 'Réservé|Auxiliaire|AUX-06']
    ),
    de: mkLocale(
      ['Nichtmetall', 'Edelgas', 'Alkalimetall', 'Erdalkalimetall', 'Halbmetall', 'Halogen', 'Nachübergangsmetall', 'Übergangsmetall', 'Lanthanoid-Reihe', 'Actinoid-Reihe'],
      'Aus|Min.|Niedrig|Mittel|Hoch|Extra|Max',
      [
        'Gruppe 1 Nichtmetall · Flinkes Schlussfolgern mit hohem Durchsatz',
        'Gruppe 18 Edelgas · Schneller, effizienter Ausführungskern',
        'Gruppe 14 Kohlenstoff · Tiefensynthese & Architektur',
        'Gruppe 18 Edelgas · Multimodal mit geringer Latenz & UI',
        'Gruppe 18 Edelgas · Visuelle QS & ausgewogene Präzision',
        'Google-Elementserie · Nativer Langkontext-Kern',
      ],
      [
        'Gruppe 1 · Nichtmetall · Flinkes Schlussfolgern mit hohem Durchsatz',
        'Gruppe 18 · Edelgas · Tempo und Effizienz',
        'Gruppe 14 · Kohlenstoff · Tiefensynthese & Engineering',
        'Gruppe 18 · Edelgas · Multimodal mit geringer Latenz',
        'Gruppe 18 · Edelgas · Ausgewogene Präzision & Sichtprüfung',
      ],
      ['Schnellsuche|Langer Kontext|Parallel', 'Schnelle Ausf.|512K Kontext|Agil', 'Schlussfolgern|Architektur|Code', 'Live-Coding|Multimodal|UI', 'Sichtprüfung|Audit|Präzision', 'Schlussfolgern|Code|Langkontext'],
      [
        'Dual-Umschalter · Planer + leichte Auslagerung',
        'Modell mit geringer Latenz · Schnelle Code-Suche & Triage',
        'Tiefe Analyse · Code-Audit, Architektur & Dokumentation',
        'Ausgewogenes Coding · UI-Komponenten & Werkzeuge',
        'Logik-Analyse · Backend-Prüfung & Mathematik',
        'Reservierter 2x3-Makro-Slot · Erweiterungstaste',
      ],
      ['Dual-Plan|Routing|Auslagerung', 'Schnellsuche|Log-Triage|Parallel', 'Code-Audit|Debugging|Texte', 'UI-Bau|Iteration|Tools', 'Algorithmen|Backend|Logikcheck', 'Reserviert|Hilfstaste|AUX-06']
    ),
    tr: mkLocale(
      ['Ametal', 'Soygaz', 'Alkali Metal', 'Toprak Alkali Metal', 'Yarı Metal', 'Halojen', 'Geçiş Sonrası Metal', 'Geçiş Metali', 'Lantanit Serisi', 'Aktinit Serisi'],
      'Kapalı|Min|Düşük|Orta|Yüksek|Ekstra|Maks',
      [
        'Grup 1 Ametal · Çevik yüksek verimli akıl yürütme',
        'Grup 18 Soygaz · Hızlı ve verimli yürütme çekirdeği',
        'Grup 14 Karbon · Derin sentez ve mimari',
        'Grup 18 Soygaz · Düşük gecikmeli çok modlu ve arayüz',
        'Grup 18 Soygaz · Görsel kalite kontrol ve dengeli hassasiyet',
        'Google Element Serisi · Yerel uzun bağlam akıl yürütme',
      ],
      [
        'Grup 1 · Ametal · Çevik yüksek verimli akıl yürütme',
        'Grup 18 · Soygaz · Hızlı ve verimli yürütme',
        'Grup 14 · Karbon · Derin sentez ve mühendislik',
        'Grup 18 · Soygaz · Düşük gecikmeli çok modlu yanıt',
        'Grup 18 · Soygaz · Dengeli hassasiyet ve görsel kontrol',
      ],
      ['Hızlı Arama|Uzun Bağlam|Paralel', 'Hızlı Yürütme|512K Bağlam|Çevik Akış', 'Akıl Yürütme|Mimari|Kod', 'Canlı Kod|Çok Modlu|Arayüz', 'Görsel KK|Denetim|Hassasiyet', 'Akıl Yürütme|Kod|Uzun Bağlam'],
      [
        'Çift Mod Anahtarı · Planlayıcı + hafif aktarım',
        'Düşük Gecikmeli Model · Hızlı kod tarama ve sınıflandırma',
        'Derin Analiz · Kod denetimi, mimari ve teknik yazım',
        'Dengeli Kodlama · Arayüz bileşenleri ve araç kullanımı',
        'Mantık Analizi · Arka uç doğrulama ve matematik',
        '2x3 yardımcı tuş takımı ayrılmış yuva · Ek tuş',
      ],
      ['Çift Plan|Akıllı Rota|Aktarım', 'Hızlı Arama|Günlük Eleme|Paralel', 'Kod Denetimi|Hata Ayıklama|Yazım', 'Arayüz|Hızlı Yapım|Araçlar', 'Algoritma|Arka Uç|Mantık', 'Ayrıldı|Ek Tuş|AUX-06']
    ),
    vi: mkLocale(
      ['Phi kim', 'Khí hiếm', 'Kim loại kiềm', 'Kim loại kiềm thổ', 'Á kim', 'Halogen', 'Kim loại hậu chuyển tiếp', 'Kim loại chuyển tiếp', 'Họ Lantan', 'Họ Actini'],
      'Tắt|Tối thiểu|Thấp|Vừa|Cao|Rất cao|Tối đa',
      [
        'Nhóm 1 Phi kim · Suy luận nhanh thông lượng cao',
        'Nhóm 18 Khí hiếm · Lõi thực thi nhanh và hiệu quả',
        'Nhóm 14 Cacbon · Tổng hợp sâu & kiến trúc',
        'Nhóm 18 Khí hiếm · Đa phương thức độ trễ thấp & UI',
        'Nhóm 18 Khí hiếm · Kiểm định thị giác & độ chính xác cân bằng',
        'Dòng nguyên tố Google · Suy luận ngữ cảnh dài gốc',
      ],
      [
        'Nhóm 1 · Phi kim · Suy luận nhanh thông lượng cao',
        'Nhóm 18 · Khí hiếm · Tốc độ & hiệu quả thực thi',
        'Nhóm 14 · Cacbon · Tổng hợp sâu & kỹ thuật',
        'Nhóm 18 · Khí hiếm · Phản hồi đa phương thức độ trễ thấp',
        'Nhóm 18 · Khí hiếm · Độ chính xác cân bằng & kiểm tra thị giác',
      ],
      ['Tìm nhanh|Ngữ cảnh dài|Song song', 'Thực thi nhanh|512K Nhanh|Lặp gọn', 'Suy luận|Kiến trúc|Lập trình', 'Code trực tiếp|Đa phương thức|UI', 'Kiểm tra ảnh|Kiểm định|Chính xác', 'Suy luận|Lập trình|Ngữ cảnh dài'],
      [
        'Công tắc kép · Bộ lập kế hoạch + chạy nền nhẹ',
        'Mô hình độ trễ thấp · Tìm mã & phân loại log nhanh',
        'Phân tích sâu · Kiểm định mã, kiến trúc & tài liệu',
        'Lập trình cân bằng · Thành phần UI & công cụ',
        'Phân tích logic · Kiểm chứng backend & toán học',
        'Ô macro dự phòng 2x3 · Phím mở rộng',
      ],
      ['Kế hoạch kép|Điều phối|Tách tải', 'Tìm nhanh|Lọc log|Song song', 'Kiểm định|Gỡ lỗi|Viết lách', 'Xây UI|Lặp nhanh|Công cụ', 'Thuật toán|Backend|Logic', 'Dự phòng|Phím phụ|AUX-06']
    ),
    'pt-BR': mkLocale(
      ['Não metal', 'Gás nobre', 'Metal alcalino', 'Metal alcalinoterroso', 'Semimetal', 'Halogênio', 'Metal pós-transição', 'Metal de transição', 'Série dos lantanídeos', 'Série dos actinídeos'],
      'Deslig.|Mín.|Baixo|Médio|Alto|Extra|Máx.',
      [
        'Grupo 1 Não metal · Raciocínio ágil de alta vazão',
        'Grupo 18 Gás nobre · Execução rápida e eficiente',
        'Grupo 14 Carbono · Síntese profunda e arquitetura',
        'Grupo 18 Gás nobre · Multimodal e UI de baixa latência',
        'Grupo 18 Gás nobre · Inspeção visual e precisão equilibrada',
        'Série Element Google · Raciocínio nativo de longo contexto',
      ],
      [
        'Grupo 1 · Não metal · Raciocínio ágil de alta vazão',
        'Grupo 18 · Gás nobre · Velocidade e eficiência',
        'Grupo 14 · Carbono · Síntese profunda e engenharia',
        'Grupo 18 · Gás nobre · Resposta multimodal de baixa latência',
        'Grupo 18 · Gás nobre · Precisão equilibrada e controle visual',
      ],
      ['Busca rápida|Longo contexto|Paralelo', 'Execução Ágil|512K Rápido|Iteração', 'Raciocínio|Arquitetura|Código', 'Código ao vivo|Multimodal|UI', 'QA visual|Auditoria|Precisão', 'Raciocínio|Código|Longo contexto'],
      [
        'Alternador Dual · Planejador + delegação leve',
        'Modelo de baixa latência · Busca rápida e triagem',
        'Análise profunda · Auditoria, arquitetura e redação',
        'Código equilibrado · Componentes de UI e ferramentas',
        'Análise lógica · Validação de backend e matemática',
        'Espaço reservado 2x3 · Tecla auxiliar',
      ],
      ['Plano dual|Roteamento|Delegação', 'Busca rápida|Triagem|Paralelo', 'Auditoria|Depuração|Redação', 'UI|Iteração|Ferramentas', 'Algoritmos|Backend|Lógica', 'Reservado|Auxiliar|AUX-06']
    ),
  };

  function toZhTwElement(zhName) {
    return ZH_TW_EL_MAP[zhName] || zhName;
  }

  function getPack(lang) {
    return PACKS[lang] || PACKS.en;
  }

  function sliceRuntimeScript(lang) {
    var target = PACKS[lang] ? lang : 'en';
    if (target === 'en') {
      return '(function(g){var a={PACKS:{},toZhTwElement:function(z){return z;},getPack:function(){return null;}};g.__agPeriodicI18n9Loc=a;if(typeof window<"u")window.__agPeriodicI18n9Loc=a;})(typeof globalThis<"u"?globalThis:window);';
    }
    if (target === 'zh-CN') {
      var cnEff = JSON.stringify({ eff: PACKS['zh-CN'].eff });
      return '(function(g){var p=' + cnEff + ',a={PACKS:{"zh-CN":p},toZhTwElement:function(z){return z;},getPack:function(l){return l==="zh-CN"?p:null;}};g.__agPeriodicI18n9Loc=a;if(typeof window<"u")window.__agPeriodicI18n9Loc=a;})(typeof globalThis<"u"?globalThis:window);';
    }
    var p = PACKS[target];
    var flat = [
      GRP_K.map(function (k) { return p.groups[k]; }).join('|'),
      EFF_K.map(function (k) { return p.eff[k]; }).join('|'),
      EL_K.map(function (k) { return p.elTag[k]; }).join('|'),
      [1, 2, 6, 10, 18].map(function (k) { return p.elLore[k]; }).join('|'),
      EL_K.map(function (k) { return p.elScenes[k].join('~'); }).join('|'),
      AUX_K.map(function (k) { return p.auxTag[k]; }).join('|'),
      AUX_K.map(function (k) { return p.auxScenes[k].join('~'); }).join('|'),
    ].join('\n');
    var esc = JSON.stringify(flat).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    var twPart = target === 'zh-TW'
      ? ',M={};' + JSON.stringify(ZH_TW_EL_PAIRS) + '.split(",").forEach(function(s){var c=Array.from(s);if(c[1])M[c[0]]=c[1];})'
      : ',M={}';
    return (
      '(function(g){var D=' + esc + '.split("\\n"),m=function(k,v){var o={};k.split(",").forEach(function(x,i){o[x]=v[i];});return o;},' +
      'eK="1,2,6,10,18,fallback",aK="orchestrator,flash,claude-opus,claude-sonnet,gpt-oss,blind",l5=D[3].split("|"),' +
      'P={groups:m("nonmetal,noble,alkali,alkaline,metalloid,halogen,post-transition,transition,lanthanoid,actinoid",D[0].split("|")),' +
      'eff:m("off,minimal,low,medium,high,xhigh,max",D[1].split("|")),elTag:m(eK,D[2].split("|")),elLore:{1:l5[0],2:l5[1],6:l5[2],10:l5[3],18:l5[4]},' +
      'elScenes:m(eK,D[4].split("|").map(function(s){return s.split("~");})),auxTag:m(aK,D[5].split("|")),' +
      'auxScenes:m(aK,D[6].split("|").map(function(s){return s.split("~");}))}' + twPart + ',' +
      'L=' + JSON.stringify(target) + ',O={};O[L]=P;var A={PACKS:O,toZhTwElement:function(z){return M[z]||z;},getPack:function(l){return O[l]||null;}};' +
      'g.__agPeriodicI18n9Loc=A;if(typeof window<"u")window.__agPeriodicI18n9Loc=A;})(typeof globalThis<"u"?globalThis:window);'
    );
  }

  return Object.freeze({
    PACKS: PACKS,
    toZhTwElement: toZhTwElement,
    getPack: getPack,
    sliceRuntimeScript: sliceRuntimeScript,
  });
});
