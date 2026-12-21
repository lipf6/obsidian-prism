// Obsidian Prism Dock — On-Demand Wallpaper Gallery & DLC Flow
(function(root){
'use strict';
const G=root||(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:null);
if(!G)return;
const F=Object.freeze,DLC_ID='wallpaper-scene-engine',POLL_MS=250,LRE=/^(http:\/\/127\.0\.0\.1:\d{1,5})(?:\/|$)/i;
const A=Array.isArray,S=String,O=(v)=>!!(v&&typeof v==='object'&&!A(v)),Fn=(v)=>typeof v==='function';
const gw=(k)=>G[k]||(typeof window!=='undefined'?window[k]:null)||null;
const _st=(f,ms)=>(G.setTimeout||setTimeout)(f,ms),_ct=(id)=>{try{(G.clearTimeout||clearTimeout)(id);}catch{}};
const getF=()=>{const x=gw('__agPrismDockWpGalleryFilter');if(x)return x;try{if(typeof require==='function')return require('./dock-wp-gallery-filter.js');}catch{}return null;};
const K='z1Title|z1Sub|z1SteamLight|z2Title|z2Sub|engReady|engNeed|steamDirSummary|dlcStripDesc|dlcDownloadBtn|dlcDownloadFor|dlcZipApply|pendingBadge|phaseConnecting|phaseDownloading|phaseVerifying|phaseExtracting|errTitle|errNet|errHttp|errSha|errWin|errZip|errGeneric|errRetry|dlcAutoApplied|dlcManageBtn|dlcUninstTitle|dlcUninstDesc|dlcUninstPurge|dlcUninstConfirm|dlcOpenAbout|webSectionTitle|webBadge|webUnsupportedToast'.split('|');
const ROWS={
  'zh-CN':'开箱即用 · 轻量壁纸|即点即用 · 低占用 · 零额外进程|Steam 轻量媒体|Wallpaper 引擎专区|Steam 实时动态场景 · 完整参数定制 · 较高 GPU 占用|引擎已就绪|需引擎拓展模块|创意工坊目录|需轻量引擎扩展包 (~25 MB)，随时可卸载，不改桌面与 Steam 文件。|下载并启用 (~25 MB)|下载并启用，随后应用《{title}》|导入启用|待自动应用|正在连接下载…|正在下载… {info}|正在校验完整性…|正在解压启用…|引擎模块安装未完成|网络连接超时，请检查网络或代理后重试。|下载节点异常，请重试或改用离线 ZIP。|完整性校验未通过，已中止，请重试。|仅支持 Windows 系统。|离线 ZIP 无效或格式不符，请核对官方包。|安装遇临时异常，现有配置未变，请重试。|一键重试|引擎就绪，正在应用《{title}》|管理 / 卸载引擎扩展包|卸载场景引擎扩展包|仅移除 ~25 MB 扩展包与缓存并重置动态场景壁纸，不改桌面与 Steam 文件。|同时清除个人场景调参偏好|确认卸载|系统 → 关于|网页壁纸（暂不支持）|网页 · 暂不支持|因安全沙箱策略，暂不支持 Steam 网页壁纸。',
  'zh-TW':'開箱即用 · 輕量桌布|即點即用 · 低佔用 · 零額外程序|Steam 輕量媒體|Wallpaper 引擎專區|Steam 即時動態場景 · 完整參數自訂 · 較高 GPU 佔用|引擎已就緒|需引擎擴充模組|工作坊目錄|需輕量引擎擴充包 (~25 MB)，隨時可移除，不改桌面與 Steam 檔案。|下載並啟用 (~25 MB)|下載並啟用，隨後套用《{title}》|匯入啟用|待自動套用|正在連線下載…|正在下載… {info}|正在驗證完整性…|正在解壓啟用…|引擎擴充包安裝未完成|網路連線逾時，請檢查網路或代理後重試。|下載節點異常，請重試或改用離線 ZIP。|完整性驗證未通過，已中止，請重試。|僅支援 Windows 系統。|離線 ZIP 無效或格式不符，請核對官方包。|安裝遇暫時異常，現有設定未變，請重試。|一鍵重試|引擎就緒，正在套用《{title}》|管理 / 移除引擎擴充包|移除場景引擎擴充包|僅移除 ~25 MB 擴充包與快取並重設動態場景桌布，不改桌面與 Steam 檔案。|同時清除個人場景調參偏好|確認移除|系統 → 關於|網頁桌布（暫不支援）|網頁 · 暫不支援|因安全沙箱原則，暫不支持 Steam 網頁桌布。',
  en:'Ready to Use · Lightweight|Instant · Low load · No extra process|Steam Lightweight Media|Wallpaper Engine Zone|Live Steam scenes · Full controls · Higher GPU|Engine Ready|Engine Add-on Needed|Workshop Folder|Needs ~25 MB add-on. Uninstall anytime; desktop & Steam stay untouched.|Download & Enable (~25 MB)|Enable & apply "{title}"|Import|Pending Apply|Connecting...|Downloading... {info}|Verifying...|Extracting...|Install Failed|Connection timed out. Check network & retry.|Server error. Retry or import a ZIP.|Integrity check failed; aborted safely. Retry.|Windows only.|Invalid or incompatible ZIP package.|Temporary error. Settings unchanged.|Retry Now|Engine ready, applying "{title}"|Manage / Uninstall Engine|Uninstall Scene Engine|Removes ~25 MB add-on & cache, resetting scene slots. Desktop & Steam untouched.|Also clear scene parameters & preferences|Uninstall|System -> About|Web Wallpapers (Unsupported)|Web · Unsupported|Steam Web wallpapers are unsupported under sandbox policy.',
  ja:'すぐ使える · 軽量壁紙|即時再生 · 低負荷 · 追加プロセス不要|Steam 軽量メディア|Wallpaper エンジン専用|ライブシーン · 詳細設定 · 高 GPU|エンジン準備完了|エンジン拡張が必要|ワークショップ設定|約 25 MB 拡張が必要。いつでも削除可、Steam 等は無変更。|ダウンロードして有効化 (~25 MB)|有効化して「{title}」を適用|導入|自動適用待ち|接続中…|ダウンロード中… {info}|検証中…|展開中…|導入失敗|接続タイムアウト。ネットワーク確認後に再試行。|サーバー異常。再試行か ZIP 導入をお試しください。|整合性検証に失敗し中止しました。再試行してください。|Windows 専用です。|無効な ZIP パッケージです。|一時エラー。既存設定は保持されます。|再試行|準備完了、「{title}」を適用中|エンジン拡張の管理 / 削除|シーンエンジン拡張を削除|約 25 MB 拡張とキャッシュのみ削除し既定へ戻します。Steam 等は無変更。|シーン壁紙のパラメーターと設定も削除|削除する|システム → 情報|Web 壁紙（未対応）|Web · 未対応|サンドボックス方針により Steam Web 壁紙は未対応です。',
  ko:'바로 사용 · 경량 배경|즉시 재생 · 저부하 · 추가 프로세스 없음|Steam 경량 미디어|Wallpaper 엔진 전용|실시간 장면 · 세부 설정 · 높은 GPU|엔진 준비 완료|엔진 확장 필요|창작마당 폴더|약 25 MB 확장 필요. 언제든 삭제 가능, 바탕화면/Steam 안전.|다운로드 및 활성화 (~25 MB)|활성화 후 "{title}" 적용|가져오기|자동 적용 대기|연결 중…|다운로드 중… {info}|검증 중…|압축 해제 중…|설치 실패|연결 시간 초과. 네트워크 확인 후 재시도하세요.|서버 오류. 재시도하거나 ZIP을 가져오세요.|무결성 검증 실패로 중단됨. 재시도하세요.|Windows 전용입니다.|유효하지 않은 ZIP입니다.|일시 오류. 기존 설정은 유지됩니다.|다시 시도|준비 완료, "{title}" 적용 중|엔진 확장 관리 / 제거|장면 엔진 확장 제거|약 25 MB 확장과 캐시만 삭제하고 슬롯을 초기화합니다. Steam 안전.|장면 매개변수와 설정도 함께 삭제|제거|시스템 -> 정보|웹 배경화면 (미지원)|웹 · 미지원|보안 샌드박스 정책상 Steam 웹 배경은 미지원입니다.',
  es:'Listo · Ligeros|Rápido · Bajo consumo · Sin procesos|Medios ligeros Steam|Zona Wallpaper Engine|Escenas en vivo · Ajustes · Mayor GPU|Motor listo|Requiere complemento|Carpeta Workshop|Requiere ~25 MB. Quítalo sin tocar escritorio ni Steam.|Descargar y activar (~25 MB)|Activar y aplicar "{title}"|Importar|Pendiente|Conectando...|Descargando... {info}|Verificando...|Extrayendo...|Instalación fallida|Tiempo agotado. Revisa red y reintenta.|Error de servidor. Reintenta o importa ZIP.|Verificación fallida; detenido.|Solo Windows.|ZIP inválido o no oficial.|Error temporal. Ajustes intactos.|Reintentar|Motor listo, aplicando "{title}"|Gestionar / Desinstalar|Desinstalar motor|Elimina ~25 MB y caché. Escritorio y Steam intactos.|Borrar también parámetros de escenas|Desinstalar|Sistema -> Acerca de|Fondos web (no compatibles)|Web · No compatible|Fondos web Steam no compatibles por sandbox.',
  fr:'Prêt · Légers|Instantané · Faible charge · Sans processus|Médias légers Steam|Espace Wallpaper Engine|Scènes live · Réglages · GPU élevé|Moteur prêt|Module requis|Dossier Workshop|Module ~25 Mo. Désinstallable sans toucher bureau ni Steam.|Télécharger et activer (~25 Mo)|Activer et appliquer « {title} »|Importer|En attente|Connexion...|Téléchargement... {info}|Vérification...|Extraction...|Échec d\'installation|Délai dépassé. Vérifiez le réseau.|Erreur serveur. Réessayez ou importez un ZIP.|Vérification échouée ; annulé.|Windows uniquement.|ZIP invalide ou non officiel.|Erreur temporaire. Réglages intacts.|Réessayer|Moteur prêt, application de « {title} »|Gérer / Désinstaller|Désinstaller le moteur|Supprime ~25 Mo et cache. Bureau et Steam intacts.|Supprimer aussi paramètres de scènes|Désinstaller|Système -> À propos|Fonds web (non supportés)|Web · Non supporté|Fonds web Steam non supportés (sandbox).',
  de:'Startklar · Leicht|Direkt · Geringe Last · Keine Prozesse|Leichte Steam-Medien|Wallpaper-Engine-Bereich|Live-Szenen · Parameter · Höhere GPU|Engine bereit|Modul nötig|Workshop-Ordner|Modul ~25 MB. Entfernbar; Desktop & Steam unberührt.|Laden & aktivieren (~25 MB)|Aktivieren & "{title}" anwenden|Importieren|Wird angewendet|Verbinde...|Lade... {info}|Prüfe...|Entpacke...|Installation fehlgeschlagen|Zeitüberschreitung. Netzwerk prüfen.|Serverfehler. Erneut versuchen oder ZIP laden.|Integritätsprüfung fehlgeschlagen.|Nur Windows.|Ungültiges ZIP-Paket.|Vorübergehender Fehler. Einstellungen unverändert.|Erneut versuchen|Engine bereit, "{title}" wird angewendet|Verwalten / Entfernen|Szenen-Engine entfernen|Entfernt ~25 MB & Cache. Desktop & Steam unberührt.|Auch Szenen-Parameter löschen|Entfernen|System -> Info|Web-Hintergründe (nicht unterstützt)|Web · Nicht unterstützt|Steam-Web-Hintergründe per Sandbox nicht unterstützt.',
  tr:'Hazır · Hafif|Anında · Düşük yük · Ek işlem yok|Steam Hafif Medya|Wallpaper Motor Alanı|Canlı sahneler · Ayarlar · Yüksek GPU|Motor Hazır|Eklenti Gerekli|Atölye Klasörü|~25 MB eklenti gerekir. Masaüstü ve Steam korunur.|İndir ve Etkinleştir (~25 MB)|Etkinleştir ve "{title}" uygula|İçe Aktar|Bekliyor|Bağlanılıyor...|İndiriliyor... {info}|Doğrulanıyor...|Çıkarılıyor...|Kurulum Başarısız|Bağlantı zaman aşımı. Ağı kontrol edin.|Sunucu hatası. Tekrar deneyin veya ZIP yükleyin.|Doğrulama başarısız; durduruldu.|Yalnızca Windows.|Geçersiz ZIP paketi.|Geçici hata. Ayarlarınız değişmedi.|Tekrar Dene|Motor hazır, "{title}" uygulanıyor|Yönet / Kaldır|Sahne Motorunu Kaldır|~25 MB eklenti ve önbelleği kaldırır. Steam korunur.|Sahne parametrelerini de sil|Kaldır|Sistem -> Hakkında|Web Duvar Kağıtları (Desteklenmiyor)|Web · Desteklenmiyor|Sandbox gereği Steam web duvar kağıtları desteklenmiyor.',
  vi:'Dùng ngay · Nhẹ|Tức thì · Tải thấp · Không tiến trình phụ|Media nhẹ Steam|Khu vực Wallpaper Engine|Cảnh Steam trực tiếp · Đủ tham số · GPU cao|Động cơ sẵn sàng|Cần gói động cơ|Thư mục Workshop|Cần gói mở rộng ~25 MB. Gỡ bất cứ lúc nào; màn hình & Steam không bị đổi.|Tải & Bật (~25 MB)|Bật & áp dụng "{title}"|Nhập|Chờ áp dụng|Đang kết nối...|Đang tải... {info}|Đang xác minh...|Đang giải nén...|Cài đặt thất bại|Hết thời gian kết nối. Kiểm tra mạng và thử lại.|Lỗi máy chủ. Thử lại hoặc nhập tệp ZIP.|Xác minh toàn vẹn thất bại; đã dừng an toàn. Thử lại.|Chỉ hỗ trợ Windows.|Gói ZIP không hợp lệ hoặc không tương thích.|Lỗi tạm thời. Cài đặt giữ nguyên.|Thử lại ngay|Động cơ sẵn sàng, đang áp dụng "{title}"|Quản lý / Gỡ động cơ|Gỡ động cơ cảnh|Xóa gói ~25 MB & đệm, đặt lại cảnh động. Màn hình & Steam không đổi.|Xóa luôn tham số & tùy chỉnh cảnh|Gỡ bỏ|Hệ thống -> Giới thiệu|Hình nền Web (Chưa hỗ trợ)|Web · Chưa hỗ trợ|Hình nền Web Steam chưa được hỗ trợ theo chính sách sandbox.',
  'pt-BR':'Pronto · Leve|Rápido · Baixo consumo · Sem processos|Mídia leve Steam|Zona Wallpaper Engine|Cenas ao vivo · Ajustes · Maior GPU|Motor pronto|Pacote necessário|Pasta Workshop|Requer ~25 MB. Removível sem afetar área de trabalho ou Steam.|Baixar e ativar (~25 MB)|Ativar e aplicar "{title}"|Importar|Pendente|Conectando...|Baixando... {info}|Verificando...|Extraindo...|Falha na instalação|Tempo esgotado. Verifique a rede e tente novamente.|Erro do servidor. Tente novamente ou importe um ZIP.|Verificação falhou; interrompido.|Apenas Windows.|ZIP inválido ou não oficial.|Erro temporário. Ajustes preservados.|Tentar novamente|Motor pronto, aplicando "{title}"|Gerenciar / Desinstalar|Desinstalar motor|Remove ~25 MB e cache. Área de trabalho e Steam intactos.|Excluir também parâmetros de cenas|Desinstalar|Sistema -> Sobre|Papéis de parede web (não suportados)|Web · Não suportado|Papéis de parede web do Steam não são suportados por sandbox.',
};
const I18N=F(Object.fromEntries(Object.entries(ROWS).map(([l,r])=>{const vs=r.split('|'),o={};for(let i=0;i<K.length;i+=1)o[K[i]]=vs[i]||'';return[l,F(o)];})));
const nLang=(r)=>{const s=S(r||'zh-CN').trim().toLowerCase();return/^zh-(tw|hk)|hant/.test(s)?'zh-TW':s.startsWith('zh')?'zh-CN':s.startsWith('pt')?'pt-BR':(['ja','ko','es','fr','de','tr','vi'].find((k)=>s.startsWith(k))||'en');};
const lt=(c,k)=>(I18N[nLang(c?.lang||c?.state?.lang||c?.state?.config?.language)]||I18N.en)[k]||I18N.en[k]||k;
const fmt=(t,v)=>S(t||'').replace(/\{(\w+)\}/g,(_,k)=>(v?.[k]!=null?S(v[k]):''));
const isWin=(c)=>{const p=S(c?.state?.platform||c?.platform||(typeof process!=='undefined'?process.platform:'')||c?.win?.navigator?.platform||(typeof navigator!=='undefined'?navigator.platform:'')||'');return!p||/^win/i.test(p);};
const fMb=(b)=>(Math.max(0,Number(b)||0)/1048576).toFixed(1)+' MB',weP=()=>gw('__agPrismDockWeProps');
const g={sc:'',pi:'',pt:'',ps:'',sr:false,in:false,er:'',eh:null,depErr:null,zp:false,pg:{phase:'idle',receivedBytes:0,totalBytes:0,percent:0},pT:null,pK:0,cg:0,h:null,c:null,b:null,fBar:null};
const td=(s)=>({'data-testid':'prism-wp-'+s}),q=(el,s)=>el?.querySelector?.('[data-testid="prism-wp-'+s+'"]');
const mk=(t,a,ch)=>g.b.mk(g.c,t,a,ch),tx=(k,fb)=>g.b.tx(g.c,k,fb),cw=(a,p,o)=>g.b.callWp(g.c,a,p,o);
const exA=(e)=>(typeof e==='string'?td(e):(e||null)),dv=(cl,ch,e)=>mk('div',{class:cl,...exA(e)},ch);
const sp=(cl,text,e)=>mk('span',{...(cl?{class:cl}:null),text,...exA(e)}),pD=(text)=>mk('p',{class:'ctrl-desc',text});
const BC={p:'btn-primary',s:'btn-subtle',g:'btn-ghost'},bt=(cl,text,fn,e)=>{const b=mk('button',{type:'button',class:BC[cl]||cl,text,...exA(e)});if(fn)b.addEventListener('click',fn);return b;};
const mkInp=(v,ph,id,fn)=>{const i=mk('input',{type:'text',class:'prism-input is-full',value:v,placeholder:ph,autocomplete:'off',spellcheck:'false',...td(id)});if(fn)i.addEventListener('keydown',(e)=>{if(!e?.isComposing&&e?.keyCode!==229&&e?.key==='Enter'){e.preventDefault?.();fn(i);}});return i;};
const sub=(title,body,ex,cnt)=>dv('wp-subblock',[dv('wp-subhead',[mk('h4',{class:'wp-subhead-title',text:title}),...(cnt!=null?[sp('micro-badge',S(cnt))]:[])]),...(A(body)?body:[body])],ex);
const unobs=(rt)=>getF()?.unobs?.(rt),rstPl=()=>getF()?.rstPl?.();
const attT=(host,u,cd,sr)=>{const fm=getF();if(fm?.attachThumb)return fm.attachThumb(g.c,g.b,host,u,cd,sr);if(host&&u&&LRE.test(u))host.appendChild(mk('img',{class:'wp-card-canvas',alt:'',src:u,style:{objectFit:'cover'}}));};
const rstP=()=>{g.pi=g.pt=g.ps='';},stopPoll=()=>{g.pK+=1;if(g.pT!==null){_ct(g.pT);g.pT=null;}};
const clrPend=()=>{g.cg+=1;rstP();g.sc=g.er='';g.eh=null;g.depErr=null;g.zp=false;};
const onSlotOrContextChange=()=>{stopPoll();clrPend();weP()?.disposeActive?.();};
const disposeActive=(r)=>{rstPl();weP()?.disposeActive?.();if(r!=='rerender'){stopPoll();if(!g.in)clrPend();g.h=null;g.fBar=null;}};
const isDlcInstalled=()=>!!g.b?.state?.dlcOk;
const alive=()=>!!(g.h&&g.c?.state?.open!==false&&g.c?.hostEl?.getAttribute?.('data-dock-open')!=='0'&&!(Fn(g.h.closest)&&g.h.closest('.prism-dock.is-closed')));
const cSl=(c=g.c,br=g.b)=>(Fn(br?.resolveSlotKey)?br.resolveSlotKey(c):'dark');
const mErr=(raw)=>{const s=S(raw||'');return lt(g.c,/sha256|mismatch|corrupt|crc/i.test(s)?'errSha':/unsupported_platform|win32/i.test(s)?'errWin':/http_\d+|status|404|502|503|504/i.test(s)?'errHttp':/zip|archive|eocd|manifest|symlink|blocked_file|invalid_zip/i.test(s)?'errZip':/timeout|abort|network|fetch|enotfound|econn|offline|socket|dns|unreachable/i.test(s)?'errNet':'errGeneric');};
const pLbl=(p)=>{const ph=p?.phase||'connecting';if(ph==='downloading'){const r=+p.receivedBytes||0,t=+p.totalBytes||0,pc=+p.percent||0;return fmt(lt(g.c,'phaseDownloading'),{info:t>0?`${fMb(r)} / ${fMb(t)} (${pc}%)`:(r>0?fMb(r):pc+'%')});}return lt(g.c,ph==='verifying'?'phaseVerifying':ph==='extracting'?'phaseExtracting':'phaseConnecting');};
const pPct=(p)=>(p?.phase==='done'||p?.phase==='verifying'||p?.phase==='extracting'?100:p?.phase==='downloading'?Math.max(0,Math.min(100,+p.percent||0)):0);
function sDlc(redraw=true){
  const c=g.c,ui=g.b.state,ep=Number(c?.state?.dlcEpoch||0);if(ui.ep!==ep){ui.ep=ep;ui.dlcChk=false;}
  if(!Fn(c?.callDock))return Promise.resolve(ui.dlcOk);
  return Promise.resolve(c.callDock('dlc-state',{})).then((r)=>{
    if(!r||r.ok===false)return ui.dlcOk;
    const pk=(A(r?.packs)&&r.packs.find((p)=>p?.id===DLC_ID))||(A(r?.installed)&&r.installed.find((p)=>p?.id===DLC_ID))||null;
    ui.dlcPackMeta=pk;
    const rawInst=!!(r&&((pk&&pk.installed!==false)||(A(r.installed)&&r.installed.some((p)=>p?.id===DLC_ID))));
    const crp=!!(pk&&(pk.corrupted||pk.status==='corrupted'));
    const dis=!!(pk&&(pk.enabled===false||pk.disabled===true||pk.sleeping===true||pk.status==='disabled'||pk.status==='sleeping'));
    const ok=rawInst&&!crp&&!dis;
    const nextSt=ok?'ready':(crp?'corrupted':(rawInst&&dis?'disabled':'missing'));
    const was=ui.dlcOk,wasSt=ui.dlcStatus,ch=was!==ok||wasSt!==nextSt||!ui.dlcChk;ui.dlcOk=ok;ui.dlcStatus=nextSt;ui.dlcChk=true;
    if(ok&&!g.in){rstP();g.er='';g.eh=null;}else if(!ok&&was)g.sc='';
    g.b.onDlcStateChanged?.(c,ok);if(ch&&redraw&&alive())uSt();return ok;
  }).catch(()=>ui.dlcOk);
}
async function rBsy(b,lbl,fn){
  if(!b||b.disabled)return null;const o=b.textContent;b.disabled=true;b.setAttribute?.('disabled','');b.classList?.add?.('is-loading');if(lbl)b.textContent=lbl;
  try{return await fn((l)=>{if(l)b.textContent=l;});}finally{b.disabled=false;b.removeAttribute?.('disabled');b.classList?.remove?.('is-loading');b.textContent=o;}
}
function mkC(o,sr){
  const fm=getF();if(fm?.buildCard)return fm.buildCard(g.c,g.b,o,attT,sr);
  const b=mk('button',{type:'button',class:['wp-card',o.sel&&'is-selected',o.pend&&'is-pending',o.unsup&&'is-unsupported'].filter(Boolean).join(' '),'aria-pressed':S(!!o.sel),'aria-label':o.title,'data-wp-kind':o.kind||'','data-wp-id':S(o.id||''),...(o.path?{'data-wp-path':o.path}:null),...(o.tid?td(o.tid):{'data-testid':''}),...(o.unsup?{'data-wp-unsupported':o.unsup}:null)});
  b.addEventListener('click',o.onSel);if(o.thumb)attT(b,o.thumb,b,sr);
  const ts=o.badge?[sp('wp-card-tag',o.badge)]:[];
  b.appendChild(dv('wp-card-overlay',[sp('wp-card-title',o.title,{title:o.title}),dv('wp-card-tags',ts)]));return b;
}
const applyFilter=()=>{const fm=getF();if(fm?.applyGalleryFilterDom&&g.h)fm.applyGalleryFilterDom(g.h,g.c,g.b,g.b.state,()=>{g.fBar?.resetControls?.();applyFilter();});};
const depCmdFor=(plat,c)=>{
  const p=S(plat||c?.state?.platform||c?.platform||(typeof process!=='undefined'?process.platform:'')||c?.win?.navigator?.platform||'').toLowerCase();
  if(p.includes('darwin')||p.includes('mac'))return'brew install ffmpeg';
  if(p.includes('linux'))return'sudo apt install ffmpeg';
  return'winget install Gyan.FFmpeg';
};
async function apSc(it,eff){
  const c=g.c,ui=g.b.state,id=S(it.id||''),sg=g.cg;ui.autoScanTried=false;
  const r=await cw('select-steam',{workshopId:id,id,slot:eff,slotKey:eff,autoEnable:true,...(Fn(g.b.prePayload)?g.b.prePayload(c):null)},{skipRefresh:true,silentError:true});
  if(g.cg!==sg||!alive()||cSl()!==eff)return r;
  if(r?.requiresSceneDlc){ui.dlcOk=false;ui.dlcChk=true;g.sc=ui.activeSceneId='';g.pi=id;g.pt=it.title||'Steam #'+id;g.ps=eff;g.depErr=null;g.sr=true;g.b.onDlcStateChanged?.(c,false);uSt();return r;}
  if(r&&r.ok===false&&(r.code==='ffmpeg_not_found'||r.code==='we_not_found'||r.missingDependency)){
    g.sc=ui.activeSceneId='';g.depErr={code:r.code||(r.missingDependency==='we'?'we_not_found':'ffmpeg_not_found'),missingDependency:r.missingDependency||(r.code==='we_not_found'?'we':'ffmpeg'),weFound:r.weFound,ffmpegFound:r.ffmpegFound,platform:r.platform||'',humanError:r.humanError||null};
    g.sr=true;uSt();return r;
  }
  if(r&&r.ok!==false){
    g.depErr=null;g.sc=ui.activeSceneId=id;g.sr=true;
    if(r.liveScene||r.engineMode==='live-wgc')c.toast?.(tx('wpSceneLiveStarted'),'ok');
    else if(r.needsBake&&!r.bakedScene)c.toast?.(tx('wpSceneApplied'),'ok');
    g.b.syncActiveSelection?.(c);
  }else{g.sc=ui.activeSceneId='';if(r)c.showHumanError?.(r);}
  return r;
}
function startWpPoll(){
  stopPoll();const c=g.c;if(!g.in||!Fn(c?.callDock))return;
  const tk=++g.pK;
  const pl=async()=>{
    if(!g.in||g.pK!==tk)return;
    try{const st=await c.callDock('dlc-install-status',{id:DLC_ID,packId:DLC_ID});if(g.in&&g.pK===tk&&st&&st.ok!==false&&st.phase&&st.phase!=='idle'){g.pg={phase:st.phase,receivedBytes:+st.receivedBytes||0,totalBytes:+st.totalBytes||0,percent:+st.percent||0};const lbl=pLbl(g.pg),pb=q(g.h,'dlc-progress'),f=pb?.querySelector?.('.we-prog-fill'),t=q(g.h,'dlc-progress-text'),ib=q(g.h,'scene-dlc-install')||q(g.h,'dlc-repair');pb?.setAttribute?.('data-phase',g.pg.phase);if(f?.style)f.style.width=pPct(g.pg)+'%';if(t)t.textContent=lbl;if(ib&&g.in)ib.textContent=lbl;}}catch{}
    if(g.in&&g.pK===tk)g.pT=_st(pl,POLL_MS);
  };
  g.pT=_st(pl,POLL_MS);
}
async function rIns(mode,zipArg){
  const c=g.c,ui=g.b.state;
  if(mode==='zip'){const z=S(zipArg||'').trim();if(!z)return void c.toast?.(tx('dock.sys.dlcZipEmpty'),'warn');zipArg=z;}
  if(g.in||!Fn(c?.callDock))return;
  const sn={id:g.pi,title:g.pt,slot:g.ps||cSl(),gen:g.cg};
  g.in=true;g.er='';g.eh=null;g.pg={phase:mode==='zip'?'extracting':'connecting',receivedBytes:0,totalBytes:0,percent:0};uSt();
  if(mode!=='zip')startWpPoll();
  const lc=!!(ui.dlcPackMeta&&!ui.dlcPackMeta.url&&ui.dlcPackMeta.localBridgeSupported),rep=mode==='repair';let r=null;
  try{r=mode==='zip'?await c.callDock('dlc-import-zip',{zipPath:zipArg}):await c.callDock('dlc-install',lc?{packId:DLC_ID,localBridge:true,...(rep?{repair:true,forceLocalReceipt:true}:null)}:{packId:DLC_ID,...(rep?{repair:true,forceRemote:true}:null)});}
  catch(e){r={ok:false,error:S(e?.message||(mode==='zip'?'zip_error':'network_error'))};}finally{stopPoll();g.in=false;}
  if(r&&r.ok!==false){
    ui.dlcOk=ui.dlcChk=true;ui.dlcStatus='ready';g.er='';g.eh=null;g.zp=false;g.b.onDlcStateChanged?.(c,true);
    const ok=!!(sn.id&&g.cg===sn.gen&&g.pi===sn.id&&alive()&&cSl()===sn.slot);rstP();
    if(ok){uSt();const ar=await apSc({id:sn.id,title:sn.title,type:'scene'},sn.slot);if(ar&&ar.ok!==false&&!ar.requiresSceneDlc&&alive())c.toast?.(fmt(lt(c,'dlcAutoApplied'),{title:sn.title||sn.id}),'ok');}
    else if(alive()){uSt();if(!sn.id)c.toast?.(tx('dock.sys.dlcInstalledToast'),'ok');}
  }else{g.eh=O(r?.humanError)&&(r.humanError.what||r.humanError.why||r.humanError.action)?r.humanError:null;g.er=g.eh?S(g.eh.what||''):mErr(r?.error||r?.code||(mode==='zip'?'invalid_zip':''));if(alive())uSt();else if(Fn(c?.showHumanError))c.showHumanError(r||{code:'dlc_download_failed'});else c?.toast?.(g.er,'err');}
}
const mkEN=(he,fb)=>{const fm=getF();return fm?.makeHumanErrNodes?fm.makeHumanErrNodes(g.c,g.b,he,fb):(O(he)&&(he.what||he.why||he.action)?[['err-what',he.what],['err-why',he.why],['err-action',he.action]].filter((x)=>x[1]).map(([cl,v])=>mk('div',{class:cl,text:S(v)})):[pD(fb)]);};
const badgeMeta=(c,ui)=>ui.dlcOk?['micro-badge is-ok',lt(c,'engReady')]:ui.dlcStatus==='corrupted'?['micro-badge is-warn',tx('dlcStateCorrupted',lt(c,'engNeed'))]:ui.dlcStatus==='disabled'?['micro-badge is-muted',tx('dlcStateInactive',lt(c,'engNeed'))]:['micro-badge is-warn',lt(c,'engNeed')];
function rUsl(host){
  const c=g.c,ui=g.b.state,wOk=isWin(c),crp=ui.dlcStatus==='corrupted',gd=!!(g.pi||g.in||g.er||g.eh||g.zp||crp),dis=g.in?{disabled:true}:null;
  const{cfg}=g.b.getWp(c),showDlc=getF()?.isShowDlc?getF().isShowDlc(c,cfg):(cfg?.showDownloadableContent!==false&&c?.state?.config?.showDownloadableContent!==false);
  if(!gd&&!showDlc)return;
  const mkI=()=>bt(g.in?'btn-primary is-loading':'p',g.in?pLbl(g.pg):(crp?tx('dlcBtnRepair',lt(c,'dlcDownloadBtn')):(g.pt?fmt(lt(c,'dlcDownloadFor'),{title:g.pt}):lt(c,'dlcDownloadBtn'))),()=>void rIns(crp?'repair':'dlc'),{...dis,...td(crp?'dlc-repair':'scene-dlc-install')});
  const mkZ=()=>bt('s',tx('sysDlcImportZip'),()=>{g.zp=!g.zp;uSt();},{...dis,...td('dlc-import-toggle')});
  const mkF=()=>bt('btn-danger-quiet',tx('dlcBtnForceUninst',lt(c,'dlcUninstConfirm')),()=>openDlcUninstallModal(c,g.b),{...dis,...td('dlc-force-uninstall')});
  const desc=wOk?(showDlc?lt(c,'dlcStripDesc'):tx('wpSceneDlcHiddenHint',lt(c,'dlcStripDesc'))):tx('wpSceneDlcWinOnly');
  if(!gd){const a=dv('dock-btn-row',wOk?[mkI(),mkZ()]:[]);host.appendChild(dv('wp-dlc-strip',[pD(desc),a.firstChild?a:null],'dlc-strip'));return;}
  const [bCl,bTx]=badgeMeta(c,ui);
  const ks=[dv('we-dlc-banner-head',[sp('we-dlc-banner-title',g.pt?`${g.pt} \u00b7 ${tx('wpSceneDlcTitle')}`:tx('wpSceneDlcTitle')),sp(bCl,bTx)]),pD(desc)];
  if(g.in)ks.push(dv('wp-dlc-progress',[dv('telemetry-bar-track',[dv('telemetry-bar-fill we-prog-fill',null,{style:{width:pPct(g.pg)+'%'}})]),dv('we-prog-text ctrl-desc',null,{...td('dlc-progress-text'),text:pLbl(g.pg)})],{...td('dlc-progress'),'data-phase':g.pg.phase}));
  if(g.er||g.eh)ks.push(dv('wp-dlc-error',[dv('wp-dlc-error-title',null,{text:lt(c,'errTitle')}),...mkEN(g.eh,g.er),dv('dock-btn-row',[bt('p',lt(c,'errRetry'),()=>void rIns(crp?'repair':'dlc'),'dlc-retry'),mkZ(),...(crp?[mkF()]:[]),bt('g',tx('actClose'),()=>{g.er='';g.eh=null;rstP();g.zp=false;uSt();})])],{role:'alert',...td('dlc-error')}));
  else{const a=wOk?(showDlc?[mkI(),mkZ(),...(crp?[mkF()]:[])]:[mkZ(),...(crp?[mkF()]:[])]):(crp?[mkF()]:[]);if(!g.in&&!crp)a.push(bt('g',tx('actClose'),()=>{rstP();g.zp=false;uSt();}));if(a.length)ks.push(dv('dock-btn-row',a));}
  if(g.zp&&!g.in){const ip=mkInp('',tx('dock.sys.dlcZipPh'),'dlc-zip-input',(el)=>void rIns('zip',el.value));ks.push(dv('wp-dlc-zip-row',[ip,bt('s',lt(c,'dlcZipApply'),()=>void rIns('zip',ip.value),'dlc-zip-submit')]));}
  host.appendChild(dv('we-dlc-banner wp-dlc-guide',ks,'scene-dlc-banner'));
}
const plS=(sec,n)=>{const r=q(sec,'steam-grid')||q(sec,'steam-web-block');if(r&&r.parentNode===sec&&Fn(sec.insertBefore))sec.insertBefore(n,r);else sec.appendChild(n);};
function rDepErr(host){
  const d=g.depErr,c=g.c;if(!d||!c)return;
  const missWe=d.code==='we_not_found'||d.missingDependency==='we';
  const cmd=depCmdFor(d.platform,c);
  const clB=mk('button',{type:'button',class:'dock-toast-close',text:'\u00d7',title:tx('actClose'),'aria-label':tx('actClose'),onClick:()=>{g.depErr=null;uSt();}});
  const acts=[];
  if(!missWe){
    acts.push(bt('p',tx('wpDepCopyCmdBtn'),async()=>{try{const nav=c?.win?.navigator||(typeof navigator!=='undefined'?navigator:null);if(Fn(nav?.clipboard?.writeText))await nav.clipboard.writeText(cmd);}catch{}c.toast?.(tx('wpDepCmdCopied'),'ok');},'dep-copy-cmd'));
  }
  const reB=bt('s',tx('wpDepRecheckBtn'),async()=>{
    if(reB.disabled)return;reB.disabled=true;reB.textContent=tx('wpDepRechecking');
    const r=await cw('we-scene-env',{force:true},{silentError:true,skipRefresh:true});
    if(!alive())return;
    if(r&&r.ok!==false&&(r.readyToRender===true||(r.readyToRender!==false&&r.weFound!==false&&r.ffmpegFound!==false))){g.depErr=null;c.toast?.(tx('wpDepReadyBadge'),'ok');uSt();}
    else{g.depErr={code:r?.weFound===false?'we_not_found':(r?.ffmpegFound===false?'ffmpeg_not_found':'render_env_not_ready'),missingDependency:r?.weFound===false?'we':'ffmpeg',weFound:r?.weFound,ffmpegFound:r?.ffmpegFound,readyToRender:r?.readyToRender,platform:r?.platform||d.platform};uSt();}
  },'dep-recheck');
  acts.push(reB);
  const isCapGap=!missWe&&d.weFound!==false&&d.ffmpegFound!==false&&d.readyToRender===false;
  const ks=[
    dv('dock-guide-head',[sp('dock-guide-title',missWe?tx('wpDepWeTitle'):(isCapGap?tx('wpDepCapTitle',tx('wpDepMissingBadge')):tx('wpDepFfmpegTitle'))),dv('dock-inline-group',[sp('micro-badge is-warn',tx('wpDepMissingBadge')),clB])]),
    pD(missWe?tx('wpDepWeDesc'):(isCapGap?tx('wpDepCapDesc',tx('wpDepFfmpegDesc')):tx('wpDepFfmpegDesc'))),
    ...(!missWe?[dv('dock-guide-cmd',null,{text:cmd,...td('dep-install-cmd')})]:[]),
    dv('dock-btn-row',acts),
  ];
  host.appendChild(dv('dock-guide-card',ks,{role:'alert','data-error-code':d.code,...td('dep-error')}));
}
function mntS(sec){
  const c=g.c,ui=g.b.state,o=q(sec,'we-slot');
  if((!ui.dlcOk&&o&&q(o,'dlc-strip')&&!g.pi&&!g.in&&!g.er&&!g.eh&&!g.depErr&&!g.zp)||(ui.dlcOk&&!g.depErr&&o&&!o.firstChild))return;
  if(o){o.__agWePropsDispose=null;o.parentNode?.removeChild?.(o);}
  const h=dv('we-slot-host',null,'we-slot');
  h.__agWePropsDispose=()=>{const st=c?.state,kp=!!(st&&st.open&&st.activeTab==='wallpaper'&&!S(st.searchQuery||'').trim()&&!st.modifiedOnly&&ui.subtab==='gallery');disposeActive(kp?'rerender':'panel-close');};
  if(g.depErr)rDepErr(h);
  if(!ui.dlcOk){rUsl(h);if(h.firstChild){plS(sec,h);if(g.sr&&Fn(h.scrollIntoView)){g.sr=false;try{h.scrollIntoView({behavior:'smooth',block:'nearest'});}catch{}}}return;}
  plS(sec,h);
}
function syncActiveSelection(c,br){
  const box=g.h,uC=c||g.c,uB=br||g.b;if(!box||!uC||!uB)return;
  const{cfg}=uB.getWp(uC),eff=cSl(uC,uB),ui=uB.state,sc=uB.getSlotCfg(cfg,eff)||{},src=O(sc.source)?sc.source:{};
  const cds=box.querySelectorAll?.('.wp-card')||[];
  for(let i=0;i<cds.length;i+=1){
    const cd=cds[i],kd=cd.getAttribute?.('data-wp-kind'),id=cd.getAttribute?.('data-wp-id')||'';
    const on=kd==='builtin'?src.kind==='builtin'&&src.builtinId===id:kd==='recent'?src.kind==='local'&&uB.normPath(cd.getAttribute?.('data-wp-path')||'')===uB.normPath(src.path||''):kd==='steam'?!cd.getAttribute?.('data-wp-unsupported')&&((src.kind==='steam'&&S(src.steamId||'')===id)||(ui.dlcOk&&g.sc===id)):false;
    cd.classList?.toggle?.('is-selected',on);cd.setAttribute?.('aria-pressed',S(!!on));
  }
  const z2=q(box,'zone-engine');if(z2)mntS(z2);
}
function mkSC(wp,cfg,eff,src,fav,sr,it,idTag){
  const c=g.c,ui=g.b.state,id=S(it.id||''),tt=it.title||'Steam #'+id,iS=it.type==='scene',iW=it.type==='web',pd=!!(iS&&!ui.dlcOk&&g.pi===id);
  const bg=iW?lt(c,'webBadge'):iS?(pd?lt(c,'pendingBadge'):tx(ui.dlcOk?'wpTypeScene':'wpSceneNeedDlc')):tx(it.type==='video'||it.playable?'wpTypeVideo':'wpTypeImage');
  return mkC({kind:'steam',sourceKind:iS?'scene':(iW?'web':'steam-media'),id,title:tt,badge:bg,pend:pd,unsup:iW?'web':'',tid:idTag||'',fav:fav.has('steam:'+id),thumb:it.hasPreview!==false?g.b.buildThumbUrl(c,wp,cfg,'/api/wallpaper/media/steam-thumb/'+encodeURIComponent(id)):'',sel:!iW&&((src.kind==='steam'&&S(src.steamId)===id)||(iS&&ui.dlcOk&&g.sc===id)),onSel:async()=>{if(iW)return void c.toast?.(lt(c,'webUnsupportedToast'),'warn');if(iS){if(!ui.dlcChk&&Fn(c?.callDock))await sDlc(false);if(!ui.dlcOk&&Fn(c?.callDock)){if(g.in)return;g.pi=id;g.pt=tt;g.ps=eff;g.sc=g.er='';g.eh=null;g.sr=true;uSt();return;}await apSc(it,eff);return;}ui.autoScanTried=false;g.sc=ui.activeSceneId='';await cw('select-steam',{workshopId:id,id,slot:eff,slotKey:eff,autoEnable:true,...(Fn(g.b.prePayload)?g.b.prePayload(c):null)},{skipRefresh:true});g.b.syncActiveSelection?.(c);},onFav:iW?null:()=>void cw('toggle-favorite',{key:'steam:'+id})},sr);
}
const sG=(wp,cfg,eff,src,fav,sr,list,bId,gId,tK)=>sub(lt(g.c,tK),dv('wp-gallery-grid',list.map((x)=>mkSC(wp,cfg,eff,src,fav,sr,x,'steam-item-'+x.id)),gId),bId,list.length);
function uSt(){
  const box=g.h,c=g.c,br=g.b;if(!box||!c||!br)return;
  const{wp,cfg}=br.getWp(c),eff=cSl(c,br),src=O(br.getSlotCfg(cfg,eff)?.source)?br.getSlotCfg(cfg,eff).source:{},fav=new Set(A(cfg.library?.favorites)?cfg.library.favorites:[]);
  const its=A(wp.steam?.items)&&wp.steam.items.length?wp.steam.items:br.state.steamItems,sr=Fn(box.closest)?box.closest('.dock-main'):null;
  const lt0=its.filter((x)=>x&&x.type!=='scene'&&x.type!=='web'),scs=its.filter((x)=>x&&x.type==='scene'),wbs=its.filter((x)=>x&&x.type==='web');
  const z1=q(box,'zone-light');
  if(z1){const oL=q(z1,'steam-light-block');unobs(oL);oL?.remove?.();if(lt0.length){const b=sG(wp,cfg,eff,src,fav,sr,lt0,'steam-light-block','steam-light-grid','z1SteamLight'),rc=z1.querySelector?.('[data-dock-section="wp-recent"]');if(rc&&rc.parentNode===z1&&Fn(z1.insertBefore))z1.insertBefore(b,rc);else z1.appendChild(b);}}
  const z2=q(box,'zone-engine');if(!z2)return;
  const bg=q(z2,'engine-status-badge');if(bg){const[bCl,bTx]=badgeMeta(c,br.state);bg.className=bCl;bg.textContent=bTx;}
  const st=q(z2,'steam-status');if(st)st.textContent=br.state.steamBusy?tx('wpScanning'):its.length?S(its.length):wp?.steam?.authorized&&wp?.steam?.authorizedRoot?(wp.steam.scanned?'0':tx('wpSteamScan')):'';
  for(const k of['steam-grid','steam-web-block']){const o=q(z2,k);unobs(o);o?.remove?.();}
  mntS(z2);
  if(scs.length)z2.appendChild(dv('wp-gallery-grid',scs.map((x)=>mkSC(wp,cfg,eff,src,fav,sr,x,'steam-item-'+x.id)),'steam-grid'));
  if(wbs.length)z2.appendChild(sG(wp,cfg,eff,src,fav,sr,wbs,'steam-web-block','steam-web-grid','webSectionTitle'));
  applyFilter();
}
function aSc(){
  const c=g.c,ui=g.b.state,{wp}=g.b.getWp(c),st=wp?.steam;if(!Fn(c?.callWallpaper)||ui.steamBusy)return;
  const rp=S(st?.authorizedRoot||'').trim();if(rp&&ui.autoScanRoot&&ui.autoScanRoot!==rp)ui.autoScanTried=false;
  if(ui.autoScanTried||!(O(st)&&st.authorized&&st.authorizedRoot&&!st.scanned&&!(A(st.items)&&st.items.length)&&!ui.steamItems.length))return;
  ui.autoScanTried=true;ui.autoScanRoot=rp;ui.steamBusy=true;uSt();
  void cw('scan-steam',{},{silentError:true,skipRefresh:true}).then(()=>{ui.steamBusy=false;uSt();c.refresh?.();},()=>{ui.steamBusy=false;uSt();});
}
const onHydrated=(c,br)=>{if(c&&br&&g.h){g.c=c;g.b=br;aSc();}};
function openDlcUninstallModal(c,br){
  if(!c||!br)return;g.c=c;g.b=br;
  const er=dv('dock-form-error'),desc=lt(c,'dlcUninstDesc'),cb=mk('input',{type:'checkbox',checked:false,...td('dlc-purge-prefs')});cb.checked=false;let h=null;
  const kids=[mk('p',{class:'modal-desc',text:desc}),mk('label',{class:'modal-check-row'},[cb,mk('span',{text:lt(c,'dlcUninstPurge')})]),...(Fn(c.switchTab)?[dv('dock-btn-row',[bt('g',lt(c,'dlcOpenAbout'),()=>{try{h?.close?.();}catch{}c.switchTab('system','modules');})])]:[]),er];
  const onConfirm=async()=>{
    if(!Fn(c.callDock))return false;br.clearNode(er);
    const fail=(r)=>{const he=r?.humanError;for(const n of mkEN(he,tx('dock.sys.dlcRemoveFail')))er.appendChild(n);const fm=getF();if(O(he)&&he.what)c.toast?.(S(he.what),'err');else if(fm?.showErr)fm.showErr(c,r||{code:'dlc_files_locked'});else c.toast?.(tx('dock.sys.dlcRemoveFail'),'err');return false;};
    try{const r=await c.callDock('dlc-uninstall',{packId:DLC_ID,id:DLC_ID,purgePrefs:!!cb.checked});if(!r||r.ok===false)return fail(r);br.state.dlcOk=false;br.state.dlcStatus='missing';br.state.dlcChk=true;br.state.activeSceneId='';clrPend();weP()?.disposeActive?.();br.onDlcStateChanged?.(c,false);c.toast?.(tx('dock.sys.dlcRemoved'),'ok');if(g.h)uSt();c.refresh?.();return true;}catch{return fail(null);}
  };
  if(Fn(c.openModal))h=c.openModal({title:lt(c,'dlcUninstTitle'),content:dv('dock-modal-stack',kids),body:desc,confirmText:lt(c,'dlcUninstConfirm'),cancelText:tx('confirmCancel'),danger:true,onConfirm});else void onConfirm();
}
function renderGallery(ct,c,br){
  if(!ct||!c||!br)return;
  rstPl();br.clearNode(ct);g.h=ct;g.c=c;g.b=br;
  const ui=br.state,{wp,cfg}=br.getWp(c),eff=cSl(c,br),src=O(br.getSlotCfg(cfg,eff)?.source)?br.getSlotCfg(cfg,eff).source:{},fav=new Set(A(cfg.library?.favorites)?cfg.library.favorites:[]);
  const rec=A(cfg.library?.recent)?cfg.library.recent:[],its=A(wp.steam?.items)&&wp.steam.items.length?wp.steam.items:ui.steamItems,sr=Fn(ct.closest)?ct.closest('.dock-main'):null;
  void sDlc(true);
  const fm=getF(),ctxObj={wp,cfg,eff,src,fav,rec,its,sr,lt,mkC,mkSC,mkInp,sub,dv,sp,bt,cw,rBsy,onClearScene:()=>{g.sc=ui.activeSceneId='';}};
  g.fBar=fm?.renderFilterBar?fm.renderFilterBar(c,br,ui,applyFilter):null;
  if(g.fBar)ct.appendChild(g.fBar);
  const z1=fm?.buildZone1?fm.buildZone1(c,br,ctxObj):mk('section',{class:'dock-group wp-zone wp-zone-light',...td('zone-light')},[]);
  const[bCl,bTx]=badgeMeta(c,ui);
  const z2=mk('section',{class:'dock-group wp-zone wp-zone-engine','data-dock-section':'wp-steam','data-prism-control':'wp.steam',...td('zone-engine')},[
    dv('wp-zone-head',[dv('wp-zone-title-wrap',[mk('h3',{class:'wp-zone-title',text:lt(c,'z2Title')}),mk('p',{class:'wp-zone-sub',text:lt(c,'z2Sub')})]),sp(bCl,bTx,'engine-status-badge')]),
    fm?.buildSteamDirFold?fm.buildSteamDirFold(c,br,ctxObj):null,
  ]);
  ct.appendChild(z1);ct.appendChild(z2);uSt();if(g.in)startWpPoll();aSc();
}
const openDisableModal=(c,br)=>{const fn=c?.disableModuleWithUndo||c?.bridges?.disableModuleWithUndo||gw('__agPrismDockBridges')?.disableModuleWithUndo;return Fn(fn)?fn({ctx:c,moduleId:'wallpaper',moduleLabel:br?.tx?br.tx(c,'tabWallpaper','Wallpaper'):'Wallpaper',fallbackTab:'appearance'}):null;};
function syncFooter(c,br){
  const a=br?.state?.footerEl?.querySelector?.('.dock-footer-actions');if(!a)return;
  const o=q(a,'dlc-manage-btn'),canM=!!(br.state.dlcOk||br.state.dlcStatus==='corrupted'||br.state.dlcStatus==='disabled');if(!canM)return o?.remove?.();
  const lbl=lt(c,'dlcManageBtn');if(o){o.textContent=lbl;return;}
  g.c=c;g.b=br;const b=bt('g',lbl,()=>openDlcUninstallModal(c,br),'dlc-manage-btn'),d=q(a,'disable-btn');
  if(d&&d.parentNode===a&&Fn(a.insertBefore))a.insertBefore(b,d);else a.appendChild(b);
}
function syncResp(c,r,ui,syncSt){
  const fm=getF();if(fm?.syncResp)return fm.syncResp(c,r,ui,syncSt);
  if(!O(r))return;if(A(r.items||r.steam?.items))ui.steamItems=r.items||r.steam.items;
  if(!O(c?.state))return;
  const nx={...(O(c.state.wallpaper)?c.state.wallpaper:null),...(O(r.config)?{...r.config,config:r.config}:null),...(O(r.steam)?{steam:r.steam}:null)};
  c.state.wallpaper=nx;syncSt?.(c,nx);
}
const api=F({I18N,renderGallery,syncActiveSelection,onSlotOrContextChange,disposeActive,isDlcInstalled,openDlcUninstallModal,openDisableModal,onHydrated,syncFooter,syncResp,t:lt});
G.__agPrismDockWpGallery=api;
if(typeof window!=='undefined'&&window&&window!==G)window.__agPrismDockWpGallery=api;
if(typeof module==='object'&&module&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:this);
