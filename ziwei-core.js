/* Stage 16-B: public UI only. No local astrology engine. */
'use strict';
const $=id=>document.getElementById(id), el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e};
const times=['早子 00:00–00:59','丑 01:00–02:59','寅 03:00–04:59','卯 05:00–06:59','辰 07:00–08:59','巳 09:00–10:59','午 11:00–12:59','未 13:00–14:59','申 15:00–16:59','酉 17:00–18:59','戌 19:00–20:59','亥 21:00–22:59','晚子 23:00–23:59'];
for(const id of ['time','target-time']){const s=$(id);s.append(new Option('請選擇',''));times.forEach((t,i)=>s.append(new Option(t,String(i))))}
const positions=['巳','午','未','申','辰',null,null,'酉','卯',null,null,'戌','寅','丑','子','亥'];const layerNames={decadal:'大限',childhood:'童限',age:'小限',yearly:'流年',monthly:'流月',daily:'流日',hourly:'流時'};
const reasonLabels={'mutually-exclusive-major-layer':'與大限／童限互斥','outOfEngineRange':'超出核心適用範圍'};
const palaceNames={life:'命宮',siblings:'兄弟',spouse:'夫妻',children:'子女',wealth:'財帛',health:'疾厄',travel:'遷移',friends:'僕役',career:'官祿',property:'田宅',fortune:'福德',parents:'父母'};
let serial=0,ctrl=null,chart=null,birth=null,timing=null,selected=null,active=null;
const say=(t)=>{$('status').textContent=t}; const ts=t=>{$('timing-status').textContent=t};
function busy(v){$('cast').disabled=v;$('query').disabled=v;$('targetToday').disabled=v;$('cancel').disabled=!v;$('read').disabled=v;$('read-cancel').disabled=!v}
function abort(){serial++;if(ctrl){ctrl.abort();if($('status').textContent==='正在排盤…')say('已停止等待回應；可手動重試。');if($('timing-status').textContent==='正在查詢運限…')ts('已停止等待回應；可手動重試。');if($('reading-status').textContent==='正在生成解讀…')rs('已停止等待回應；可手動重試。')}ctrl=null;busy(false)}
function forgetTiming(){forgetReading();timing=null;active=null;$('layers').replaceChildren();$('timing-detail').replaceChildren();ts('');if(chart)renderChart()}
function forget(){forgetReading();$('reading-panel').hidden=true;chart=null;birth=null;timing=null;selected=null;active=null;$('workspace').hidden=true;for(const id of ['grid','palace-detail','layers','timing-detail'])$(id).replaceChildren();ts('')}
function invalidate(){abort();stopRequest();forget();resetTarget();say('出生資料已變更，請重新排盤。')}
function birthInput(){return {calendar:$('calendar').value,date:$('date').value,timeIndex:Number($('time').value),gender:$('gender').value,dayDivide:$('divide').value,...($('calendar').value==='lunar'?{isLeapMonth:$('leap').checked}:{})}}
// Native date selectors: presentation only; calendar conversion and validation remain on the server.
const yearSelect=$('birthYear'),monthSelect=$('birthMonth'),daySelect=$('birthDay'),otherYear=$('birthOtherYear');
function fillDateParts(select,min,max,keep=''){
 select.replaceChildren(new Option('請選擇',''));
 for(let n=min;n<=max;n++)select.append(new Option(String(n),String(n)));
 select.value=String(keep);if(!select.value)select.value='';
}
fillDateParts(yearSelect,1900,2100);yearSelect.append(new Option('其他年份','other'));
fillDateParts(monthSelect,1,12);fillDateParts(daySelect,1,31);
function resetBirth(){ $('birth').reset();$('calendar').value='solar';yearSelect.value='1980';monthSelect.value='10';daySelect.value='10';$('gender').value='男';$('time').value='6';$('divide').value='forward';$('leap').checked=false;$('birthAdvanced').open=false;syncBirthDate();}
function syncBirthDate(){
 const lunar=$('calendar').value==='lunar',other=yearSelect.value==='other';
 $('solarModeBtn').setAttribute('aria-pressed',String(!lunar));$('lunarModeBtn').setAttribute('aria-pressed',String(lunar));
 $('lunarDateOptions').hidden=!lunar;$('leap').disabled=!lunar;if(!lunar)$('leap').checked=false;
 $('birthOtherYearWrap').hidden=!other;otherYear.disabled=!other;otherYear.required=other;if(!other)otherYear.value='';
 const rawYear=other?otherYear.value:yearSelect.value,y=Number(rawYear),m=Number(monthSelect.value),validYear=/^[0-9]{1,4}$/.test(rawYear)&&y>=1&&y<=9999&&(!other||rawYear.length===4);
 otherYear.setCustomValidity(other&&rawYear&&!validYear?'請輸入有效的四位西元年份。':'');
 const max=lunar?30:(validYear&&m>=1&&m<=12?new Date(Date.UTC(2000,m,0)).getUTCDate():31);
 let limit=max;if(!lunar&&validYear&&m===2)limit=y%4===0&&(y%100!==0||y%400===0)?29:28;
 const previous=daySelect.value;if(daySelect.options.length!==limit+1)fillDateParts(daySelect,1,limit,Number(previous)<=limit?previous:'');
 const d=Number(daySelect.value);$('date').value=validYear&&m>=1&&m<=12&&d>=1&&d<=limit?`${String(y).padStart(4,'0')}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`:'';
}
function leapSync(){syncBirthDate()}
for(const [id,mode] of [['solarModeBtn','solar'],['lunarModeBtn','lunar']])$(id).addEventListener('click',()=>{if($('calendar').value===mode)return;$('calendar').value=mode;syncBirthDate();invalidate()});
$('birth').addEventListener('input',()=>{syncBirthDate();invalidate()});
// Native selects also emit change; sync the hidden payload even where input is not emitted.
$('birth').addEventListener('change',()=>{syncBirthDate();invalidate()});
resetBirth();
const ty=$('targetYear'),tm=$('targetMonth'),td=$('targetDay'),toy=$('targetOtherYear');
fillDateParts(ty,1900,2100);ty.append(new Option('其他年份','other'));fillDateParts(tm,1,12);fillDateParts(td,1,31);
function taipeiNow(now=new Date()){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));
 const hour=Number(p.hour);return {date:`${p.year}-${p.month}-${p.day}`,timeIndex:Math.floor((hour+1)/2)};
}
function syncTargetDate(){
 const other=ty.value==='other';$('targetOtherYearWrap').hidden=!other;toy.disabled=!other;toy.required=other;if(!other)toy.value='';
 const raw=other?toy.value:ty.value,y=Number(raw),m=Number(tm.value),valid=/^[0-9]{4}$/.test(raw)&&y>=1&&y<=9999;
 toy.setCustomValidity(other&&raw&&!valid?'請輸入有效的四位西元年份。':'');
 let max=31;if(valid&&m>=1&&m<=12)max=m===2?(y%4===0&&(y%100!==0||y%400===0)?29:28):[4,6,9,11].includes(m)?30:31;
 const prev=td.value;if(td.options.length!==max+1)fillDateParts(td,1,max,prev?Math.min(Number(prev),max):'');
 const d=Number(td.value);$('target-date').value=valid&&m>=1&&m<=12&&d>=1&&d<=max?`${String(y).padStart(4,'0')}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`:'';
 const t=$('target-time').value;$('target-summary').textContent=$('target-date').value&&t!==''?`${$('target-date').value}　${times[Number(t)]}`:'尚未選好查詢時間';
}
function resetTarget(){
 const n=taipeiNow(),[y,m,d]=n.date.split('-');$('target').reset();ty.value=Number(y)>=1900&&Number(y)<=2100?String(Number(y)):'other';if(ty.value==='other')toy.value=y;tm.value=String(Number(m));fillDateParts(td,1,31,Number(d));$('target-time').value=String(n.timeIndex);$('targetAdvanced').open=false;$('target-kind').textContent='目前查詢時間（台灣時間）';syncTargetDate();
}
resetTarget();
function targetChanged(){abort();syncTargetDate();forgetTiming();$('target-kind').textContent='指定查詢時間（尚未查詢）';ts('請按「查詢指定日期」更新命盤運限。')}
$('target').addEventListener('input',targetChanged);$('target').addEventListener('change',targetChanged);
$('targetToday').addEventListener('click',()=>{if(ctrl||!chart)return;resetTarget();queryTiming(true)});
$('cancel').addEventListener('click',()=>{abort();say('已停止等待回應；可手動重試。');ts('已停止等待回應。');if($('reading-status').textContent==='正在生成解讀…')rs('已停止等待回應。')});
function clearAll(){abort();stopRequest();forget();resetBirth();resetTarget();say('已恢復預設出生資料，請確認後排盤。')}
$('clear').addEventListener('click',clearAll);window.addEventListener('pagehide',clearAll);window.addEventListener('pageshow',e=>{if(e.persisted)clearAll()});
const errors={INVALID_INPUT:'輸入格式不正確。',OUT_OF_RANGE:'出生日期或閏月設定不在可排盤範圍內。',RATE_LIMIT:'服務請求過於頻繁，請稍後手動重試。',BUSY:'運算忙碌，請手動重試。',TIMEOUT:'運算逾時，請手動重試。',OUTPUT_LIMIT:'回傳超限。',RESOURCE_LIMIT:'資源超限。',UNAUTHORIZED:'服務未授權，請稍後重試。',FORBIDDEN:'請求未獲允許。',INTERNAL:'運算失敗，請手動重試。'};
// HTTP transport: dedicated Cloudflare Worker (proposed URL; not deployed), no credentials, no browser core.
const API_BASE='https://ziwei-api.ezgocpu.workers.dev';
let pending=null;
function stopRequest(){if(pending){const p=pending;pending=null;clearTimeout(p.timer);p.controller.abort();}}
async function readBounded(response,max){
 const declared=response.headers.get('content-length');if(declared!==null&&Number(declared)>max){await response.body?.cancel();throw Error('OUTPUT_LIMIT')}
 if(!response.body)throw Error('INTERNAL');const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let count=0,parts=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>max){await reader.cancel();throw Error('OUTPUT_LIMIT')}parts.push(decoder.decode(value,{stream:true}));}parts.push(decoder.decode());return JSON.parse(parts.join(''));}finally{reader.releaseLock()}
}
async function request(path,payload,apply,onError){
 if(ctrl)return;const seq=++serial,controller=new AbortController();let expired=false;
 const timer=setTimeout(()=>{expired=true;controller.abort()},45000);pending={controller,timer};ctrl={abort:stopRequest};busy(true);
 try{
  const route=path.split('/').pop();if(!['chart','timing','article','experiment'].includes(route))throw Error('INVALID_INPUT');
  const response=await fetch(API_BASE+'/api/ziwei/'+route,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(payload),credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal});
  if(seq!==serial)return;if(!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')||''))throw Error('INTERNAL');
  const o=await readBounded(response,4194304);if(seq!==serial)return;
  if(!response.ok)throw Error(typeof o?.error==='string'&&Object.hasOwn(errors,o.error)?o.error:'INTERNAL');apply(o);
 }catch(e){if(seq===serial)onError(errors[expired?'TIMEOUT':e.message]||'無法完成線上運算，請手動重試。');}
 finally{clearTimeout(timer);if(seq===serial){pending=null;ctrl=null;busy(false)}}
}

$('birth').addEventListener('submit',async e=>{e.preventDefault();syncBirthDate();if(ctrl||!$('birth').reportValidity()||!$('date').value)return;forget();resetTarget();const b=birthInput(),expected=serial+1;say('正在排盤…');await request('/api/chart',{schema:'DH-13B-chart-input-1',birth:b},o=>{if(o.schema!=='DH-13B-response-1'||!o.chart||o.chart.palaces.length!==12)throw Error();chart=o.chart;birth=b;selected=chart.palaces.find(p=>p.name==='命宮').branch;$('workspace').hidden=false;$('reading-panel').hidden=false;renderChart();say('本命排盤完成。')},say);if(serial===expected&&chart&&birth===b&&!ctrl){resetTarget();await queryTiming(true)}});
function validTarget(){syncTargetDate();if(!$('target-date').value||$('target-time').value===''){ $('targetAdvanced').open=true;$('target').reportValidity();return false;}return $('target').reportValidity()}
async function queryTiming(today=false){if(ctrl||!chart||!validTarget())return;forgetTiming();$('target-kind').textContent=today?'目前查詢時間（台灣時間）':'指定查詢時間';ts('正在查詢運限…');await request('/api/timing',{schema:'DH-13C-timing-input-1',birth,target:{date:$('target-date').value,timeIndex:Number($('target-time').value)}},o=>{if(o.schema!=='DH-13C-timing-1')throw Error();if(o.status==='rejected'){ts('此日期或時辰不在可查詢範圍內，請調整後再試。');return}if(!o.chart||o.chart.chartId!==chart.chartId||!o.timing)throw Error();timing=o.timing;active=timing.periods.find(p=>p.layer==='decadal')?.id||timing.periods[0]?.id||null;renderLayers();renderChart();const q=timing.queries[0];ts(`查詢完成・虛歲 ${q.nominalAge}・有效國曆 ${q.query.effectiveDate} ${times[q.query.effectiveTimeIndex]}`);$('targetAdvanced').open=false},msg=>ts(msg+' 可按「今天」或進階查詢重試。'))}
$('target').addEventListener('submit',e=>{e.preventDefault();queryTiming(false)});
function starNode(s){const n=el('span',s.name+(s.brightnessStatus==='defined'?' '+s.brightness:'')+(s.mutagen?' '+s.mutagen:''),'star '+(s.array==='major'?'major':''));n.dataset.starId=s.id;n.dataset.brightness=s.brightness??'';n.dataset.brightnessStatus=s.brightnessStatus;n.title=`${s.name}・${s.brightnessStatus==='defined'?'亮度 '+s.brightness:'亮度未提供'}`;return n}
function currentPeriod(){return timing?.periods.find(p=>p.id===active)}
function renderChart(){if(!chart)return;const g=$('grid'),focus=document.activeElement?.dataset?.branch;g.replaceChildren();const by=new Map(chart.palaces.map(p=>[p.branch,p]));const rel=by.get(selected)?.relations.four||[];const period=currentPeriod();positions.forEach((branch,i)=>{if(!branch)return;const p=by.get(branch),b=el('button',undefined,'palace');b.type='button';b.dataset.branch=branch;b.dataset.stem=p.stem;b.dataset.empty=String(p.isEmpty);b.dataset.body=String(p.isBodyPalace);b.dataset.original=String(p.isOriginalPalace);b.classList.add(`pos-${i}`);b.setAttribute('aria-pressed',String(branch===selected));if(branch!==selected&&rel.includes(branch))b.classList.add('related');b.append(el('strong',`${p.name}・${p.stem}${branch}${p.isBodyPalace?'・身宮':''}`));const stars=el('div',undefined,'stars');p.nativeStars.forEach(s=>stars.append(starNode(s)));b.append(stars);if(p.isEmpty){const borrow=el('span','空宮（無本宮主星）','small');if(p.borrow.applies)borrow.append(document.createTextNode('；借 '+p.borrow.sourceBranch+' '+p.borrow.starRefs.map(x=>chart.palaces.flatMap(p=>p.nativeStars).find(s=>s.id===x.starId)?.name||x.starId).join('、')));b.append(borrow)}const be=chart.natalEdges.filter(e=>e.layer==='birth'&&e.targetBranch===branch);if(be.length)b.append(el('span',be.map(e=>`生年${e.kind} ${e.starName}`).join('；'),'edges'));if(period){const c=timing.contexts.find(c=>c.periodKey===active&&c.branch===branch);if(c)b.append(el('span',`${layerNames[period.layer]}宮位：${palaceNames[c.palaceId]||c.palaceId}`,'flows'));const flows=timing.flowStars.filter(s=>s.layer===period.layer&&s.branch===branch);if(flows.length){const f=el('div','流曜：','flows');flows.forEach(s=>{const t=el('span',s.name+' ','star');t.dataset.flowId=s.id;f.append(t)});b.append(f)}const te=timing.transformationEdges.filter(e=>e.layer===period.layer&&e.targetBranch===branch);if(te.length)b.append(el('span',te.map(e=>`${layerNames[period.layer]}${e.kind} ${e.starName}`).join('；'),'flows'))}b.addEventListener('click',()=>{selected=branch;renderChart()});g.append(b)});const c=el('div',undefined,'center');c.append(el('strong','本命十二宮'),el('span',`${birth.calendar==='solar'?'國曆':'農曆'} ${birth.date}${birth.isLeapMonth?'（閏月）':''}`),el('span',times[birth.timeIndex]+'・'+birth.gender),el('span',birth.dayDivide==='forward'?'晚子進次日':'晚子留當日'),el('span',`命盤出生年 ${chart.birthYear}・年干 ${chart.birthStem}`),el('span',`命宮 ${chart.palaces.find(p=>p.name==='命宮').branch}・身宮 ${chart.palaces.find(p=>p.isBodyPalace).branch}`));g.append(c);if(focus)g.querySelector(`[data-branch="${focus}"]`)?.focus();renderDetail()}
function renderDetail(){const p=chart.palaces.find(p=>p.branch===selected),d=$('palace-detail');d.replaceChildren(el('h3',`${p.name} ${p.stem}${p.branch}｜宮位與四化`),el('p','三方四正：'+p.relations.four.join('、')));for(const e of chart.natalEdges.filter(e=>e.sourceBranch===p.branch||e.targetBranch===p.branch)){const n=el('p',`${e.layer==='birth'?'生年':'宮干 '+e.sourceBranch} 化${e.kind} ${e.starName} → ${e.targetBranch} ${e.targetPalace}`,'edges');n.dataset.edgeId=e.id;d.append(n)}if(p.borrow.applies)d.append(el('p','借星來源：'+p.borrow.sourceBranch+'；原星不移宮。','small'))}
function renderLayers(){const l=$('layers');l.replaceChildren();const q=timing.queries[0];for(const [k,label] of Object.entries(layerNames)){const p=timing.periods.find(p=>p.layer===k&&q.activePeriodKeys.includes(p.id));const u=q.unavailable.find(x=>x.layer===k);const b=el('button',p?`${label}・${p.center}`:`${label}・不可用`,'layer');b.type='button';b.dataset.layer=k;b.dataset.period=p?.id||'';b.disabled=!p;b.setAttribute('aria-pressed',String(p?.id===active));if(!p){b.title=reasonLabels[u?.reason]||'此時間層未提供';b.append(el('span',' '+(reasonLabels[u?.reason]||'此時間層未提供'),'small'));b.dataset.reason=u?.reason||''}else b.addEventListener('click',()=>{active=p.id;renderLayers();renderChart();l.querySelector(`[data-layer="${k}"]`)?.focus()});l.append(b)}const d=$('timing-detail');d.replaceChildren();const p=currentPeriod();if(p){d.append(el('h3',layerNames[p.layer]+'命盤'),el('p',`命宮地支：${p.center}・天干：${p.stem}`));if(p.layer==='yearly')d.append(el('p','流年神煞：'+timing.cycles.map(x=>`${x.branch} ${x.name}`).join('、'),'small'))}}

const EXP_TOPICS=[['life','個性命格'],['spouse','感情婚姻'],['career','事業工作'],['wealth','財富運勢'],['property','居住資產'],['friends','人際關係'],['travel','外地發展'],['overall','綜合人生']];
const rs=t=>{$('reading-status').textContent=t};
let expArticles=null;
function forgetReading(){expArticles=null;$('reading-result').replaceChildren();$('exp-download').disabled=true;rs('')}
for(const [id,title] of EXP_TOPICS)$('topic').append(new Option(title,id));
function renderExperiment(){const host=$('reading-result');host.replaceChildren();if(!expArticles)return;const a=expArticles.find(a=>a.id===$('topic').value);if(!a)return;const top=el('header',undefined,'reader-header');top.append(el('h3',a.title),el('p','僅本命・純程式實驗解讀','note'));host.append(top);const body=el('section',undefined,'reader-direct');for(const s of a.sections){const card=el('section',undefined,'reader-paragraph');card.append(el('h4',s.title));for(const p of s.text.split(/\n+/).filter(Boolean))card.append(el('p',p));body.append(card)}if(!a.sections.length)body.append(el('p','目前沒有可提供的合格正文。','note'));body.append(el('p',a.limit,'reading-limit'));host.append(body)}
function acceptExperiment(o){if(o.version!=='EXPERIMENT-1'||o.chart?.chartId!==chart.chartId||!Array.isArray(o.articles)||o.articles.length!==8||o.articles.some((a,i)=>a.id!==EXP_TOPICS[i][0]||a.title!==EXP_TOPICS[i][1]||!['reference','auxiliary','missing','summary','restricted'].includes(a.status)||typeof a.limit!=='string'||!Array.isArray(a.sections)||a.sections.some(s=>typeof s.title!=='string'||typeof s.text!=='string')))throw Error('INTERNAL');expArticles=o.articles;renderExperiment();$('exp-download').disabled=false;rs('八篇解讀已完成，請選擇題型閱讀。')}
$('topic').addEventListener('change',()=>{if(expArticles)renderExperiment()});
$('read-cancel').addEventListener('click',()=>{abort();forgetReading();rs('已停止等待回應；可手動重試。')});
$('reading-form').addEventListener('submit',e=>{e.preventDefault();if(ctrl||!chart||!birth)return;forgetReading();rs('正在生成解讀…');request('/api/experiment',birth,acceptExperiment,rs)});
$('exp-download').addEventListener('click',()=>{if(!expArticles)return;const text=expArticles.map(a=>[a.title,...a.sections.map(s=>s.title+'\n'+s.text),a.limit].join('\n\n')).join('\n\n====================\n\n');const u=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/plain;charset=utf-8'}));const a=el('a');a.href=u;a.download='紫微斗數八篇本命解讀.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)});
