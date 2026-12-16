// Obsidian Prism Dock -- WE Scene Properties Pure Parser (Color, SafeText, Condition AST, Schema & 9-Locale Dict)
(function(root){
'use strict';
const G=root||(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:null);
if(!G)return;
const BAD=new Set(['__proto__','constructor','prototype']),HEX=/^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i,HAN=/[\u3400-\u9fff]/;
const ENT={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '},A=Array.isArray,N=Number.isFinite,S=String,B=Boolean;
const obj=(v)=>B(v&&typeof v==='object'&&!A(v)),own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const h3=(h)=>(h.length===3?h[0]+h[0]+h[1]+h[1]+h[2]+h[2]:h);
const weRgbToHex=(v,fb='#000000')=>{
  if(typeof v!=='string')return fb;
  const s=v.trim();if(HEX.test(s))return'#'+h3(s.replace(/^#/,'')).toLowerCase();
  const p=s.split(/[\s,]+/).filter(Boolean).map(Number);
  return p.length===3&&p.every(N)?'#'+p.map((x)=>Math.round(Math.max(0,Math.min(1,x))*255).toString(16).padStart(2,'0')).join(''):fb;
};
const hexToWeRgb=(hx,fb='0 0 0')=>{
  if(typeof hx!=='string'||!HEX.test(hx.trim()))return fb;
  const h=h3(hx.trim().replace(/^#/,'')),f=(b)=>(b<=0?'0':b>=255?'1':S(Number((b/255).toFixed(6))));
  return`${f(parseInt(h.slice(0,2),16))} ${f(parseInt(h.slice(2,4),16))} ${f(parseInt(h.slice(4,6),16))}`;
};
const normCol=(v)=>(typeof v==='string'&&v.includes(' ')?v:hexToWeRgb(weRgbToHex(v)));
function stripHtmlPass(str){
  let out='',i=0;
  const n=str.length;
  while(i<n){
    const lt=str.indexOf('<',i);
    if(lt<0){out+=str.slice(i);break;}
    out+=str.slice(i,lt);
    if(str.startsWith('<!--',lt)){
      const endC=str.indexOf('-->',lt+4);
      if(endC<0)break;
      i=endC+3;
      continue;
    }
    let j=lt+1;
    while(j<n&&/\s/.test(str[j]))j++;
    const isClose=str[j]==='/';
    let k=isClose?j+1:j;
    while(k<n&&/\s/.test(str[k]))k++;
    const tagStart=k;
    while(k<n&&/[a-zA-Z0-9-]/.test(str[k]))k++;
    const tag=str.slice(tagStart,k).toLowerCase();
    const hasWordBoundary=k>=n||!/[a-zA-Z0-9_-]/.test(str[k]);
    if(!isClose&&hasWordBoundary&&(tag==='script'||tag==='style'||tag==='svg'||tag==='iframe')){
      let pos=k,closed=false;
      while(pos<n){
        const cl=str.indexOf('</',pos);
        if(cl<0)break;
        let p=cl+2;
        while(p<n&&/\s/.test(str[p]))p++;
        if(str.slice(p,p+tag.length).toLowerCase()===tag){
          let q=p+tag.length;
          while(q<n&&/\s/.test(str[q]))q++;
          if(str[q]==='>'){i=q+1;closed=true;break;}
        }
        pos=cl+2;
      }
      if(!closed)break;
      continue;
    }
    if(hasWordBoundary&&((!isClose&&(tag==='br'||tag==='hr'))||(isClose&&/^(?:p|div|h[1-6]|li)$/.test(tag)))){
      const gt=str.indexOf('>',k);
      if(gt<0)break;
      out+='\n';
      i=gt+1;
      continue;
    }
    if(j===lt+1&&/[a-zA-Z/!?]/.test(str[j]||'')){
      const gt=str.indexOf('>',lt+2);
      if(gt<0)break;
      i=gt+1;
      continue;
    }
    out+='<';
    i=lt+1;
  }
  return out;
}
function extractSafeText(raw,lang){
  if(typeof raw!=='string'||!raw)return{label:'',text:'',isDivider:false};
  let s=raw.slice(0,8192);const isDivider=/<\s*hr\b/i.test(s);let prev;
  do{
    prev=s;
    s=stripHtmlPass(s);
  }while(s!==prev);
  const sg=s.split(/\r?\n/).map((l)=>l.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]{2,6}));/gi,(m,x,d,nm)=>{
    if(nm)return ENT[nm.toLowerCase()]||m;
    const cp=x?parseInt(x,16):parseInt(d,10);
    return cp>=32&&cp<=0x10ffff&&(cp<0xd800||cp>0xdfff)?(cp===160?' ':String.fromCodePoint(cp)):'';
  }).replace(/\s+/g,' ').trim()).filter(Boolean);
  if(!sg.length)return{label:'',text:'',isDivider};
  const zh=sg.filter((x)=>HAN.test(x)).join(' '),en=sg.filter((x)=>!HAN.test(x)).join(' ');
  return{label:/^zh/i.test(S(lang||'zh-CN'))?(zh||en||sg[0]):(en||zh||sg[0]),text:sg.join('\n'),isDivider};
}
function evalWeCondition(expr,values){
  if(typeof expr!=='string'||!expr.trim()||expr.length>512)return true;
  const ts=[],re=/\s*(===|!==|&&|\|\||==|!=|<=|>=|[()!<>+-]|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\d+(?:\.\d+)?|\.\d+|[A-Za-z_$][\w$-]*|\.)/g;
  let m,ix=0;
  while((m=re.exec(expr))&&ts.length<256){
    if(m.index!==ix)return true;ix=re.lastIndex;const v=m[1];
    if(v[0]==='"'||v[0]==="'")ts.push(['l',v.slice(1,-1).replace(/\\(.)/g,'$1')]);
    else if(v!=='.'&&/^[0-9.]/.test(v))ts.push(['l',+v]);
    else if(v==='true'||v==='false'||v==='null')ts.push(['l',v==='true'?true:v==='false'?false:null]);
    else ts.push([/^[A-Za-z_$]/.test(v)?'i':v==='.'?'d':v==='('||v===')'?'p':'o',v]);
  }
  if(ix!==expr.trimEnd().length||!ts.length)return true;
  const vs=obj(values)?values:{},PREC={'||':1,'&&':2,'==':3,'!=':3,'===':3,'!==':3,'<':4,'<=':4,'>':4,'>=':4};
  let p=0,d=0;const pk=()=>ts[p],tk=()=>ts[p++];
  const pv=(sg)=>{
    if(!sg.length||BAD.has(sg[0])||!own(vs,sg[0]))return undefined;
    let c=vs[sg[0]];if(sg.length===1)return obj(c)&&own(c,'value')?c.value:c;
    for(let k=1;k<sg.length;k++){
      if(BAD.has(sg[k]))return undefined;
      if(sg[k]==='value'&&k===1&&!obj(c))return c;
      if(!obj(c)||!own(c,sg[k]))return undefined;
      c=c[sg[k]];
    }
    return c;
  };
  const atom=()=>{
    if(++d>32)throw 0;
    try{
      const t=pk();if(!t)throw 0;
      if(t[0]==='o'&&'!-+'.includes(t[1])){tk();const v=atom();return t[1]==='!'?!v:t[1]==='-'?-v:+v;}
      if(t[0]==='l')return tk()[1];
      if(t[1]==='('){tk();const v=climb(1);if(tk()?.[1]!==')')throw 0;return v;}
      if(t[0]==='i'){const sg=[tk()[1]];while(pk()?.[0]==='d'){tk();const nx=tk();if(nx?.[0]!=='i')throw 0;sg.push(nx[1]);}return pv(sg);}
      throw 0;
    }finally{d--;}
  };
  const climb=(minP)=>{
    let l=atom();
    while(pk()?.[0]==='o'&&(PREC[pk()[1]]||0)>=minP){
      const op=tk()[1],r=climb(PREC[op]+1);
      l=op==='||'?B(l||r):op==='&&'?B(l&&r):op==='==='?l===r:op==='!=='?l!==r:op==='=='?l==r:op==='!='?l!=r:op==='<'?+l<+r:op==='<='?+l<=+r:op==='>'?+l>+r:+l>=+r;
    }
    return l;
  };
  try{const r=climb(1);return p===ts.length?B(r):true;}catch{return true;}
}
const isDisp=(p)=>p.isDisplayOnly||p.isDivider||p.type==='text'||p.type==='group';
const normSchema=(raw,defs,lang)=>{
  const list=A(raw)?raw.map((p,i)=>[p?.key,p,i]):(obj(raw)?(A(raw.properties)?raw.properties.map((p,i)=>[p?.key,p,i]):Object.entries(raw).map(([k,r],i)=>[k,r,i])):[]);
  return list.filter(([k,r])=>typeof k==='string'&&!BAD.has(k)&&obj(r)).map(([key,r,i])=>{
    const tr=S(r.type||'').trim().toLowerCase(),type=tr==='boolean'?'bool':(tr||(A(r.options)?'combo':typeof r.value==='boolean'?'bool':typeof r.value==='number'?'slider':'textinput'));
    const c=r.label!==undefined?{label:S(r.label),isDivider:B(r.isDivider)}:extractSafeText(S(r.text||''),lang);
    return{i,o:N(+r.order)?+r.order:Infinity,p:{
      ...r,key,type,label:c.label||(c.isDivider||type==='text'||type==='group'?'':key),isDivider:c.isDivider,
      value:defs&&own(defs,key)?defs[key]:r.value,
      options:A(r.options)?r.options.filter((o)=>obj(o)&&'value'in o).map((o)=>({value:o.value,label:extractSafeText(S(o.label??o.value??''),lang).label||S(o.value??'')})):null,
      condition:typeof r.condition==='string'?r.condition.trim():'',isDisplayOnly:type==='group'||type==='text'||type==='usershortcut',
    }};
  }).sort((a,b)=>(a.o!==b.o?a.o-b.o:a.i-b.i)).map((x)=>x.p);
};
const IK='srcPrism|srcWe|srcDef|syncBtn|syncNone|syncOk|resetOk|errTitle|errCause|errAction|errRetry|stgOpening|stgWarming|stgRecording|stgEncoding|stgFinalizing'.split('|');
const IR={
  'zh-CN':'已记住配置|继承自原版 WE|出厂默认|同步原版 WE|原版 WE 暂无此壁纸覆盖项|已从原版 WE 同步配置|已恢复出厂默认|场景参数未能保存|后台服务暂时无响应或磁盘写入受阻，未保存的修改已为你保留。|点击下方重试保存，或检查磁盘权限后重试。|重试保存|启动场景|预热画面|录制中|编码中|收尾应用',
  'zh-TW':'已記住設定|繼承自原版 WE|出廠預設|同步原版 WE|原版 WE 暫無此桌布覆寫項|已從原版 WE 同步設定|已恢復出廠預設|場景參數未能儲存|後台服務暫時無回應或磁碟寫入受阻，未儲存的修改已為你保留。|點擊下方重試儲存，或檢查磁碟權限後再試。|重試儲存|啟動場景|預熱畫面|錄製中|編碼中|收尾套用',
  en:'Saved|Imported from WE|Factory default|Sync from WE|No custom WE overrides for this wallpaper|Synced settings from WE|Reset to factory defaults|Could not save scene settings|The local service did not respond or disk write was blocked. Your edits are kept.|Click Retry save below, or check disk permissions and try again.|Retry save|Opening scene|Warming up|Recording|Encoding|Finalizing',
  ja:'保存済み|WE から引き継ぎ|初期設定|WE と同期|この壁紙の WE カスタム設定がありません|WE から設定を同期しました|初期設定に戻しました|シーン設定を保存できませんでした|ローカルサービスが応答しないか書き込みが遮られました。編集内容は保持されています。|下の「再試行」を押すか、権限を確認してやり直してください。|再試行|起動中|準備中|録画中|エンコード中|仕上げ中',
  ko:'저장됨|WE에서 가져옴|기본값|WE 동기화|이 배경화면의 WE 사용자 설정이 없습니다|WE 설정을 가져왔습니다|기본값으로 초기화했습니다|장면 설정을 저장하지 못했습니다|로컬 서비스가 응답하지 않거나 쓰기가 차단되었습니다. 수정 내용은 유지됩니다.|아래 다시 저장을 누르거나 디스크 권한을 확인 후 다시 시도하세요.|다시 저장|장면 여는 중|예열 중|녹화 중|인코딩 중|마무리 중',
  es:'Guardado|Importado de WE|Predeterminado|Sincronizar WE|Sin ajustes personalizados en WE para este fondo|Ajustes sincronizados desde WE|Restablecido a valores iniciales|No se pudieron guardar los ajustes|El servicio local no respondió o se bloqueó la escritura. Tus cambios se conservan.|Pulsa Reintentar abajo o revisa los permisos de disco.|Reintentar|Abriendo escena|Preparando|Grabando|Codificando|Finalizando',
  fr:'Enregistré|Importé de WE|Par défaut|Synchroniser WE|Aucun réglage WE personnalisé pour ce fond|Réglages synchronisés depuis WE|Réinitialisé par défaut|Impossible d\'enregistrer les réglages|Le service local ne répond pas ou l\'écriture est bloquée. Vos modifications sont conservées.|Cliquez sur Réessayer ci-dessous ou vérifiez les permissions disque.|Réessayer|Ouverture|Préparation|Enregistrement|Encodage|Finalisation',
  de:'Gespeichert|Aus WE übernommen|Standard|Aus WE laden|Keine eigenen WE-Werte für dieses Hintergrundbild|Einstellungen aus WE übernommen|Auf Standard zurückgesetzt|Einstellungen nicht gespeichert|Der lokale Dienst antwortet nicht oder Schreiben wurde blockiert. Änderungen bleiben erhalten.|Klicke unten auf Erneut speichern oder prüfe die Schreibrechte.|Erneut speichern|Szene starten|Aufwärmen|Aufnahme|Kodierung|Abschließen',
  tr:'Kaydedildi|WE\'den aktarıldı|Varsayılan|WE\'den eşitle|Bu duvar kağıdı için özel WE ayarı yok|WE ayarları eşitlendi|Varsayılanlara sıfırlandı|Sahne ayarları kaydedilemedi|Yerel hizmet yanıt vermedi veya disk yazımı engellendi. Değişikliklerin korundu.|Aşağıdan Tekrar dene düğmesine bas veya disk izinlerini kontrol et.|Tekrar dene|Sahne açılıyor|Hazırlanıyor|Kaydediliyor|Kodlanıyor|Tamamlanıyor',
  vi:'Đã lưu|Nhập từ WE|Mặc định gốc|Đồng bộ từ WE|Chưa có tùy chỉnh WE cho hình nền này|Đã đồng bộ cấu hình từ WE|Đã khôi phục mặc định|Không thể lưu thông số cảnh|Dịch vụ cục bộ không phản hồi hoặc ghi đĩa bị chặn. Các thay đổi của bạn vẫn được giữ.|Nhấn Lưu lại bên dưới hoặc kiểm tra quyền ghi đĩa rồi thử lại.|Lưu lại|Đang mở cảnh|Đang chuẩn bị|Đang ghi|Đang mã hóa|Đang hoàn tất',
  'pt-BR':'Salvo|Importado do WE|Padrão|Sincronizar WE|Nenhum ajuste WE personalizado para este papel de parede|Ajustes sincronizados do WE|Redefinido para o padrão|Não foi possível salvar os ajustes da cena|O serviço local não respondeu ou a gravação foi bloqueada. Suas alterações foram mantidas.|Clique em Tentar novamente abaixo ou verifique as permissões do disco.|Tentar novamente|Abrindo|Preparando|Gravando|Codificando|Finalizando',
};
const STG=Object.freeze({opening:'stgOpening',starting:'stgOpening',warming:'stgWarming',warmup:'stgWarming',preparing:'stgWarming',recording:'stgRecording',capturing:'stgRecording',encoding:'stgEncoding',finalizing:'stgFinalizing',applying:'stgFinalizing'});
const I18N=Object.fromEntries(Object.entries(IR).map(([l,s])=>[l,Object.fromEntries(s.split('|').map((v,i)=>[IK[i],v]))]));
const normLang=(r)=>{const s=S(r||'zh-CN').trim().toLowerCase();return/^zh-(?:tw|hk)|hant/.test(s)?'zh-TW':s.startsWith('zh')?'zh-CN':s.startsWith('pt')?'pt-BR':(['ja','ko','es','fr','de','tr','vi'].find((k)=>s.startsWith(k))||'en');};
const ltOf=(l)=>{const d=I18N[normLang(l)]||I18N.en;return(k)=>d[k]||I18N.en[k]||k;};
const mapStage=(stg,l)=>{const k=S(stg||'').trim().toLowerCase();return k&&STG[k]?ltOf(l)(STG[k]):'';};
const api=Object.freeze({weRgbToHex,hexToWeRgb,normCol,extractSafeText,evalWeCondition,isDisp,normSchema,I18N,normLang,ltOf,mapStage});
G.__agPrismDockWePropsParser=api;
if(typeof window!=='undefined'&&window&&window!==G)window.__agPrismDockWePropsParser=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:typeof window!=='undefined'?window:null);
