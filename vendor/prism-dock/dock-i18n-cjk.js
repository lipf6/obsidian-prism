// Obsidian Prism -- Prism Dock 9-Locale Dictionary (CJK Pack: zh-CN, zh-TW, ja, ko)
(function(r){'use strict';
var G=r||(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:null);
var K=[].concat(
  'dockTitle|dockTriggerTooltip|tabAppearance|tabWallpaper|tabWorkspace|tabMascot|tabAi|tabSystem|railAddTooltip|actToggleTheme|actPin|actUnpin|actPeek|actClose|searchPlaceholder|searchClear|modifiedPill|modifiedFilterEmpty|searchNoMatch|searchDisabledModule|btnReenableModule|btnResetDefault|confirmCancel|confirmOk|statusOffline'.split('|'),
  'statusSaved|appGrpTheme|appThemeMode|appThemeAuto|appThemeDark|appThemeLight|appThemeId|appThemeClassic|appThemeHiddenNote|appGrpAtmosphere|appPalette|appDarkAuraStyle|appDarkAura|appLightPreset|appAccentTone|appAmbient|appCornerStyle|appLogoInk|appGrpTypo|appChatFont|appChatFontCustom|appCodeFont|appCodeFontCustom|appGrpMotion|appHomeLayout'.split('|'),
  'appHomeGlow|appHomeRipple|appConvRipple|appMotionLevel|appPerfMode|appTargetFps|appAdvTitle|appCodeLigatures|appIgnoreReducedMotion|wpMasterEnable|wpSubGallery|wpSubOptics|wpCuratedWorlds|wpWorldCaustics|wpWorldBlinds|wpWorldMica|wpWorldFacets|wpWorldMeridian|wpLocalImport|wpPickFile|wpPathPlaceholder|wpApplyPath|wpSteamTitle|wpSteamDetect|wpSteamAuth'.split('|'),
  'wpSteamScan|wpSteamEmpty|wpRecentTitle|wpOpticsMood|wpMoodAuto|wpMoodEditorial|wpMoodFocus|wpMoodImmersive|wpOpticsStage|wpStageMelt|wpStageIsland|wpStageAperture|wpOpacity|wpBlur|wpFit|wpFitCover|wpFitContain|wpPauseBlur|wpDisableDesc|wpDisableBtn|wsGrpTelemetry'.split('|'),
  'wsTelModule|wsTelQuota|wsGrpModelInput|wsPickerMode|wsPicker2d|wsPicker3d|wsDlcInstall|wsDlcUninstall|wsEffortModule|wsEffortMemory|wsComposerRestyle|wsPlaceholderStyle|wsSmoothCaret|wsGrpSidebar|wsSidebarRestyle|wsSidebarCompact|wsSidebarNavFold|wsProjectPartitions|wsOmniModule|wsLinkTarget|wsSidebarStudio|wsScrollMotion|wsContextMenu|masGrpRoster'.split('|'),
  'masCrab|masMinis|masQuad|masQuadMinis|masOff|masDisableBtn|aiHostBridgeTitle|aiShowThinking|aiBridgeFallback|aiOpenNativeSettings|aiProfilesTitle|aiProfileAdd|aiProfileEmpty|aiProfileName|aiProfileProtocol|aiProfileBaseUrl|aiProfileApiKey|aiProfileApiKeyKeep|aiProfileDefaultModel|aiProfileTimeout|aiProfileUseProxy|aiProfileTest|aiThoughtTitle'.split('|'),
  'aiThoughtOff|aiThoughtMachine|aiThoughtLlm|aiThoughtTrigger|aiThoughtView|aiSuggesterTitle|aiSuggesterEnable|aiBindProfile|aiSelectProfile|aiQuickAddProfile|aiModelOverride|aiModelOverrideHint|aiDisableBtn|sysSubManage|sysGrpLang|sysLanguage|sysHostLoc|sysGrpProxy|sysProxySummary|sysGrpStorage|sysAutoArchive|sysArchiveNow|sysOpenArchiveDir|sysSnapshotsTitle|sysSnapshotCreate'.split('|'),
  'sysSnapshotRestore|sysSnapshotDiffTitle|sysSnapshotEmpty|sysExportConfig|sysImportConfig|sysResetAll|sysAdvTitle|sysPollInterval|sysModulesTitle|sysDlcTitle|sysShowDlc|sysDlcImportZip|sysAboutTitle|sysCheckUpdate|sysOpenNativeSettings|sysAckTitle|sysUninstallBtn|sysUninstallConfirm|dock.ai.bilingual|dock.ai.bridgeFallbackToast|dock.ai.editProfile|dock.ai.errNameRequired|dock.ai.errUrlRequired|dock.ai.expand|dock.ai.featuresTitle'.split('|'),
  'dock.ai.footerHint|dock.ai.immersive|dock.ai.modelPh|dock.ai.noKey|dock.ai.preload|dock.ai.probing|dock.ai.profileNamePh|dock.ai.profileSaved|dock.ai.profileSavedBound|dock.ai.profilesUnavailable|dock.ai.zeroProfileHint|dock.sys.applyUpdate|dock.sys.autoUpdate|dock.sys.checkingUpdate|dock.sys.diffNoChanges|dock.sys.dlcImported|dock.sys.dlcInstallFail|dock.sys.dlcInstalled|dock.sys.dlcInstalledToast|dock.sys.dlcRemoveFail|dock.sys.dlcRemoved|dock.sys.dlcZipEmpty|dock.sys.dlcZipPh'.split('|'),
  'dock.sys.exportedToast|dock.sys.importApply|dock.sys.importEmpty|dock.sys.importHint|dock.sys.importedToast|dock.sys.langUpdated|dock.sys.loadingModules|dock.sys.noModules|dock.sys.proxyCustom|dock.sys.proxyDirect|dock.sys.proxyFollowSystem|dock.sys.proxySaved|dock.sys.resetConfirm|dock.sys.resetDone|dock.sys.restoreConfirm|dock.sys.restoredToast|dock.sys.snapCreated|dock.sys.uninstallDone|dock.sys.upToDate|dock.sys.updateApplied|dock.sys.updateAvailable|dock.sys.updateChannel|dock.sys.updateCheckFail|dock.sys.updateIdle|wallpaper.opticsDirectorTitle'.split('|'),
  'wallpaper.opticsPlaybackTitle|sysFirstRunHint|ao.host|ao.obs|ao.warm|ao.prism|ao.neon|ao.subtle|ao.bal|ao.vivid|ao.crys|ao.alab|ao.follow|ao.cobalt|ao.iris|ao.amber|ao.mono|ao.sharp|ao.soft|ao.accent|ao.fg|ao.def|ao.sysSans|ao.custom'.split('|'),
  'ao.studio|ao.classic|ao.off|ao.med|ao.full|ao.std|ao.ultra|ao.perf|ao.qual|ao.native|wpTypeScene|wpTypeVideo|wpTypeImage|wpAdaptiveTint|wpResetMediaPreset|wpManualPathToggle|wpScanning|wpDetecting|wpAuthorizing|wpFavAdd|wpFavRemove|wpEmptyFav|wpEmptyRecent|masTavernTitle'.split('|'),
  'masTavernDesc|masTavernOpen|masTavernOpening|masTavernClose|masTavernLineup|wpSceneNeedDlc|wpSceneDlcTitle|wpSceneDlcDesc|wpSceneDlcInstall|wpSceneDlcWinOnly|wpSceneModeLoop|wpSceneWgcHint|wpSceneNoProps|wpSceneRenderBtn|wpSceneRendering|wpSceneRenderDone|wpSceneRenderFail|wpSceneApplied|wpSceneCachedBadge|wpScenePendingBadge|wpSceneLiveRunning|wpSceneLiveStarted|wpSceneModeNowLive|wpSceneModeNowBaked'.split('|'),
  'wpSceneSwitchToBaked|wpSceneSwitchToLive|sysLastArchiveFail|masCrabSub|masMinisSub|masQuadSub|masQuadMinisSub|masOffSub|masRosterHint|masRoleCrab|masRoleCat|masRoleDragon|masRoleWhale|masRoleMinis|masTavernHint|masTavernOn|masTavernOff|masTavern2dNote|masFooterNote|dockResizeLabel|inputUnsaved|dirtyLeaveTitle|dirtyLeaveDesc|dirtyLeaveStay|dirtyLeaveDiscard|toastUndo|toastCleanCache|sysModGrpBeta|modTitleCodexSuite|modDescCodexSuite|modTipCodexSuite'.split('|')
);
var R={
  'zh-CN':[
    '棱镜控制坞|打开 / 收起 Prism 控制坞|外观|壁纸|工作区|桌宠|AI|系统|启用更多可选模块|切换深浅色主题|固定控制坞|取消固定|按住透视原图|关闭控制坞|搜索全部设置项…|清空搜索|已改 {n}|当前无已修改设置|未找到匹配设置项|匹配项位于已停用模块|重新启用模块|恢复默认|取消|确认|服务暂未连接',
    '已保存并生效|主题与模式|明暗模式|跟随系统|深色模式|浅色模式|主题套件|经典黑曜|部分配色由当前主题接管|配色与外观|主色调色板|暗色微光风格|暗色微光强度|浅色质感|强调色倾向|背景微光|圆角风格|图标颜色|字体与排版|对话正文字体|自定义正文字体|代码块字体|自定义代码字体|动效与性能|首页布局',
    '首页边缘流光|首页水波纹|对话区波纹|动效等级|性能档位|目标帧率|高级外观|代码连字|忽略减弱动画|启用壁纸|画廊与素材|画面调节|内置壁纸|深海微光|晴日百叶|柔雾云母|黑曜棱面|暮色余晖|本地图片 / 视频|选择媒体|图片或 MP4/WebM 路径…|应用路径|Steam 创意工坊|检测 Steam|授权目录',
    '扫描壁纸|未发现兼容 Steam 壁纸|最近使用|显示风格|自动|柔和|专注|沉浸|画面模式|融合|浮岛|取景|画面明透度|模糊|填充方式|裁切填满|完整居中|窗口切到后台时暂停动态壁纸|释放壁纸样式与媒体资源|停用壁纸|底栏与用量',
    '底栏状态信息|配额展示|模型与输入|选择器形态|2D 周期表|3D 键盘阵列|安装 3D 扩展包|卸载 3D 扩展包|推理深度滑块|记住推理深度|美化输入框样式|输入框提示语风格|顺滑光标|侧栏与工作台|美化侧边栏样式|紧凑行高|折叠导航|项目分栏|文件预览与右键|链接打开方式|对话模式切换|回底节奏|右键增强|桌宠阵容',
    '经典双宠|双宠 + 迷你蟹|四宠全员|四宠 + 迷你蟹|全部休息 (关)|停用桌宠|同步 Antigravity 设置|显示思考过程|在 Antigravity 设置中调整|打开 Antigravity 设置|AI 服务账号|新建账号|暂无账号，点击上方新建|账号名称|接口协议|接口地址|API 密钥|留空保留现有密钥|默认模型|超时 (ms)|走系统代理|测试连接|思考过程翻译',
    '关闭|本地机翻|AI 润色|触发时机|译文排版|提示词建议|启用建议|绑定账号|选择账号|快速新建|自定义模型 (可选)|留空用账号默认模型|停用 AI|常规与管理|语言与本地化|界面语言|同步翻译软件界面|网络与代理|代理状态|存储与归档|退出自动归档|立即归档|打开归档目录|配置快照|创建快照',
    '还原快照|差异预览|暂无快照|导出安全配置|导入配置|全部恢复默认|高级设置|检测间隔 (ms) · 重启后生效|模块总览|扩展包|显示扩展包目录|从 ZIP 导入|关于 Obsidian Prism|检查更新|打开 Antigravity 设置|协议与致谢|卸载 Obsidian Prism|确认卸载并清理文件？配置与壁纸保留。|双语对照|已打开 Antigravity 设置|编辑 AI 账号|请填账号名称|请填接口地址|展开时|思考翻译与建议',
    '不用 AI 可随时停用并隐藏此页|沉浸替换|例：gpt-4o-mini|未设密钥|预加载|正在检测设置…|例：DeepSeek / Gemini|已保存账号|已保存并绑定|AI 账号模块不可用|请先添加账号|立即更新|自动更新|检查中…|与当前配置无差异|扩展包已导入|安装失败|已安装|扩展包已安装|卸载失败|扩展包已卸载|请先输入 ZIP 路径|ZIP 扩展包路径',
    '已导出安全配置 (不含密钥)|导入|请先粘贴 JSON|粘贴配置 JSON（不含密钥）|配置已导入|语言已保存|加载模块中…|无模块信息|自定义代理|直连|跟随系统|代理已更新|恢复默认|已恢复默认|还原快照|已还原快照|快照已创建|已安排卸载|已是最新|更新已应用|发现新版本|更新通道|检查更新不可用|检查更新|画面风格',
    '氛围与快捷|点击棱镜图标或 Alt+Shift+P 打开控制坞|原版色板|黑曜|暖炭|棱镜|霓虹|轻柔|均衡|鲜明|晶莹|暖玉|跟随|钴蓝|鸢尾|琥珀|素灰|利落|圆润|强调色|前景色|默认|系统无衬线|自定义',
    '工作室|经典|关闭|适中|完整|标准|完整|性能|画质|原生|场景|视频|图片|跟随壁纸取色|重置当前画面|手动输入路径|扫描中…|检测中…|授权中…|收藏|取消收藏|暂无收藏壁纸|暂无最近使用|像素酒馆',
    '多宠物互动小舞台|打开酒馆|正在打开…|关闭酒馆|登场角色|场景 · 需扩展包|需安装场景引擎扩展包|安装后可定制 Steam 场景参数并生成高清循环壁纸|一键安装并启用|Steam 场景引擎扩展包仅支持 Windows|100% 原版定制高清循环|当前以高清省电循环模式运行|暂无可自定义属性|应用定制并生成高清原版循环壁纸|正在渲染生成循环壁纸…|高清循环壁纸已就绪并应用|场景渲染失败|已选定场景，请在下方调整属性或一键生成壁纸|已生成 · 可直接播放|待生成高清循环|实时渲染中 · 调参即生效|实时场景已启动|当前：实时场景|当前：省电高清循环视频',
    '转为省电高清循环视频（生成后自动降低显存占用）|切回实时场景（支持实时调参/时钟/鼠标）|上次归档未完成',
    '火蟹+猫|双宠+迷你|四宠|全员+迷你|隐藏留栏|预设或酒馆|火蟹|暗影猫|星尘龙|深海鲸|迷你蟹 ×3|点角色切灯|出战|休息|2D 舞台|随时可停|拖拽调宽|未保存|未保存更改|离开将丢草稿。|继续|放弃|撤销|清缓存…|实验性功能|交互与工作流增强|对话步骤聚合、穿插看图与全屏分屏协作|包含对话步骤折叠聚合、穿插看图与双图对照、全屏分屏主会话与图钉框选、每轮变更、防抢滚及原生设置/审批卡精修，可随时关闭退回原生。'
  ].join('|').split('|'),
  'zh-TW':[
    '稜鏡控制塢|開啟 / 收合 Prism 控制塢|外觀|桌布|工作區|桌寵|AI|系統|啟用可選模組|切換深淺主題|釘選控制塢|取消釘選|按住透視原圖|關閉控制塢|搜尋全部設定…|清除搜尋|已改 {n}|目前無已修改設定|找不到符合項目|符合項位於停用模組|重新啟用模組|恢復預設|取消|確認|服務暫未連線',
    '已儲存並生效|主題與模式|明暗模式|跟隨系統|深色模式|淺色模式|主題套件|經典黑曜|部分配色由目前主題接管|配色與外觀|主調色盤|暗色微光風格|暗色微光強度|淺色質感|強調色傾向|背景微光|圓角風格|圖示顏色|字體與排版|對話內文字體|自訂內文字體|程式碼字體|自訂程式碼字體|動效與效能|首頁版面',
    '首頁邊緣流光|首頁水波紋|對話區波紋|動效等級|效能檔位|目標幀率|進階外觀|程式碼連字|忽略減少動態|啟用桌布|畫廊與素材|畫面調節|內建桌布|深海微光|晴日百葉|柔霧雲母|黑曜稜面|暮色餘暉|本機圖片 / 影片|選擇媒體|圖片或 MP4/WebM 路徑…|套用路徑|Steam 工作坊|偵測 Steam|授權目錄',
    '掃描桌布|未發現相容 Steam 桌布|最近使用|顯示風格|自動|柔和|專注|沉浸|畫面模式|融合|浮島|取景|畫面明透度|模糊|填充方式|裁切填滿|完整置中|視窗切至背景時暫停動態桌布|釋放桌布樣式與媒體資源|停用桌布|底欄與用量',
    '底欄狀態資訊|配額顯示|模型與輸入|選擇器形態|2D 週期表|3D 鍵盤陣列|安裝 3D 擴充包|移除 3D 擴充包|推理深度滑桿|記住推理深度|美化輸入框樣式|輸入框提示語風格|順滑游標|側欄與工作台|美化側邊欄樣式|緊湊行高|摺疊導覽|專案分欄|檔案預覽與右鍵|連結開啟方式|對話模式切換|捲動回底|右鍵增強|桌寵陣容',
    '經典雙寵|雙寵 + 迷你蟹|四寵全員|四寵 + 迷你蟹|全員休息 (關)|停用桌寵|同步 Antigravity 設定|顯示思考過程|在 Antigravity 設定中調整|開啟 Antigravity 設定|AI 服務帳號|新增帳號|尚無帳號，點選上方新增|帳號名稱|介面協定|介面位址|API 金鑰|留空保留現有金鑰|預設模型|逾時 (ms)|經系統代理|測試連線|思考過程翻譯',
    '關閉|本機機翻|AI 潤飾|觸發時機|譯文排版|提示詞建議|啟用建議|綁定帳號|選擇帳號|快速新增|自訂模型 (可選)|留空用帳號預設模型|停用 AI|常規與管理|語言與在地化|介面語言|同步翻譯軟體介面|網路與代理|代理狀態|儲存與封存|結束自動封存|立即封存|開啟封存目錄|設定快照|建立快照',
    '還原快照|差異預覽|尚無快照|匯出安全設定|匯入設定|全部恢復預設|進階設定|偵測間隔 (ms) · 重啟後生效|模組總覽|擴充包|顯示擴充包目錄|從 ZIP 匯入|關於 Obsidian Prism|檢查更新|開啟 Antigravity 設定|授權與致謝|解除安裝 Obsidian Prism|確認解除安裝並清理檔案？設定與桌布保留。|雙語對照|已開啟 Antigravity 設定|編輯 AI 帳號|請填帳號名稱|請填介面位址|展開時|思考翻譯與建議',
    '不用 AI 可隨時停用並隱藏此頁|沉浸替換|例：gpt-4o-mini|未設金鑰|預先載入|正在偵測設定…|例：DeepSeek / Gemini|已儲存帳號|已儲存並綁定|AI 帳號模組不可用|請先新增帳號|立即更新|自動更新|檢查中…|與目前設定無差異|擴充包已匯入|安裝失敗|已安裝|擴充包已安裝|移除失敗|擴充包已移除|請先輸入 ZIP 路徑|ZIP 擴充包路徑',
    '已匯出安全設定 (不含金鑰)|匯入|請先貼上 JSON|貼上設定 JSON（不含金鑰）|設定已匯入|語言已儲存|載入模組中…|無模組資訊|自訂代理|直連|跟隨系統|代理已更新|恢復預設|已恢復預設|還原快照|已還原快照|快照已建立|已排程解除安裝|已是最新|更新已套用|發現新版本|更新頻道|檢查更新不可用|檢查更新|畫面風格',
    '氛圍與捷徑|點選稜鏡圖示或 Alt+Shift+P 開啟控制塢|原版色板|黑曜|暖炭|稜鏡|霓虹|輕柔|均衡|鮮明|晶瑩|暖玉|跟隨|鈷藍|鳶尾|琥珀|素灰|俐落|圓潤|強調色|前景色|預設|系統無襯線|自訂',
    '工作室|經典|關閉|適中|完整|標準|完整|效能|畫質|原生|場景|影片|圖片|跟隨桌布取色|重設目前畫面|手動輸入路徑|掃描中…|偵測中…|授權中…|收藏|取消收藏|尚無收藏桌布|尚無最近使用|像素酒館',
    '多寵物互動小舞台|開啟酒館|正在開啟…|關閉酒館|登場角色|場景 · 需擴充包|需安裝場景引擎擴充包|安裝後可自訂 Steam 場景參數並產生高畫質循環桌布|一鍵安裝並啟用|Steam 場景引擎擴充包僅支援 Windows|100% 原版自訂高畫質循環|目前以高畫質省電循環模式執行|暫無可自訂屬性|套用自訂並產生高畫質原版循環桌布|正在算繪循環桌布…|高畫質循環桌布已就緒並套用|場景算繪失敗|已選定場景，請在下方調整屬性或一鍵產生桌布|已產生 · 可直接播放|待產生高畫質循環|即時渲染中 · 調參即生效|即時場景已啟動|目前：即時場景|目前：省電高畫質循環影片',
    '轉為省電高畫質循環影片（產生後自動降低顯存佔用）|切回即時場景（支援即時調參/時鐘/滑鼠）|上次封存未完成',
    '火蟹+貓|雙寵+迷你|四寵|全員+迷你|隱藏留欄|預設或酒館|火蟹|暗影貓|星塵龍|深海鯨|迷你蟹 ×3|點角色切燈|出戰|休息|2D 舞台|隨時可停|拖曳調寬|未儲存|未儲存變更|離開將捨草稿。|繼續|捨棄|復原|清快取…|實驗性功能|互動與工作流增強|對話步驟聚合、穿插看圖與全螢幕分割協作|包含對話步驟折疊聚合、穿插看圖與雙圖對照、全螢幕分割主對話與圖釘框選、每輪變更、防搶捲及原生設定/審批卡精修，可隨時關閉退回原生。'
  ].join('|').split('|'),
  ja:[
    'Prism ドック|Prism ドックを開閉|外観|壁紙|ワークスペース|マスコット|AI|システム|モジュールを追加|明暗切替|固定|固定解除|長押しプレビュー|閉じる|設定を検索…|クリア|変更 {n}|変更項目なし|一致なし|無効モジュール内に一致|再有効化|既定に戻す|キャンセル|確認|サービス未接続',
    '保存して反映|テーマとモード|外観モード|システム連動|ダーク|ライト|テーマパック|Classic 黒曜|一部配色はテーマ管理|配色と外観|パレット|ダーク微光様式|微光強度|ライト質感|アクセント色|背景微光|角丸|アイコン色|文字|本文フォント|カスタム本文|コードフォント|カスタムコード|動作と性能|ホーム配置',
    '外周グロウ|ホーム波紋|チャット波紋|動作強度|性能モード|目標 FPS|詳細外観|リガチャ|視覚軽減を無視|壁紙を有効化|ギャラリー|画面調整|内蔵壁紙|深海の微光|晴日のブラインド|霞マイカ|黒曜ファセット|暮色の残光|ローカル素材|ファイル選択|画像・MP4/WebM パス…|適用|Steam ワークショップ|Steam 検出|フォルダ許可',
    'スキャン|対応 Steam 壁紙なし|最近使用|表示スタイル|自動|ソフト|集中|没入|表示モード|融合|カード|フレーム|透明度|ぼかし|フィット|画面に合わせる|全体表示|背面時に動画を一時停止|壁紙スタイルと素材を解放|壁紙を無効化|ステータスと使用量',
    '下部バー状態|クォータ表示|モデルと入力|ピッカー形式|2D 周期表|3D キーボード|3D 拡張パックを導入|3D 拡張パックを削除|推論スライダー|モデル毎記憶|入力欄のスタイル改善|入力ヒント表示|滑らかカーソル|サイドバー|サイドバーのスタイル改善|コンパクト行|ナビ折畳|プロジェクト分割|ファイル表示と右クリック|リンク先|チャット切替|最下部スクロール|右クリック拡張|マスコット編成',
    '定番ペア|ペア+ミニ蟹|4体共演|4体+ミニ蟹|お休み (切)|マスコット無効化|Antigravity 設定と同期|思考を表示|Antigravity 設定で変更|Antigravity 設定を開く|AI アカウント|アカウント追加|アカウント未登録|アカウント名|プロトコル|URL|API キー|空欄で既存キー保持|既定モデル|タイムアウト|プロキシ経由|接続テスト|思考翻訳',
    'オフ|ローカル翻訳|AI 翻訳|タイミング|レイアウト|プロンプト提案|提案を有効|アカウント|選択|クイック追加|モデル上書き|空欄で既定モデル使用|AI を無効化|管理と一般|言語|表示言語|アプリ UI を翻訳同期|ネットワーク|プロキシ状態|保存とアーカイブ|終了時アーカイブ|今すぐ保存|フォルダを開く|スナップショット|作成',
    '復元|差分プレビュー|スナップショットなし|安全出力|インポート|すべて初期化|詳細設定|監視間隔 (ms) · 再起動後反映|モジュール一覧|拡張パック|拡張一覧を表示|ZIP 導入|Prism について|更新確認|Antigravity 設定|謝辞とライセンス|アンインストール|注入ファイルを削除しますか？設定と壁紙は保護。|二言語|Antigravity 設定を開きました|AI アカウント編集|アカウント名を入力|URL を入力|展開時|思考翻訳と提案',
    '不要時はタブを非表示にできます|没入|例: gpt-4o-mini|キー未設定|先読み|設定を確認中…|例: DeepSeek / Gemini|保存しました|保存して適用しました|AI アカウント機能不可|先にアカウントを作成|今すぐ更新|自動更新|確認中…|現在設定と差分なし|拡張パックを導入しました|導入失敗|導入済|拡張パック導入完了|削除失敗|拡張パック削除完了|ZIP パスを入力|ZIP パックのパス',
    '安全設定を出力 (キー除外)|インポート|JSON を貼付|設定 JSON を貼付（キー除外）|設定をインポート|言語を保存|モジュール読込中…|モジュール情報なし|カスタム|直接接続|システム|プロキシ更新|初期化|既定値に戻しました|復元|スナップショットから復元|作成しました|削除を予定しました|最新です|更新を適用|新バージョンあり|更新チャンネル|更新確認不可|更新を確認|表示スタイル',
    '雰囲気と操作|右上プリズムか Alt+Shift+P で開閉|標準パレット|黒曜|ウォーム|プリズム|ネオン|控えめ|バランス|鮮明|クリスタル|アラバスター|連動|コバルト|アイリス|アンバー|モノ|シャープ|ソフト|アクセント|前景色|既定|システム|カスタム',
    'Studio|クラシック|オフ|中|フル|標準|ウルトラ|性能|高品質|ネイティブ|シーン|動画|画像|壁紙色連動|調整をリセット|パスを入力|スキャン中…|検出中…|許可中…|お気に入り|お気に入り解除|お気に入りなし|履歴なし|ピクセル酒場',
    'マスコット交流ステージ|酒場を開く|起動中…|酒場を閉じる|登場キャラ|シーン · 要拡張パック|シーンエンジン拡張パックが必要|導入すると Steam シーン設定を反映し HD ループ壁紙を生成|ワンクリック導入|Steam シーン拡張パックは Windows 専用です|100% 原版カスタム HD ループ|省電力 HD ループモードで動作中|調整可能な属性がありません|設定を反映して HD ループ壁紙を生成|HD ループ生成中…|HD ループ壁紙を適用しました|シーン生成に失敗しました|シーンを選択しました。下で調整または生成できます|生成済み · 再生可|HD ループ未生成|ライブシーン描画中 · 即時反映|ライブシーンを起動しました|現在：ライブシーン|現在：省電力 HD ループ動画',
    '省電力ループ動画へ変換（完了後に負荷を軽減）|ライブシーンに戻す（即時調整・時計・マウス対応）|前回のアーカイブ失敗',
    '炎ガニ+猫|定番+ミニ|全員|全員+ミニ|非表示|プリセット|炎ガニ|シャドウ猫|星屑ドラゴン|深海クジラ|ミニ蟹 ×3|クリック切替|出演|休み|2D 舞台|随時無効可|幅調整|未保存|未保存変更|下書きが消えます。|続ける|破棄|戻す|キャッシュ削除…|実験機能|対話・ワークフロー強化|手順折りたたみ・インライン画像・全画面分割協業|手順の折りたたみ、インライン画像表示、全画面分割チャット、変更要約、スクロール保護と設定・承認カードの精製を含み、いつでも無効化できます。'
  ].join('|').split('|'),
  ko:[
    '프리즘 도크|Prism 도크 열기/닫기|화면 테마|배경화면|작업 공간|마스코트|AI|시스템|선택 모듈 추가|명암 전환|도크 고정|고정 해제|길게 눌러 원본 보기|닫기|전체 설정 검색…|지우기|변경 {n}|변경 항목 없음|일치 항목 없음|꺼진 모듈에 일치 항목|모듈 다시 켜기|기본값 복원|취소|확인|서비스 연결 안 됨',
    '저장 후 즉시 적용|테마 및 모드|명암 모드|시스템 따름|다크|라이트|테마 팩|클래식 옵시디언|일부 색상은 테마에서 관리|색상 및 스타일|팔레트|다크 광채 스타일|광채 강도|라이트 질감|포인트 색|주변광|모서리|로고 색|글꼴|대화 글꼴|맞춤 대화 글꼴|코드 글꼴|맞춤 코드 글꼴|모션 및 성능|홈 레이아웃',
    '테두리 발광|홈 물결|대화 물결|모션 수준|성능 모드|목표 FPS|고급 화면|코드 합자|모션 감소 무시|배경화면 사용|갤러리|화면 조절|기본 배경화면|심해 미광|햇살 블라인드|안개 마이카|흑요석 다면|황혼 노을|로컬 미디어|파일 선택|이미지·MP4/WebM 경로…|적용|Steam 창작마당|Steam 감지|폴더 허용',
    '스캔|호환 Steam 배경 없음|최근 항목|표시 스타일|자동|부드럽게|집중|몰입|화면 모드|블렌드|카드|프레임|투명도|흐림|맞춤|채우기|전체 맞춤|백그라운드 시 배경 일시 정지|배경 스타일과 미디어를 해제|배경 끄기|하단 상태 및 사용량',
    '하단 상태 정보|할당량 표시|모델 및 입력|선택기 모드|2D 주기율표|3D 키보드|3D 확장팩 설치|3D 확장팩 제거|추론 슬라이더|모델별 기억|입력창 스타일 개선|입력 안내 문구 스타일|부드러운 커서|사이드바|사이드바 스타일 개선|컴팩트 행|탐색 접기|프로젝트 분할|파일 미리보기 및 메뉴|링크 열기|채팅 모드 전환|하단 스크롤|우클릭 메뉴|마스코트 편성',
    '클래식 듀오|듀오+미니|4종 편성|4종+미니|휴식 (끔)|마스코트 끄기|Antigravity 설정 동기화|사고 표시|Antigravity 설정에서 조정|Antigravity 설정 열기|AI 서비스 계정|계정 추가|등록된 계정 없음|계정 이름|프로토콜|API 주소|API 키|비우면 기존 키 유지|기본 모델|제한 시간 (ms)|시스템 프록시|연결 테스트|사고 번역',
    '꺼짐|로컬 번역|AI 번역|시점|레이아웃|프롬프트 제안|제안 사용|계정 연결|계정 선택|빠른 추가|모델 지정 (선택)|비우면 기본 모델 사용|AI 끄기|일반 및 관리|언어|표시 언어|앱 화면 번역 동기화|네트워크|프록시 요약|저장 및 보관|종료 시 보관|지금 보관|보관 폴더|스냅샷|만들기',
    '복원|차이 보기|스냅샷 없음|안전 내보내기|가져오기|전체 초기화|고급 설정|감지 간격 (ms) · 재시작 후 적용|모듈 현황|확장팩|확장 목록 표시|ZIP 가져오기|Obsidian Prism 정보|업데이트 확인|Antigravity 설정|라이선스 및 감사|Prism 제거|주입 파일을 삭제할까요? 설정과 배경은 보호됩니다.|이중 언어|Antigravity 설정 열기|AI 계정 편집|계정 이름 입력 필요|API 주소 입력 필요|펼칠 때|사고 번역 및 제안',
    'AI 미사용 시 탭을 숨길 수 있습니다|몰입형|예: gpt-4o-mini|키 없음|미리 불러오기|설정 확인 중…|예: DeepSeek / Gemini|계정 저장됨|저장 및 연결됨|AI 계정 모듈 불가|먼저 계정을 만드세요|업데이트 적용|자동 업데이트|확인 중…|현재 설정과 차이 없음|확장팩 가져옴|설치 실패|설치됨|확장팩 설치 완료|제거 실패|확장팩 제거 완료|ZIP 경로 입력 필요|ZIP 확장팩 경로',
    '안전 설정 내보냄 (키 제외)|가져오기|JSON을 먼저 붙여넣으세요|내보낸 설정 JSON 붙여넣기 (키 제외)|설정 가져옴|언어 저장됨|모듈 불러오는 중…|모듈 정보 없음|맞춤 프록시|직접 연결|시스템 따름|프록시 업데이트됨|초기화|기본값으로 초기화됨|복원|스냅샷에서 복원됨|스냅샷 생성됨|제거 예약됨|최신 버전|업데이트 적용됨|업데이트 있음|업데이트 채널|업데이트 확인 불가|업데이트 확인|표시 스타일',
    '분위기 및 동작|오른쪽 위 프리즘이나 Alt+Shift+P로 도크 열기|기본 팔레트|옵시디언|웜톤|프리즘|네온|은은함|균형|선명함|크리스탈|앨러배스터|따름|코발트|아이리스|앰버|모노|각짐|부드러움|강조색|전경색|기본값|시스템 산스|맞춤',
    '스튜디오|클래식|끔|보통|전체|표준|울트라|성능|고품질|네이티브|장면|동영상|이미지|배경색 연동|조절 초기화|경로 직접 입력|스캔 중…|감지 중…|권한 요청 중…|즐겨찾기|즐겨찾기 해제|즐겨찾기 없음|최근 항목 없음|픽셀 선술집',
    '마스코트 인터랙티브 공간|선술집 열기|여는 중…|선술집 닫기|등장 캐릭터|장면 · 확장팩 필요|장면 엔진 확장팩 필요|설치 후 Steam 장면 속성을 맞춤 설정하고 HD 루프를 생성|원클릭 설치 및 활성화|Steam 장면 확장팩은 Windows 전용입니다|100% 원본 맞춤 HD 루프|절전 HD 루프 모드로 실행 중|사용자 지정 속성이 없습니다|맞춤 적용 및 HD 원본 루프 생성|HD 루프 렌더링 중…|HD 루프 배경 적용 완료|장면 렌더링 실패|장면 선택됨. 아래에서 조정하거나 생성하세요|생성됨 · 재생 가능|HD 루프 생성 대기|실시간 렌더링 중 · 즉시 반영|실시간 장면이 시작되었습니다|현재: 실시간 장면|현재: 절전 HD 루프 동영상',
    '절전 루프 동영상으로 변환 (완료 후 부하 감소)|실시간 장면으로 전환 (실시간 조절/시계/마우스)|최근 보관 실패',
    '크랩+캣|듀얼+미니|전원|전원+미니|숨김|프리셋|화염 크랩|그림자 캣|별빛 드래곤|심해 고래|미니 크랩 ×3|클릭 전환|출전|휴식|2D 무대|언제든 끄기|너비 조절|미저장|미저장 변경|초안이 사라집니다.|계속|취소|되돌리기|캐시 정리…|실험 기능|인터랙션 및 워크플로 강화|대화 단계 요약·인라인 이미지·전체 화면 분할 협업|대화 단계 접기, 인라인 이미지, 전체 화면 분할 채팅, 변경 요약, 스크롤 보호와 설정/승인 카드 다듬기를 포함하며 언제든 기본 화면으로 되돌릴 수 있습니다.'
  ].join('|').split('|'),
};
var reg=G?(G.__agPrismDockI18n=G.__agPrismDockI18n||{packs:{}}):{packs:{}};
if(!reg.packs||typeof reg.packs!=='object')reg.packs={};
for(var l in R){var v=R[l],t=reg.packs[l]||(reg.packs[l]={});for(var j=0;j<K.length;j++)t[K[j]]=v[j]||'';}
if(typeof window!=='undefined'&&window!==G)window.__agPrismDockI18n=reg;
if(typeof module==='object'&&module.exports)module.exports=reg;
})(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:null);
