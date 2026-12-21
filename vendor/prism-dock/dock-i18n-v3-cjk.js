// Obsidian Prism -- Prism Dock v3 11-Locale Extension Dictionary (CJK Pack: zh-CN, zh-TW, ja, ko)
(function(r){'use strict';
var G=r||(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:null);
var K=[].concat(
  'wpRmTitle|wpRmDesc|wpRmResumeBtn|wpRmResumedToast|wpDepFfmpegTitle|wpDepFfmpegDesc|wpDepWeTitle|wpDepWeDesc|wpDepCopyCmdBtn|wpDepCmdCopied|wpDepRecheckBtn|wpDepRechecking|wpDepReadyBadge|wpDepMissingBadge'.split('|'),
  'wpLightVeilHint|wpLightModeBadge|aiPePreset|aiPePresetConcise|aiPePresetArch|aiPePresetDebug|aiPePresetElaborate|aiPeRecentCtx|aiPeRecentCtxDesc|appAstraTitle|appAstraBadge|appAstraDesc|appAstraToggle|appAstraEnabledToast|appAstraDisabledToast'.split('|'),
  'swSecCoreApp|swSecOpticsFine|swSecType|swSpecimenTag|swTypeSample|swSecCoreWp|swSecWpAdv|swStatModRun|swStatAiReady|swStatAiIdle|swStatWsReady|swStatMascotReady|swActionInstall|swActionEdit'.split('|'),
  'er.upd.w|er.upd.y|er.upd.a|er.upa.w|er.upa.y|er.upa.a|dock.sys.updateManual|dock.sys.autoPromptRelaunch|dock.sys.autoPromptRelaunchDesc|wsTelVialMode|wsVialModeVial|wsVialModeBar'.split('|')
);
var R={
  'zh-CN':[
    '动态壁纸已因系统减弱动画而暂停|系统已开启「减少动态效果」，当前画面已自动定格。可一键忽略该设置并立即恢复播放。|开启动态播放|已开启忽略减弱动画，动态壁纸恢复播放|未检测到 FFmpeg|渲染 Steam 动态场景需要本机安装 FFmpeg；当前壁纸已保留，装完后点击重新检测即可。|未检测到 Wallpaper Engine|请先在 Steam 安装并至少启动一次 Wallpaper Engine，再应用动态场景壁纸。|复制安装命令|已复制安装命令|重新检测|检测中…|环境就绪|缺少依赖',
    '浅色模式自动启用通透柔光遮罩，壁纸常亮不暂停并保持文字清晰。|浅色柔光|默认增强预设|精简|架构|排错|展开|携带近 3 轮上下文|润色提示词时参考最近 3 轮对话，更贴合当前语境|外部主题协同|已检测到 Ad Astra|开启后自动切换原版色板，把大面积底色让位给 Ad Astra；关闭后立即恢复 Prism 调色板（不修改外部插件文件）。|启用主题协同|已开启外部主题协同，底色已让位给 Ad Astra|已关闭外部主题协同，已恢复 Prism 调色板',
    '核心外观|精细光学微调|字体与排印|实时光学标本|光学排印样本|核心画面|画面进阶与护眼|模块运行|就绪|待配置|工作台组件|桌宠舞台|安装|编辑',
    '更新包校验失败。|未能通过 SHA-256 完整性校验或未找到校验文件。|请重试或从 GitHub Releases 手动下载。|更新归档安全校验未通过。|压缩包超出解压限制或包含不安全路径/条目。|请直接从 GitHub Releases 下载官方版本。|当前平台需手动更新，请从 GitHub Releases 下载最新安装包|未连接时提醒修复重开|检测到 Antigravity 无调试端口启动时提示一键重开恢复插件|上下文面板样式|实体试管|极简长条'
  ].join('|').split('|'),
  'zh-TW':[
    '動態桌布已因系統減少動態效果而暫停|系統已開啟「減少動態效果」，目前畫面已自動定格。可一鍵略過此設定並立即恢復播放。|開啟動態播放|已略過系統減少動態設定，動態桌布恢復播放|未偵測到 FFmpeg|算繪 Steam 動態場景需要本機安裝 FFmpeg；目前桌布不受影響，安裝完成後點選重新偵測即可。|未偵測到 Wallpaper Engine|請先在 Steam 安裝並至少啟動一次 Wallpaper Engine，再套用動態場景桌布。|複製安裝指令|已複製安裝指令|重新偵測|偵測中…|環境就緒|缺少相依套件',
    '淺色模式自動啟用通透柔光遮罩，桌布持續顯示不暫停並維持文字清晰。|淺色柔光|預設增強風格|精簡|架構|除錯|展開|攜帶近 3 輪上下文|潤飾提示詞時參考最近 3 輪對話，更貼合目前語境|外部主題協同|已偵測到 Ad Astra|開啟後自動切換原版色盤，將大面積底色讓位給 Ad Astra；關閉後立即恢復 Prism 調色盤（不修改外部外掛檔案）。|啟用主題協同|已開啟外部主題協同，底色已讓位給 Ad Astra|已關閉外部主題協同，已恢復 Prism 調色盤',
    '核心外觀|精細光學微調|字體與排印|即時光學標本|光學排印樣本|核心畫面|畫面進階與護眼|模組執行|就緒|待設定|工作台元件|桌寵舞台|安裝|編輯',
    '更新檔驗證失敗。|未通過 SHA-256 完整性驗證或找不到雜湊檔。|請重試或至 GitHub Releases 手動下載。|更新封存檔安全性驗證失敗。|壓縮檔超出解壓縮限制或包含不安全路徑與項目。|請直接至 GitHub Releases 下載官方版本。|目前平台需手動更新，請至 GitHub Releases 下載最新安裝套件|未連線時提醒修復重開|偵測到 Antigravity 未啟用連接埠啟動時提示一鍵重開恢復外掛|上下文面板樣式|實體試管|極簡長條'
  ].join('|').split('|'),
  ja:[
    '視覚効果の軽減により動的壁紙が一時停止中|OS の「視差効果を減らす」が有効なため静止表示になっています。ここから無視して再生を再開できます。|アニメーション再生を有効化|視覚効果の軽減を無視し、動的壁紙の再生を再開しました|FFmpeg が見つかりません|Steam シーン壁紙の描画にはローカルの FFmpeg が必要です。現在の壁紙は維持されます。導入後に再確認してください。|Wallpaper Engine が見つかりません|Steam で Wallpaper Engine をインストールし、一度起動してからシーン壁紙を適用してください。|インストールコマンドをコピー|インストールコマンドをコピーしました|再確認|確認中…|準備完了|環境不足',
    'ライトモードでは柔らかな透過ベールを自動適用し、壁紙を止めずに文字の視認性を保ちます。|ライトベール|既定の強化プリセット|簡潔|設計|デバッグ|詳細|直近 3 ターンの文脈を含める|プロンプト推敲時に直近 3 往復の会話を取り込み、文脈に沿った仕上がりにします|外部テーマ連携|Ad Astra を検出|オンにすると標準パレットへ自動切替し、広い背景色を Ad Astra に委ねます。オフで即座に Prism パレットへ戻ります（外部ファイルは変更しません）。|テーマ連携を有効化|外部テーマ連携をオンにし、背景色を Ad Astra に委ねました|外部テーマ連携をオフにし、Prism パレットを復元しました',
    'コア外観|光学微調整|フォントと組版|ライブ光学標本|光学組版サンプル|コア画面|画面詳細と保護|モジュール稼働|準備完了|未設定|ワークスペース|マスコット舞台|導入|編集',
    '更新の検証に失敗しました。|SHA-256 整合性検証に失敗したかチェックサムが見つかりません。|再試行するか GitHub Releases から手動で入手してください。|更新アーカイブが安全性検証に失敗しました。|展開上限超過または安全でないパス・エントリが含まれています。|GitHub Releases から公式パッケージを直接入手してください。|この環境は手動更新が必要です。GitHub Releases から最新版を入手してください|未接続時に再起動修復を案内|接続ポートなしで起動された場合に再起動案内を表示します|コンテキスト表示|試験管|スリムバー'
  ].join('|').split('|'),
  ko:[
    '동작 줄이기 설정으로 라이브 배경화면이 일시정지됨|시스템에서 동작 줄이기가 켜져 있어 배경화면이 정지 상태입니다. 여기서 무시하고 바로 재생을 재개할 수 있습니다.|동적 재생 켜기|동작 줄이기를 무시하고 라이브 배경화면 재생을 재개했습니다|FFmpeg를 찾을 수 없음|Steam 씬 배경화면을 렌더링하려면 로컬 FFmpeg가 필요합니다. 현재 배경화면은 유지되며 설치 후 다시 확인하세요.|Wallpaper Engine을 찾을 수 없음|Steam에서 Wallpaper Engine을 설치하고 최소 한 번 실행한 뒤 씬 배경화면을 적용하세요.|설치 명령 복사|설치 명령이 복사되었습니다|다시 확인|확인 중…|준비됨|구성 필요',
    '라이트 모드에서는 부드러운 반투명 베일이 자동 적용되어 배경화면을 멈추지 않고 텍스트 가독성을 유지합니다.|라이트 베일|기본 향상 프리셋|간결|아키텍처|디버그|상세|최근 3턴 맥락 포함|프롬프트를 다듬을 때 최근 3턴의 대화를 참고해 현재 맥락에 맞춥니다|외부 테마 연동|Ad Astra 감지됨|켜면 기본 팔레트로 자동 전환해 넓은 배경색을 Ad Astra에 양보하며, 끄면 즉시 Prism 팔레트로 복원됩니다(외부 플러그인 파일 미수정).|테마 연동 사용|외부 테마 연동을 켜고 배경색을 Ad Astra에 양보했습니다|외부 테마 연동을 끄고 Prism 팔레트를 복원했습니다',
    '핵심 외관|세부 광학 조정|글꼴 및 조판|실시간 광학 표본|광학 조판 샘플|핵심 화면|고급 화면·시력 보호|모듈 실행|준비됨|설정 필요|작업 공간 요소|마스코트 무대|설치|편집',
    '업데이트 무결성 검증에 실패했습니다.|SHA-256 체크섬 검증에 실패했거나 해시를 찾을 수 없습니다.|다시 시도하거나 GitHub Releases에서 수동으로 내려받으세요.|업데이트 아카이브가 안전성 검사를 통과하지 못했습니다.|압축 해제 한도를 초과했거나 안전하지 않은 경로·항목이 있습니다.|GitHub Releases에서 공식 패키지를 직접 내려받으세요.|수동 업데이트가 필요합니다. GitHub Releases에서 최신 패키지를 내려받으세요|연결 끊김 시 재시작 안내|디버그 포트 없이 실행 시 원클릭 재시작 복구 프롬프트를 표시합니다|컨텍스트 표시|시험관|슬림바'
  ].join('|').split('|'),
};
var B=['appThemeBorealis','appBorealisHomePreset','ao.borealisTerracotta','ao.borealisPorcelain','ao.borealisLilacMint','ao.borealisDeepNight','tabThemes','themesExtHint','wpUnsupportedTitle','wpUnsupportedDesc','wpUnsupportedCta','masUnsupportedTitle','masUnsupportedDesc','modThemeUnsupported'];
var T={
  'zh-CN':['Borealis','Borealis 首页配色','陶土','瓷白','丁香薄荷','深夜','主题','已为外部 Ch30 主题预留扩展槽位（安装后自动显现）','当前主题不支持壁纸','当前主题使用专属画布，如需动态壁纸请先切回 Classic 等兼容主题。','前往主题栏','当前主题暂不支持桌宠','当前主题暂未开放桌宠系统，请先切回 Classic 等兼容主题。','当前主题暂不支持'],
  'zh-TW':['Borealis','Borealis 首頁配色','陶土','瓷白','丁香薄荷','深夜','主題','已為外部 Ch30 主題預留擴充槽位（安裝後自動顯示）','目前主題不支援桌布','目前主題使用專屬畫布，如需動態桌布請先切回 Classic 等相容主題。','前往主題頁','目前主題暫不支援桌寵','目前主題暫未開放桌寵系統，請先切回 Classic 等相容主題。','目前主題暫不支援'],
  ja:['ボレアリス','Borealis ホーム配色','テラコッタ','ポーセリン','ライラックミント','ディープナイト','テーマ','外部 Ch30 テーマ用の拡張スロットを予約済み（導入時に自動表示）','このテーマは壁紙非対応です','このテーマは専用キャンバスを使用するため、壁紙を使うには Classic 等へ切り替えてください。','テーマへ移動','このテーマはマスコット非対応です','このテーマはマスコット未対応です。Classic 等へ切り替えてください。','現テーマ非対応'],
  ko:['보레알리스','Borealis 홈 팔레트','테라코타','포슬린','라일락 민트','딥 나이트','테마','외부 Ch30 테마 확장 슬롯이 예약되어 있습니다(설치 시 자동 표시)','현재 테마는 배경화면 미지원','전용 캔버스를 쓰는 테마입니다. 배경화면을 사용하려면 Classic 등으로 전환하세요.','테마로 이동','현재 테마는 마스코트 미지원','마스코트를 지원하지 않는 테마입니다. Classic 등으로 전환하세요.','현재 테마 미지원']
};
K=K.concat(B);
for(var l in R)R[l]=R[l].concat(T[l]||T['zh-CN']);
var reg=G?(G.__agPrismDockI18n=G.__agPrismDockI18n||{packs:{}}):{packs:{}};
if(!reg.packs||typeof reg.packs!=='object')reg.packs={};
for(var l in R){var v=R[l],t=reg.packs[l]||(reg.packs[l]={});for(var j=0;j<K.length;j++)t[K[j]]=v[j]||'';}
if(typeof window!=='undefined'&&window!==G)window.__agPrismDockI18n=reg;
if(typeof module==='object'&&module.exports)module.exports=reg;
})(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:null);
