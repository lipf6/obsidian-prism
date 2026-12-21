// Antigravity host metadata & provider context capacity definitions.
// The current request's host-reported capacity is the occupancy denominator;
// when host metadata omits maxContextTokens, fall back cleanly to verified model reference capacity.
const count=value=>(typeof value==='number'||typeof value==='string'&&/^\d+$/.test(value))&&Number.isSafeInteger(Number(value))&&Number(value)>=0?Number(value):null;
const aliases=new Map([
 ['model_placeholder_m318','Gemini 3.8 Flash (High)'],
 ['model_placeholder_m319','Gemini 3.8 Flash (Medium)'],
 ['model_placeholder_m320','Gemini 3.8 Flash (Low)'],
 ['model_placeholder_m427','Gemini Carbon (High)'],
 ['model_placeholder_m535','Gemini Neon (XHigh)'],
 ['model_placeholder_m35','Claude Sonnet 4.6 (Thinking)'],
 ['model_placeholder_m26','Claude Opus 4.6 (Thinking)'],
 ['model_openai_gpt_oss_120b_medium','GPT-OSS 120B (Medium)'],
]);
function fmtEffort(raw){
 if(!raw||raw==='n'||raw==='default')return '';
 const clean=raw.toLowerCase();
 if(clean==='xhigh')return 'XHigh';
 if(clean==='extra-high')return 'Extra High';
 return clean[0].toUpperCase()+clean.slice(1);
}
function parseExplicitCapacity(raw){
 const bracketRe=/\[\s*(\d+(?:\.\d+)?)\s*([km])(?:-context)?\s*\]/i;
 const ctxSuffixRe=/(?:^|[\s_-])(\d+(?:\.\d+)?)\s*([km])-context(?=$|[\s_(-])/i;
 const bareCapRe=/(?:^|[\s_-])(?:(100|128|200|256|400|512|1000|1024)(k)|(1|2)(m))(?=$|[\s_(-])/i;
 const m=bracketRe.exec(raw)||ctxSuffixRe.exec(raw)||bareCapRe.exec(raw);
 if(!m)return null;
 const num=Number(m[1]||m[3]);
 const unit=(m[2]||m[4]||'').toLowerCase();
 if(!Number.isFinite(num)||num<=0)return null;
 const tokens=Math.round(num*(unit==='m'?1000000:1000));
 if(!Number.isSafeInteger(tokens)||tokens<=0)return null;
 return {tokens,label:tokens.toLocaleString('en-US')};
}
function identify(model){
 if(typeof model!=='string')return null;
 let name=model.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,256);
 if(!name)return null;name=aliases.get(name.toLowerCase())||name;
 const explicit=parseExplicitCapacity(name);
 const cleaned=name
  .replace(/\s*\[\s*\d+(?:\.\d+)?\s*[km](?:-context)?\s*\]/ig,'')
  .replace(/(?:^|[\s_-])\d+(?:\.\d+)?\s*[km]-context(?=$|[\s_(-])/ig,' ')
  .replace(/(?:^|[\s_-])(?:(?:100|128|200|256|400|512|1000|1024)k|[12]m)(?=$|[\s_(-])/ig,' ')
  .replace(/\s+/g,' ').trim();
 const normalized=cleaned.toLowerCase().replace(/(\d)[._-](\d)/g,'$1.$2').replace(/[\s()_]+/g,'-').replace(/(?:^|-)tiered(?=-|$)/g,'').replace(/-+/g,'-').replace(/^-|-$/g,'');
 let match=normalized.match(/^gemini-(3(?:\.\d+)?)-(flash-lite|flash|pro|ultra|lite)(?:-(n|xhigh|extra-high|extra|high|medium|low|thinking|default))?(?:-([a-z]))?$/);
 if(match){const fam=match[2].split('-').map(w=>w[0].toUpperCase()+w.slice(1)).join(' ');const eff=fmtEffort(match[3]);return {key:`gemini-${match[1]}-${match[2]}`,explicit,display:`Gemini ${match[1]} ${fam}`+(eff?` (${eff})`:'')};}
 match=normalized.match(/^gemini-(2\.5)-(flash-lite|flash|pro)(?:-(n|xhigh|extra-high|extra|high|medium|low|thinking|default))?(?:-([a-z]))?$/);
 if(match){const fam=match[2].split('-').map(w=>w[0].toUpperCase()+w.slice(1)).join(' ');const eff=fmtEffort(match[3]);return {key:`gemini-2.5-${match[2]}`,explicit,display:`Gemini 2.5 ${fam}`+(eff?` (${eff})`:'')};}
 match=normalized.match(/^gemini-(?:4-)?(neon|carbon|argon|hydrogen|helium|pro|flash|ultra|lite)(?:-(?:[a-z]-)?(xhigh|extra-high|extra|high|medium|low|thinking|default|n)(?:-[a-z])?|-[a-z])?$/);
 if(match){const fam=match[1][0].toUpperCase()+match[1].slice(1);const eff=fmtEffort(match[2]);return {key:`gemini-${match[1]}`,explicit,display:`Gemini ${fam}`+(eff?` (${eff})`:'')};}
 match=normalized.match(/^gemini-4(?:\.\d+)?(?:-(n|xhigh|extra-high|extra|high|medium|low|thinking|default))?$/);
 if(match){const eff=fmtEffort(match[1]);return {key:'gemini-4',explicit,display:'Gemini 4'+(eff?` (${eff})`:'')};}
 match=normalized.match(/^(?:gemini-pro-)?orchestrator(?:-(neon|carbon|argon|hydrogen|helium))?$/);
 if(match)return {key:'orchestrator',explicit,display:'Orchestrator'+(match[1]?` (${match[1][0].toUpperCase()+match[1].slice(1)})`:'')};
 match=normalized.match(/^claude-(sonnet|opus|haiku)-(\d+(?:\.\d+)?)(?:-(thinking|extra-high|xhigh|high|medium|low|max))?(?:-\d{8})?$/);
 if(match){const tier=match[1][0].toUpperCase()+match[1].slice(1);const eff=fmtEffort(match[3]);return {key:`claude-${match[1]}-${match[2]}`,explicit,display:`Claude ${tier} ${match[2]}`+(eff?` (${eff})`:'')};}
 match=normalized.match(/^gpt-oss-120b(?:-(high|medium|low))?$/);
 if(match)return {key:'gpt-oss-120b',explicit,display:'GPT-OSS 120B'+(match[1]?` (${match[1][0].toUpperCase()+match[1].slice(1)})`:'')};
 match=normalized.match(/^(gpt-(?:4o|4\.1|5(?:\.\d+)?|6(?:\.\d+)?)(?:-(?:codex(?:-mini)?|mini|nano|pro|sol|astra))?|codex-mini|codex|o(?:1|3|4)(?:-mini|-pro)?)(?:-(xhigh|extra-high|high|medium|low))?$/);
 if(match)return {key:match[1],explicit,display:name};
 match=normalized.match(/^(minimax-m\d+|deepseek-[a-z0-9.]+)$/);
 if(match)return {key:match[1],explicit,display:name};
 return {key:null,explicit,display:name};
}
export function formatModelName(model){return identify(model)?.display||null;}
function familyReference(key){
 if(key==='gemini-3.8-flash')return {tokens:1048576,label:'1,048,576',kind:'provider-input-limit',source:'https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash',checkedAt:'2026-10-14'};
 if(/^gemini-(?:helium|neon|carbon|argon|hydrogen|pro|flash|ultra|lite|4|3(?:\.\d+)?|2\.5)(?:-|$)/.test(key)||key==='orchestrator'){
  return {tokens:1048576,label:'1,048,576',kind:'provider-input-limit',source:'https://ai.google.dev/gemini-api/docs/long-context',checkedAt:'2026-12-01'};
 }
 if(key==='gpt-oss-120b')return {tokens:131072,label:'131,072',kind:'provider-context-window',source:'https://developers.openai.com/api/docs/models/gpt-oss-120b',checkedAt:'2026-10-14'};
 const claudeMatch=key.match(/^claude-(sonnet|opus|haiku)-(\d+(?:\.\d+)?)$/);
 if(claudeMatch){
  const ver=Number(claudeMatch[2]);
  const is1m=(claudeMatch[1]==='sonnet'||claudeMatch[1]==='opus')&&(claudeMatch[2]==='4.6'||ver>=5);
  return is1m
   ? {tokens:1000000,label:'1,000,000',kind:'provider-context-window',source:`https://platform.claude.com/docs/en/models/${key.slice(7).replace('.','-')}/overview`,checkedAt:'2026-12-01'}
   : {tokens:200000,label:'200,000',kind:'provider-context-window',source:'https://platform.claude.com/docs/en/about-claude/models/overview',checkedAt:'2026-12-01'};
 }
 if(/^gpt-4\.1(?:-|$)/.test(key))return {tokens:1047576,label:'1,047,576',kind:'provider-context-window',source:'https://platform.openai.com/docs/models',checkedAt:'2026-12-01'};
 if(/^gpt-4o(?:-|$)/.test(key))return {tokens:128000,label:'128,000',kind:'provider-context-window',source:'https://platform.openai.com/docs/models',checkedAt:'2026-12-01'};
 if(/^(?:o1|o3|o4|codex-mini)(?:-|$)/.test(key))return {tokens:200000,label:'200,000',kind:'provider-context-window',source:'https://platform.openai.com/docs/models',checkedAt:'2026-12-01'};
 if(/^(?:gpt-(?:5|6)|codex)(?:\.|-|$)/.test(key))return {tokens:400000,label:'400,000',kind:'provider-context-window',source:'https://platform.openai.com/docs/models',checkedAt:'2026-12-01'};
 if(/^minimax-m/.test(key))return {tokens:1000000,label:'1,000,000',kind:'provider-context-window',source:'https://platform.minimax.io/docs',checkedAt:'2026-12-01'};
 if(/^deepseek-/.test(key))return {tokens:128000,label:'128,000',kind:'provider-context-window',source:'https://api-docs.deepseek.com/',checkedAt:'2026-12-01'};
 return null;
}
export function modelContextReference(model){
 const info=identify(model);
 if(!info)return null;
 const fam=info.key?familyReference(info.key):null;
 if(info.explicit){
  return {
   tokens:info.explicit.tokens,
   label:info.explicit.label,
   kind:fam?.kind||'provider-context-window',
   source:fam?.source||'model-explicit-tag',
   checkedAt:fam?.checkedAt||'2026-12-01',
   capacitySource:'model-explicit',
  };
 }
 return fam?{...fam,capacitySource:'model-reference'}:null;
}
export function modelContextCapacity(model){return modelContextReference(model)?.tokens??null;}
export function modelCompressionLimit(_model){
 // The inspected host schema has no compaction-threshold field. Neither the
 // provider's capacity nor the host's maxContextTokens proves a trigger value.
 return null;
}
const CONTEXT_SOURCES=new Set([
 'Antigravity context window metadata',
 'Antigravity context window usage',
 'Antigravity post-compaction estimate',
]);
const CAPACITY_SOURCES=new Set([
 'host-reported',
 'model-explicit',
 'model-reference',
 'default-fallback',
]);
const cleanRouteTag=v=>typeof v==='string'&&v.trim()?v.trim().replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,256):null;
export function contextMetrics(metadata,{model=null,sampledAt=null,compacted=false,estimatedAfterCompaction=false,compactedCount=0,source=null,capacitySource=null,routedModel=null,selectedModel=null,modelEnum=null,routeMismatch=false}={}){
 if(!metadata||typeof metadata!=='object'||Array.isArray(metadata))return null;
 const usedTokens=count(metadata.estimatedTokensUsed),rawMax=count(metadata.maxContextTokens);
 if(usedTokens===null)return null;
 const reference=modelContextReference(model);
 const refTokens=reference?.tokens>0?reference.tokens:null;
 const hasHostMax=rawMax!==null&&rawMax>0;
 const maxTokens=hasHostMax?rawMax:refTokens;
 const explicitCapSource=typeof capacitySource==='string'&&CAPACITY_SOURCES.has(capacitySource)?capacitySource:null;
 const resolvedCapacitySource=hasHostMax?(explicitCapSource||'host-reported'):(maxTokens!==null?(reference?.capacitySource||'model-reference'):null);
 const keepExplicitRef=resolvedCapacitySource==='model-explicit'&&hasHostMax;
 const providerMaxTokens=keepExplicitRef?rawMax:(reference?.tokens??null);
 const providerCapacityLabel=keepExplicitRef?rawMax.toLocaleString('en-US'):(reference?.label??null);
 const isCompacted=compacted===true||estimatedAfterCompaction===true;
 const cmpCount=Number.isFinite(Number(compactedCount))&&Number(compactedCount)>0?Math.floor(Number(compactedCount)):(isCompacted?1:0);
 const resolvedSource=typeof source==='string'&&CONTEXT_SOURCES.has(source)?source:'Antigravity context window metadata';
 const rm=cleanRouteTag(routedModel),sm=cleanRouteTag(selectedModel),me=cleanRouteTag(modelEnum);
 return {
  usedTokens,maxTokens,remainingTokens:maxTokens===null?null:Math.max(0,maxTokens-usedTokens),
  usedFraction:maxTokens===null?null:usedTokens/maxTokens,
  remainingFraction:maxTokens===null?null:Math.max(0,1-usedTokens/maxTokens),
  capacitySource:resolvedCapacitySource,
  providerMaxTokens,providerCapacityLabel,
  providerCapacitySource:reference?.source??(keepExplicitRef?'model-explicit-tag':null),providerCapacityKind:reference?.kind??(keepExplicitRef?'provider-context-window':null),
  providerCapacityCheckedAt:reference?.checkedAt??(keepExplicitRef?'2026-12-01':null),
  compressionLimit:null,compressionFraction:null,compressionSource:null,
  model:formatModelName(model),
  sampledAt:typeof sampledAt==='string'&&Number.isFinite(Date.parse(sampledAt))?new Date(sampledAt).toISOString():null,
  source:resolvedSource,estimated:true,
  ...(isCompacted?{compacted:true,estimatedAfterCompaction:true,compactedCount:cmpCount}:(cmpCount>0?{compactedCount:cmpCount}:{})),
  ...(rm?{routedModel:rm}:{}),...(sm?{selectedModel:sm}:{}),...(me?{modelEnum:me}:{}),
  ...(routeMismatch===true?{routeMismatch:true}:{}),
 };
}
export function safeContext(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 // Recalculate all derived fields and provider references. Never trust ratios,
 // arbitrary source URLs, unsupported limits or additional saved properties.
 const isCompacted=value.compacted===true||value.estimatedAfterCompaction===true;
 const cmpCount=Number.isFinite(Number(value.compactedCount))&&Number(value.compactedCount)>0?Math.floor(Number(value.compactedCount)):(isCompacted?1:0);
 const source=typeof value.source==='string'&&CONTEXT_SOURCES.has(value.source)?value.source:null;
 const capacitySource=typeof value.capacitySource==='string'&&CAPACITY_SOURCES.has(value.capacitySource)?value.capacitySource:null;
 return contextMetrics(
  {estimatedTokensUsed:value.usedTokens,maxContextTokens:value.maxTokens},
  {model:value.model,sampledAt:value.sampledAt,compacted:isCompacted,estimatedAfterCompaction:isCompacted,compactedCount:cmpCount,source,capacitySource,
   routedModel:value.routedModel,selectedModel:value.selectedModel,modelEnum:value.modelEnum,routeMismatch:value.routeMismatch===true}
 );
}
