// Obsidian Prism Dock -- On-Demand Theme README Highlights Card & 11-Locale Copy
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;
  const S = String, A = Array.isArray;
  const DEFAULT_BOREALIS_REPO = 'https://github.com/RMvdesi/prism-borealis-console';
  const DEFAULT_ASTRA_REPO = 'https://github.com/Apollyonin/astra-theme-antigravity';
  const SAFE_REPO_RE = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/.*)?$/;

  const sanitizeRepoUrl = (raw, fallback = '') => {
    const u = S(raw || '').trim();
    if (SAFE_REPO_RE.test(u)) return u;
    return SAFE_REPO_RE.test(fallback) ? fallback : '';
  };

  const KEYS = 'readmeTitle|signedBadge|repoBtn|brLead|brH1|brH2|brH3|brH4|asBadge|asLead|asH1|asH2|asH3|asH4|astraTag|astraExtBadge|astraEnableBtn|astraOnBtn|astraEnabledToast|astraDisabledToast|astraSynergyTitle|astraSynergyDesc|astraInactiveBadge|astraInactiveBtn|astraInactiveDesc'.split('|');
  const ROWS = {
    'zh-CN': '主题简介|官方主题|GitHub 仓库|面向 Antigravity 打造的温润陶瓷画室体系与 3D 极光灵球官方主题。|四季陶瓷画室::陶土暖阳、清透净瓷、丁香薄荷、深海夜，深浅双极柔和分层，告别生硬边框。|3D 极光灵球::磨砂玻璃质感流体灵球与细腻交互，静置自动休眠零耗电。|光学可变排印::Google Sans Flex 排印与轻柔弹簧控件，长时间阅读舒适耐看。|轻柔陶瓷声学::可选清脆陶瓷微音效，原生兼容 Antigravity 并自动识别独立版主题。|MIT · 外部已装|已检测到本机安装的 Ad Astra 外部主题，开启协同后 Prism Dock 将自动继承其深浅色彩与表面令牌。|宿主色彩协同::启用后切换为 Host 调色板并备份原有预设，随时可一键还原。|深浅双极适配::跟随 Ad Astra 的星野深色与月面浅色座舱自动切换明暗对比。|零侵入共存::Prism 不修改或卸载外部主题，仅通过语义变量完成视觉衔接。|MIT 开源归属::封面预览取自上游仓库 README 展示图，感谢原作者贡献。|星野 / 月面外部主题色彩协同|外部已装|启用协同|已协同|已开启 Ad Astra 协同，Dock 自动跟随外部主题色。|已关闭协同，已恢复原调色板。|宿主色彩协同|切换为 Host 调色板继承 Ad Astra 实时表面与文字令牌，并备份原有预设。|未激活|待激活|当前窗口尚未加载 Ad Astra 主题引擎。请先在对话中让 AI 打开 Ad Astra Studio 控制台启用注入并重启客户端，随后即可开启协同。',
    'zh-TW': '主題簡介|官方主題|GitHub 倉庫|專為 Antigravity 打造的溫潤陶瓷畫室體系與 3D 極光靈球官方主題。|四季陶瓷畫室::陶土暖陽、清透淨瓷、丁香薄荷、深海夜，深淺雙極柔和分層，告別生硬邊框。|3D 極光靈球::磨砂玻璃質感流體靈球與細膩互動，靜置自動休眠零耗電。|光學可變排印::Google Sans Flex 排印與輕柔彈簧控制項，長時間閱讀舒適耐看。|輕柔陶瓷聲學::可選清脆陶瓷微音效，原生相容 Antigravity 並自動辨識獨立版主題。|MIT · 外部已裝|已偵測到本機安裝的 Ad Astra 外部主題，開啟協同後 Prism Dock 將自動繼承其深淺色彩與表面令牌。|宿主色彩協同::啟用後切換為 Host 調色盤並備份原有預設，隨時可一鍵還原。|深淺雙極適配::跟隨 Ad Astra 的星野深色與月面淺色座艙自動切換明暗對比。|零侵入共存::Prism 不修改或移除外部主題，僅透過語意變數完成視覺銜接。|MIT 開源歸屬::封面預覽取自上游倉庫 README 展示圖，感謝原作者貢獻。|星野 / 月面外部主題色彩協同|外部已裝|啟用協同|已協同|已開啟 Ad Astra 協同，Dock 自動跟隨外部主題色。|已關閉協同，已恢復原調色盤。|宿主色彩協同|切換為 Host 調色盤繼承 Ad Astra 即時表面與文字令牌，並備份原有預設。|未啟用|待啟用|目前視窗尚未載入 Ad Astra 主題引擎。請先在對話中讓 AI 開啟 Ad Astra Studio 主控台啟用注入並重新啟動用戶端，隨後即可開啟協同。',
    en: 'Theme Overview|Official Theme|GitHub Repository|Warm tactile ceramic studio palette and living 3D Aurora Orb crafted for Antigravity.|Seasonal Ceramic Studios::Terracotta, Porcelain, Lilac Mint and Deep Night across light & dark soft elevation.|Living 3D Aurora Orb::Frosted glass aurora sphere with responsive tactile motion and zero-idle sleep.|Optical Typography::Google Sans Flex editorial typography with spring-damped controls for long-form comfort.|Ceramic Acoustics::Optional soft ceramic chimes, native Antigravity fit & automatic standalone detection.|MIT · External|Detected Ad Astra external theme installed locally. Turn on synergy to inherit its live surface and ink tokens in Prism Dock.|Host Palette Synergy::Switches to Host palette while saving your previous preset for instant rollback.|Dual-Polarity Fit::Adapts cleanly between Ad Astra dark Starfield and light Lunar cockpit surfaces.|Zero-Intrusion Coexistence::Prism never edits or removes your external theme, bridging via CSS tokens only.|MIT Attribution::Cover preview cropped from the upstream README showcase; credited to its author.|Starfield & Lunar external theme synergy|External|Enable Synergy|Synergy On|Ad Astra synergy enabled — Dock now follows live host tokens.|Ad Astra synergy disabled — previous palette restored.|Host Palette Synergy|Switch to Host palette to inherit live Ad Astra surface and ink tokens while saving your previous preset.|Inactive|Inactive|Ad Astra theme engine is not loaded in this window yet. Ask the AI in chat to open the Ad Astra Studio console, enable injection, and restart the app, then return here to enable synergy.',
    ja: 'テーマ概要|公式テーマ|GitHub リポジトリ|Antigravity 向けの温かなセラミック空間と 3D オーロラオーブ公式テーマ。|四季のセラミック空間::テラコッタ、磁器、ライラックミント、深海夜の明暗 8 種を柔らかな階層で表現。|3D オーロラオーブ::すりガラス質感の流体オーブと省電力の待機休止設計。|快適な可変書体::Google Sans Flex と自然なスプリング操作で長時間の作業も快適。|繊細なセラミック音響::軽やかな陶器サウンドに対応し、独立版テーマも自動で認識。|MIT · 外部検出|ローカルの Ad Astra 外部テーマを検出しました。連携を有効にすると配色と表面トークンを自動で継承します。|ホスト配色連携::Host パレットに切り替えつつ元の設定を退避し、いつでも復元できます。|明暗デュアル対応::Starfield（暗）と Lunar（明）の両コックピットに合わせてコントラストを最適化。|非侵入の共存::外部テーマの変更や削除は行わず、セマンティック変数のみで滑らかに連携します。|MIT ライセンス表記::カバー画像は上流リポジトリの README から引用しています。|Starfield / Lunar 外部テーマ配色連携|外部検出|連携を有効化|連携中|Ad Astra 連携を有効にしました。Dock が外部トークンに追従します。|連携をオフにし、元のパレットへ戻しました。|ホスト配色連携|Host パレットに切り替え、元の設定を退避しつつ Ad Astra のトークンを継承します。|未有効|未有効|このウィンドウには Ad Astra テーマエンジンがまだ読み込まれていません。チャットで AI に Ad Astra Studio コンソールを開いてもらい、注入を有効化してアプリを再起動すると連携できます。',
    ko: '테마 소개|공식 테마|GitHub 저장소|Antigravity를 위한 따뜻한 세라믹 스튜디오와 3D 오로라 오브 공식 테마.|사계절 세라믹 스튜디오::테라코타, 포슬린, 라일락 민트, 딥 나이트의 밝음·어두움 8종 레이어.|3D 오로라 오브::서리 유리 질감의 입체 유체 오브와 절전 자동 휴면.|편안한 광학 타이포::Google Sans Flex 서체와 부드러운 탄성 컨트롤로 눈이 편안한 화면.|세라믹 사운드::선택형 세라믹 효과음과 Antigravity 호환 및 독립판 자동 인식.|MIT · 외부 감지|로컬에 설치된 Ad Astra 외부 테마를 감지했습니다. 연동을 켜면 색상과 표면 토큰을 자동으로 이어받습니다.|호스트 팔레트 연동::Host 팔레트로 전환하며 이전 프리셋을 저장해 언제든 복원할 수 있습니다.|다크/라이트 대응::Starfield 다크와 Lunar 라이트 콕핏 사이에서 자연스럽게 대비를 맞춥니다.|비침투 공존::외부 테마를 수정하거나 제거하지 않고 CSS 토큰으로만 부드럽게 연결합니다.|MIT 출처 표기::커버 미리보기는 원본 저장소 README 이미지에서 발췌했습니다.|Starfield / Lunar 외부 테마 색상 연동|외부 설치|연동 켜기|연동 중|Ad Astra 연동이 켜졌습니다. Dock이 외부 토큰을 따라갑니다.|연동을 끄고 이전 팔레트로 복원했습니다.|호스트 팔레트 연동|이전 프리셋을 저장하고 Host 팔레트로 전환해 Ad Astra 토큰을 이어받습니다.|비활성|비활성|이 창에 Ad Astra 테마 엔진이 아직 로드되지 않았습니다. 채팅에서 AI에게 Ad Astra Studio 콘솔을 열어 주입을 활성화한 뒤 앱을 재시작하면 연동을 켤 수 있습니다.',
    es: 'Resumen del tema|Tema oficial|Repositorio GitHub|Estudio cerámico cálido y orbe aurora 3D diseñado para Antigravity.|Estudios cerámicos::Terracotta, Porcelain, Lilac Mint y Deep Night en modo claro y oscuro sin bordes duros.|Orbe aurora 3D::Esfera de cristal esmerilado con movimiento fluido y reposo automático de consumo cero.|Tipografia óptica::Google Sans Flex y controles suaves pensados para leer durante horas sin fatiga.|Acústica cerámica::Tonos cerámicos opcionales, ajuste nativo en Antigravity y detección automática.|MIT · Externo|Se detectó el tema externo Ad Astra. Activa la sinergia para heredar sus tonos y superficies en Prism Dock.|Sinergia Host::Cambia a la paleta Host guardando tu ajuste previo para restaurarlo al instante.|Doble polaridad::Se adapta con claridad entre los modos Starfield oscuro y Lunar claro.|Convivencia limpia::Prism no modifica ni desinstala el tema externo; solo enlaza tokens CSS.|Atribución MIT::La vista previa procede del README original del repositorio.|Sinergia externa Starfield y Lunar|Externo|Activar sinergia|Sinergia activa|Sinergia con Ad Astra activada; Dock sigue los tokens del tema externo.|Sinergia desactivada; paleta anterior restaurada.|Sinergia de paleta Host|Cambia a Host para heredar los tokens en vivo de Ad Astra y respaldar tu paleta previa.|Inactivo|Inactivo|El motor de temas Ad Astra aún no está cargado en esta ventana. Pide a la IA en el chat que abra la consola Ad Astra Studio, active la inyección y reinicie la aplicación para habilitar la sinergia.',
    fr: 'Présentation du thème|Thème officiel|Dépôt GitHub|Atelier céramique chaleureux et orbe aurore 3D conçu pour Antigravity.|Ateliers céramiques::Terracotta, Porcelain, Lilac Mint et Deep Night en clair et sombre tout en douceur.|Orbe aurore 3D::Sphère en verre dépoli fluide avec mise en veille automatique sans consommation.|Typographie optique::Google Sans Flex et contrôles souples pensés pour le confort de lecture prolongé.|Acoustique céramique::Sons céramiques optionnels, intégration native Antigravity et mode autonome détecté.|MIT · Externe|Thème externe Ad Astra détecté. Activez la synergie pour hériter de ses couleurs dans Prism Dock.|Synergie Host::Bascule sur la palette Host en sauvegardant votre préréglage précédent.|Double polarité::Adaptation fluide entre Starfield sombre et Lunar clair.|Cohabitation neutre::Prism ne modifie ni ne supprime le thème externe ; liaison par tokens CSS.|Attribution MIT::Aperçu recadré depuis le README officiel du dépôt source.|Synergie externe Starfield et Lunar|Externe|Activer synergie|Synergie active|Synergie Ad Astra activée : Dock suit le thème externe.|Synergie désactivée : palette précédente restaurée.|Synergie de palette Host|Bascule sur Host pour hériter des tokens Ad Astra et sauvegarder votre palette actuelle.|Inactif|Inactif|Le moteur de thème Ad Astra n\'est pas encore chargé dans cette fenêtre. Demandez à l\'IA dans le chat d\'ouvrir la console Ad Astra Studio, d\'activer l\'injection et de redémarrer l\'application pour activer la synergie.',
    de: 'Theme-Überblick|Offizielles Theme|GitHub-Repository|Warmes Keramik-Designstudio und lebendiger 3D-Polarlicht-Orb für Antigravity.|Keramik-Studios::Terracotta, Porcelain, Lilac Mint und Deep Night in sanften hellen und dunklen Ebenen.|Lebendiger 3D-Orb::Mattierte Glaskugel mit geschmeidiger Bewegung und stromsparendem Ruhezustand.|Optische Typografie::Google Sans Flex mit sanft federnden Elementen für ermüdungsfreies Lesen.|Keramik-Akustik::Optionale feine Keramik-Klänge, native Antigravity-Passung & automatische Erkennung.|MIT · Extern|Externes Ad-Astra-Theme erkannt. Synergie aktivieren, um Farben und Flächen in Prism Dock zu übernehmen.|Host-Synergie::Wechselt zur Host-Palette und sichert deine vorherige Auswahl zur Rückkehr.|Hell & Dunkel::Sauberer Kontrast zwischen dunklem Starfield und hellem Lunar-Cockpit.|Saubere Koexistenz::Prism ändert oder entfernt das externe Theme nicht; reine CSS-Token-Brücke.|MIT-Hinweis::Vorschaubild aus dem README des Upstream-Repositorys zugeschnitten.|Starfield- & Lunar-Theme-Synergie|Extern|Synergie an|Synergie aktiv|Ad-Astra-Synergie aktiviert — Dock folgt dem externen Theme.|Synergie deaktiviert — vorherige Palette wiederhergestellt.|Host-Paletten-Synergie|Auf Host umschalten, um Ad-Astra-Tokens live zu übernehmen und die alte Palette zu sichern.|Inaktiv|Inaktiv|Die Ad-Astra-Theme-Engine ist in diesem Fenster noch nicht geladen. Bitte die KI im Chat, die Ad Astra Studio-Konsole zu öffnen, die Injektion zu aktivieren und die App neu zu starten, um die Synergie zu aktivieren.',
    tr: 'Tema Özeti|Resmi Tema|GitHub Deposu|Antigravity için sıcak seramik tasarım stüdyosu ve 3D Aurora Küresi.|Seramik Stüdyolar::Açık ve koyu katmanlarda Terracotta, Porcelain, Lilac Mint ve Deep Night uyumu.|3D Aurora Küresi::Buzlu cam akışkan küre, akıcı etkileşim ve boşta sıfır tüketimli uyku.|Optik Tipografi::Google Sans Flex yazı tipi ve yumuşak kontrollerle uzun saatler göz yormayan konfor.|Seramik Akustik::İsteğe bağlı hafif seramik sesler, doğal Antigravity uyumu ve otomatik algılama.|MIT · Harici|Yerel Ad Astra harici teması algılandı. Renk ve yüzey belirteçlerini Prism Dock içinde devralmak için uyumu açın.|Host Renk Uyumu::Önceki ön ayarınızı saklayıp Host paletine geçerek tek tıkla geri dönüş sunar.|Çift Polarite::Koyu Starfield ve açık Lunar kokpit yüzeylerine doğal uyum sağlar.|Müdahalesiz Birliktelik::Prism harici temayı değiştirmez veya kaldırmaz, yalnızca CSS belirteçleriyle bağlanır.|MIT Atfı::Kapak önizlemesi kaynak deponun README görselinden kırpılmıştır.|Starfield ve Lunar harici tema uyumu|Harici|Uyumu Aç|Uyum Açık|Ad Astra uyumu açıldı — Dock artık harici renkleri izliyor.|Uyum kapatıldı — önceki palet geri yüklendi.|Host Palet Uyumu|Önceki paletinizi yedekleyip Ad Astra belirteçlerini almak için Host paletine geçin.|Etkin değil|Etkin değil|Ad Astra tema motoru bu pencerede henüz yüklenmedi. Sohbette yapay zekâdan Ad Astra Studio konsolunu açmasını isteyin, enjeksiyonu etkinleştirip uygulamayı yeniden başlattıktan sonra uyumu açabilirsiniz.',
    vi: 'Giới thiệu giao diện|Chủ đề chính thức|Kho GitHub|Không gian xưởng gốm ấm áp và quả cầu cực quang 3D dành riêng cho Antigravity.|Xưởng gốm bốn mùa::Terracotta, Porcelain, Lilac Mint và Deep Night sáng tối phân tầng êm dịu.|Quả cầu cực quang 3D::Cầu kính mờ chuyển động mượt mà và tự động nghỉ tiết kiệm năng lượng.|Chữ quang học::Google Sans Flex kết hợp điều khiển đàn hồi nhẹ nhàng giúp đọc lâu không mỏi mắt.|Âm thanh gốm nhẹ::Hiệu ứng âm gốm tùy chọn, tương thích tự nhiên với Antigravity và bản độc lập.|MIT · Bên ngoài|Đã phát hiện giao diện ngoài Ad Astra. Bật đồng bộ để Prism Dock kế thừa màu sắc và bề mặt trực tiếp.|Đồng bộ Host::Chuyển sang bảng màu Host đồng thời lưu lại thiết lập trước để hoàn tác nhanh.|Hai cực sáng tối::Chuyển đổi hài hòa giữa buồng lái Starfield tối và Lunar sáng.|Chung sống an toàn::Prism không sửa hay gỡ giao diện ngoài, chỉ kết nối qua biến CSS.|Ghi nhận MIT::Ảnh bìa được cắt từ ảnh giới thiệu README của kho gốc.|Đồng bộ giao diện ngoài Starfield & Lunar|Bên ngoài|Bật đồng bộ|Đang đồng bộ|Đã bật đồng bộ Ad Astra — Dock tự động theo màu giao diện ngoài.|Đã tắt đồng bộ — đã khôi phục bảng màu trước.|Đồng bộ bảng màu Host|Chuyển sang Host để kế thừa token Ad Astra trực tiếp và sao lưu bảng màu cũ.|Chưa kích hoạt|Chưa kích hoạt|Công cụ giao diện Ad Astra chưa được nạp trong cửa sổ này. Hãy nhờ AI trong khung chat mở bảng điều khiển Ad Astra Studio, bật tiêm giao diện rồi khởi động lại ứng dụng để bật đồng bộ.',
    'pt-BR': 'Visão geral do tema|Tema oficial|Repositório GitHub|Estúdio cerâmico acolhedor e orbe aurora 3D criado para o Antigravity.|Estúdios cerâmicos::Terracotta, Porcelain, Lilac Mint e Deep Night em camadas suaves claras e escuras.|Orbe aurora 3D::Esfera de vidro fosco fluida com repouso automático sem consumo ocioso.|Tipografía óptica::Google Sans Flex e controles suaves feitos para leitura longa sem cansaço visual.|Acústica cerâmica::Toques cerâmicos opcionais, encaixe nativo no Antigravity e detecção automática.|MIT · Externo|Tema externo Ad Astra detectado. Ative a sinergia para herdar suas cores e superfícies no Prism Dock.|Sinergia Host::Muda para a paleta Host salvando seu preset anterior para restaurar quando quiser.|Dupla polaridade::Adapta-se com clareza entre os modos Starfield escuro e Lunar claro.|Convivência limpa::O Prism não altera nem remove o tema externo; apenas conecta tokens CSS.|Atribuição MIT::Capa recortada da imagem de destaque do README oficial do repositório.|Sinergia externa Starfield e Lunar|Externo|Ativar sinergia|Sinergia ativa|Sinergia Ad Astra ativada — Dock segue os tokens externos.|Sinergia desactivada — paleta anterior restaurada.|Sinergia de paleta Host|Mude para Host para herdar tokens do Ad Astra ao vivo e salvar sua paleta anterior.|Inativo|Inativo|O mecanismo de tema Ad Astra ainda não foi carregado nesta janela. Peça à IA no chat para abrir o console do Ad Astra Studio, ativar a injeção e reiniciar o aplicativo para habilitar a sinergia.',
  };
  const DICT = Object.freeze(Object.fromEntries(Object.entries(ROWS).map(([l, row]) => {
    const vals = row.split('|'), map = {};
    for (let i = 0; i < KEYS.length; i += 1) map[KEYS[i]] = vals[i] || '';
    return [l, Object.freeze(map)];
  })));
  const normLang = (raw) => {
    const s = S(raw || 'en').trim().toLowerCase();
    return /^zh-(tw|hk)|hant/.test(s) ? 'zh-TW' : s.startsWith('zh') ? 'zh-CN' : s.startsWith('pt') ? 'pt-BR' : (['ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi'].find((k) => s.startsWith(k)) || 'en');
  };
  const rt = (ctx, key) => {
    const l = normLang(ctx?.state?.lang || ctx?.state?.config?.language);
    return (DICT[l] || DICT.en)[key] || DICT.en[key] || key;
  };

  function renderThemeReadmeCard(el, ctx, opts = {}) {
    const tid = S(opts.themeId || '').trim().toLowerCase();
    const pack = opts.pack || null;
    const isBr = tid === 'borealis';
    const isAs = tid === 'astra';
    const repoUrl = sanitizeRepoUrl(pack?.repoUrl || pack?.repository || pack?.homepage, isBr ? DEFAULT_BOREALIS_REPO : (isAs ? DEFAULT_ASTRA_REPO : ''));
    const repoSlug = repoUrl ? repoUrl.replace(/^https:\/\/github\.com\//i, '').replace(/\/+$/, '') : '';
    const lead = isBr ? rt(ctx, 'brLead') : (isAs ? rt(ctx, 'asLead') : S(pack?.description || opts.fallbackDesc || ''));

    const items = [];
    if (isBr || isAs) {
      const pfx = isBr ? 'br' : 'as';
      for (const k of [`${pfx}H1`, `${pfx}H2`, `${pfx}H3`, `${pfx}H4`]) {
        const parts = rt(ctx, k).split('::');
        if (parts[0]) items.push([parts[0], parts[1] || '']);
      }
    } else if (A(pack?.highlights)) {
      for (const h of pack.highlights.slice(0, 4)) {
        if (typeof h === 'string' && h.trim()) items.push([h.trim(), '']);
        else if (h && typeof h === 'object' && h.title) items.push([S(h.title), S(h.desc || '')]);
      }
    }

    const head = el('div', { class: 'pd-readme-head' },
      el('h4', { class: 'pd-readme-title', text: rt(ctx, 'readmeTitle') }),
      isBr ? el('span', { class: 'micro-badge is-ok', text: rt(ctx, 'signedBadge') })
        : (isAs ? el('span', { class: 'micro-badge is-ok', text: rt(ctx, 'asBadge') }) : null)
    );
    const children = [head, lead ? el('p', { class: 'pd-readme-lead', text: lead }) : null];
    if (items.length) {
      children.push(el('ul', { class: 'pd-readme-list' }, ...items.map(([title, desc]) =>
        el('li', { class: 'pd-readme-item' },
          el('span', { class: 'pd-readme-dot', 'aria-hidden': 'true' }),
          el('div', { class: 'pd-readme-copy' },
            el('strong', { class: 'pd-readme-h', text: title }),
            desc ? el('span', { class: 'pd-readme-d', text: desc }) : null
          )
        )
      )));
    }
    if (repoUrl) {
      const link = el('a', {
        class: 'pd-repo-link',
        href: repoUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
        'data-testid': `pd-theme-repo-link-${tid || 'ext'}`,
      },
        el('span', { class: 'pd-repo-label', text: rt(ctx, 'repoBtn') }),
        el('span', { class: 'pd-repo-slug', text: repoSlug }),
        el('span', { class: 'pd-repo-arrow', text: '\u2197', 'aria-hidden': 'true' })
      );
      children.push(el('div', { class: 'pd-readme-foot' }, link));
    }
    return el('section', { class: 'pd-readme-card', 'data-testid': `pd-theme-readme-${tid || 'ext'}` }, ...children);
  }

  function renderAstraCard(el, ctx, opts = {}) {
    const astraLive = opts.astraLive !== false;
    const synOn = astraLive && Boolean(opts.synOn);
    const lt = opts.lt || ((c, k) => rt(c, k));
    const aBtn = el('button', {
      type: 'button',
      class: (!astraLive || synOn) ? 'btn-subtle' : 'btn-primary',
      text: lt(ctx, !astraLive ? 'astraInactiveBtn' : (synOn ? 'astraOnBtn' : 'astraEnableBtn')),
      ...(astraLive ? null : { disabled: true, 'aria-disabled': 'true' }),
      'data-theme-action': 'astra-synergy',
      'data-testid': 'pd-theme-astra-btn',
      'aria-pressed': synOn ? 'true' : 'false',
      onClick: (ev) => { ev?.stopPropagation?.(); if (astraLive) opts.onToggle?.(); },
    });
    if (!astraLive) aBtn.disabled = true;
    const aCard = el('div', {
      class: `pd-theme-card is-clickable${synOn ? ' is-active' : ''}`,
      'data-theme-id': 'astra',
      'data-theme-source': 'external',
      'data-astra-live': astraLive ? '1' : '0',
      'data-testid': 'pd-theme-card-astra',
    },
      opts.coverBox,
      el('div', { class: 'pd-theme-foot' },
        el('div', { class: 'pd-theme-meta' },
          el('div', { class: 'pd-theme-title-row' }, el('strong', { class: 'pd-theme-name', text: 'Ad Astra' })),
          el('p', { class: 'pd-theme-tagline', text: lt(ctx, 'astraTag') })
        ),
        el('div', { class: 'pd-theme-act' }, aBtn)
      )
    );
    opts.bindCardNav?.(aCard, 'astra');
    return aCard;
  }

  function renderAstraDetail(body, el, ctx, opts = {}) {
    const lt = opts.lt || ((c, k) => rt(c, k));
    const astraLive = opts.astraLive !== false;
    const isActive = astraLive && Boolean(opts.isActive);
    body.appendChild(el('div', { class: 'pd-detail-hero', 'data-testid': 'pd-theme-detail-hero-astra' }, opts.coverBox));
    const K = ctx?.uiKit || G.__agPrismDockUiKit;
    const descText = lt(ctx, astraLive ? 'astraSynergyDesc' : 'astraInactiveDesc');
    const synCard = el('section', { class: 'pd-theme-update-card', 'data-dock-section': 'themes-astra-synergy', 'data-astra-live': astraLive ? '1' : '0', 'data-testid': 'prism-astra-synergy-card' });
    if (typeof K?.toggleRow === 'function') {
      synCard.appendChild(K.toggleRow(ctx, {
        key: 'astraSynergy', fieldId: 'astraSynergy',
        title: lt(ctx, 'astraSynergyTitle'), desc: descText,
        checked: isActive, disabled: !astraLive, defaultValue: false, reset: false,
        testId: 'prism-astra-synergy-switch',
        attrs: { 'data-testid': 'prism-dock-ctrl-astraSynergy' },
        onChange: () => { if (astraLive) opts.onToggle?.(); },
      }));
    } else {
      synCard.appendChild(el('div', { class: 'ctrl-row', 'data-testid': 'prism-dock-ctrl-astraSynergy' },
        el('div', { class: 'ctrl-info' }, el('span', { class: 'ctrl-label', text: lt(ctx, 'astraSynergyTitle') }), el('span', { class: 'ctrl-desc', text: descText })),
        el('button', { type: 'button', role: 'switch', class: `dock-switch${isActive ? ' is-on' : ''}`, ...(astraLive ? null : { disabled: true, 'aria-disabled': 'true' }), 'aria-checked': isActive ? 'true' : 'false', 'data-testid': 'prism-astra-synergy-switch', onClick: () => { if (astraLive) opts.onToggle?.(); } })
      ));
    }
    body.appendChild(synCard);
    body.appendChild(renderThemeReadmeCard(el, ctx, { themeId: 'astra', pack: { repoUrl: DEFAULT_ASTRA_REPO } }));
  }

  const api = Object.freeze({ renderThemeReadmeCard, renderAstraCard, renderAstraDetail, sanitizeRepoUrl, DEFAULT_BOREALIS_REPO, DEFAULT_ASTRA_REPO, DICT, rt });
  if (typeof module === 'object' && module.exports) module.exports = api;
  G.__agPrismThemeReadme = api;
  if (typeof window !== 'undefined' && window) window.__agPrismThemeReadme = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
