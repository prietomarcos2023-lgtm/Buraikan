// MAREBLU TRADING JOURNAL v4.2 — CRT Edition
const LS_ACCOUNTS='mtj_accounts_v1',LS_DATA_PFX='mtj_data_',LS_CFG_PFX='mtj_cfg_',LS_DATA_LEGACY='mtj_data',LS_CFG_LEGACY='mtj_config';
let accounts=[],activeAccountId='default',viewMode='single',data={},config={capital:5000};
let curYear=new Date().getFullYear(),curMonth=new Date().getMonth(),curFilter='all';
const TODAY=new Date().toISOString().split('T')[0];
const LS_CALVIEW='mtj_calview_v1';
let calView='dollar';
function loadCalView(){try{calView=localStorage.getItem(LS_CALVIEW)||'dollar';}catch(e){calView='dollar';}}
function saveCalView(){try{localStorage.setItem(LS_CALVIEW,calView);}catch(e){}}
function setViewMode(mode){
  calView=mode;saveCalView();
  const bd=document.getElementById('vmDollar'),bp=document.getElementById('vmPercent');
  if(bd)bd.classList.toggle('active',mode==='dollar');
  if(bp)bp.classList.toggle('active',mode==='percent');
  renderCalendar();
}

// ══ CALIDAD DE SETUP — editable ══
const LS_SETUPQ='mtj_setup_quality_v1';
const SETUPQ_DEFAULT=[
  {cal:'B+',riesgo:'$50',target:'$75'},
  {cal:'A+',riesgo:'$60',target:'$100'},
  {cal:'A++',riesgo:'$60',target:'$150'}
];
let setupQuality=[];
function loadSetupQ(){
  let parsed=null;
  try{const r=localStorage.getItem(LS_SETUPQ);parsed=r?JSON.parse(r):null;}catch(e){parsed=null;}
  setupQuality=(parsed&&Array.isArray(parsed)&&parsed.length)?parsed:SETUPQ_DEFAULT.map(function(r){return Object.assign({},r);});
  if(!parsed)saveSetupQ();
}
function saveSetupQ(){try{localStorage.setItem(LS_SETUPQ,JSON.stringify(setupQuality));}catch(e){}}
function getSetupQTierClass(cal){
  const c=(cal||'').toUpperCase();
  if(c.indexOf('++')>=0)return'sp-cal-a2';
  if(c.charAt(0)==='A')return'sp-cal-a';
  if(c.charAt(0)==='B')return'sp-cal-b';
  return'sp-cal-b';
}
function renderSetupQTable(){
  let rows='';
  setupQuality.forEach(function(row){
    rows+='<tr><td class="'+getSetupQTierClass(row.cal)+'">'+esc(row.cal)+'</td><td class="sp-risk">'+esc(row.riesgo)+'</td><td class="sp-risk">'+esc(row.target)+'</td></tr>';
  });
  return '<div class="sp-block">'+
    '<div class="sp-label-row"><div class="sp-label">Calidad de Setup</div><button class="sp-edit-btn" onclick="openSetupQModal()" title="Editar tabla">&#9998;</button></div>'+
    '<table class="sp-table"><thead><tr><th>Calidad</th><th>Riesgo</th><th>Target</th></tr></thead><tbody>'+rows+'</tbody></table>'+
  '</div>';
}
function openSetupQModal(){renderSetupQList();document.getElementById('setupQModal').classList.add('open');}
function closeSetupQModal(){document.getElementById('setupQModal').classList.remove('open');}
function renderSetupQList(){
  const el=document.getElementById('setupQList');if(!el)return;
  el.innerHTML=setupQuality.map(function(row,i){
    return '<div style="display:flex;gap:6px;align-items:center">'+
      '<input type="text" class="form-input" style="width:64px" value="'+esc(row.cal)+'" id="sqCal_'+i+'" placeholder="A+">'+
      '<input type="text" class="form-input" style="width:80px" value="'+esc(row.riesgo)+'" id="sqRiesgo_'+i+'" placeholder="$60">'+
      '<input type="text" class="form-input" style="flex:1" value="'+esc(row.target)+'" id="sqTarget_'+i+'" placeholder="$100">'+
      '<button class="aviso-del" onclick="removeSetupQRow('+i+')" title="Eliminar">&#10005;</button>'+
    '</div>';
  }).join('');
}
function syncSetupQFromDOM(){
  setupQuality.forEach(function(row,i){
    const c=document.getElementById('sqCal_'+i),r=document.getElementById('sqRiesgo_'+i),t=document.getElementById('sqTarget_'+i);
    if(c)row.cal=c.value;
    if(r)row.riesgo=r.value;
    if(t)row.target=t.value;
  });
}
function addSetupQRow(){syncSetupQFromDOM();setupQuality.push({cal:'',riesgo:'',target:''});renderSetupQList();}
function removeSetupQRow(idx){syncSetupQFromDOM();setupQuality.splice(idx,1);renderSetupQList();}
function saveSetupQFromModal(){
  syncSetupQFromDOM();
  const rows=setupQuality.filter(function(row){return row.cal||row.riesgo||row.target;});
  setupQuality=rows.length?rows:SETUPQ_DEFAULT.map(function(r){return Object.assign({},r);});
  saveSetupQ();closeSetupQModal();renderStatusPanel();toast('Tabla de calidad actualizada');
}
let currentDayTrades=[],activeTradeTab=0,activeImgTradeIdx=0,activeImgSlotIdx=0;
// Orden de capturas v2: HTF/Bias, Rango H3/H4 a favor, Entry OB, Resultado.
// Los registros antiguos tienen 3 slots: preservamos entrada y resultado al insertar el nuevo slot.
const IMG_LABELS=['HTF / Bias','Rango H3/H4 a favor','Entry OB','Resultado'];
function normalizeTradeImages(t){
  const images=Array.isArray(t.images)?t.images:[];
  const notes=Array.isArray(t.imageNotas)?t.imageNotas:[];
  const isLegacy=images.length<4;
  return {...t,
    images:isLegacy?[images[0]||null,null,images[1]||null,images[2]||null]:[images[0]||null,images[1]||null,images[2]||null,images[3]||null],
    imageNotas:isLegacy?[notes[0]||'','',notes[1]||'',notes[2]||'']:[notes[0]||'',notes[1]||'',notes[2]||'',notes[3]||'']
  };
}
const EMPTY_TRADE=()=>({type:null,result:'',pair:'',session:'',executionType:'',setupType:'',setup:'',notas:'',images:[null,null,null,null],imageNotas:['','','',''],discipline:{},confluences:{},errorTag:'',lesson:'',htfDirection:'',rangeTF:'',entryModel:'',plannedRR:'',riskAmount:'',entryTime:'',exitTime:'',exitNextDay:false});
const SESSION_OPTIONS=['Asia','London Lunch','New York'];
function normalizeSessionValue(s){
  const v=String(s||'').trim();
  if(!v)return '';
  if(v==='Londres'||v==='London'||v==='London Lunch')return 'London Lunch';
  if(v==='NY'||v==='New York')return 'New York';
  if(v==='Overlap')return 'New York';
  return v;
}

function loadAccounts(){try{const r=localStorage.getItem(LS_ACCOUNTS);accounts=r?JSON.parse(r):[];}catch(e){accounts=[];}}
function saveAccounts(){localStorage.setItem(LS_ACCOUNTS,JSON.stringify(accounts));}
function getAccountDataKey(id){return LS_DATA_PFX+id;}
function getAccountConfigKey(id){return LS_CFG_PFX+id;}
function loadAccountData(id){try{const r=localStorage.getItem(getAccountDataKey(id));return r?JSON.parse(r):{}}catch(e){return{};}}
function loadAccountConfig(id){try{const r=localStorage.getItem(getAccountConfigKey(id));return r?JSON.parse(r):{capital:5000};}catch(e){return{capital:5000};}}
function saveAccountData(id,d){localStorage.setItem(getAccountDataKey(id),JSON.stringify(d));}
function saveAccountConfig(id,c){localStorage.setItem(getAccountConfigKey(id),JSON.stringify(c));}

function migrateToMultiAccount(){
  const legacyData=localStorage.getItem(LS_DATA_LEGACY);
  const legacyCfg=localStorage.getItem(LS_CFG_LEGACY);
  const alreadyMigrated=accounts.some(a=>a.id==='default');
  if(legacyData&&!alreadyMigrated){
    const def={id:'default',broker:'Personal',tipo:'personal',fase:'n/a',balanceInicial:5000,maxDrawdown:10,target:10,label:'Cuenta Principal',estado:'activa',createdAt:new Date().toISOString()};
    accounts.unshift(def);saveAccounts();
    localStorage.setItem(getAccountDataKey('default'),legacyData);
    if(legacyCfg){const cfg=JSON.parse(legacyCfg);def.balanceInicial=cfg.capital||5000;saveAccounts();localStorage.setItem(getAccountConfigKey('default'),legacyCfg);}
    try{const d=JSON.parse(legacyData);Object.keys(d).forEach(k=>{if(!d[k].accountId)d[k].accountId='default';});localStorage.setItem(getAccountDataKey('default'),JSON.stringify(d));}catch(e){}
  }
  if(accounts.length===0){accounts.push({id:'default',broker:'Personal',tipo:'personal',fase:'n/a',balanceInicial:5000,maxDrawdown:10,target:10,label:'Cuenta Principal',estado:'activa',createdAt:new Date().toISOString()});saveAccounts();}
}

function switchAccount(id){
  activeAccountId=id;viewMode='single';
  data=loadAccountData(id);config=loadAccountConfig(id);
  const acct=accounts.find(a=>a.id===id);
  if(acct)config.capital=config.capital||acct.balanceInicial||5000;
  migrateAllData();renderAccountBar();renderCalendar();renderSideAcctInfo();renderRiskCard();renderStatusPanel();


}

function switchToGlobal(){viewMode='global';renderAccountBar();renderCalendarGlobal();renderSideAcctInfo();renderRiskCard();renderStatusPanel();}

function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/'/g,'&#39;');}

function renderAccountBar(){
  const pills=document.getElementById('acctPills');if(!pills)return;
  const activeAccts=accounts.filter(a=>a.estado==='activa');
  pills.innerHTML=activeAccts.map(a=>{
    const isActive=viewMode==='single'&&activeAccountId===a.id;
    const dotClass=a.tipo==='funded'?'acct-pill-funded':a.tipo==='challenge'?'acct-pill-challenge':'acct-pill-personal';
    const label=a.label||((a.broker||'')+(a.fase!=='n/a'?' '+a.fase:'')).trim();
    return '<button class="acct-pill'+(isActive?' active':'')+'" onclick="switchAccount(\''+a.id+'\')"><span class="acct-pill-dot '+dotClass+'"></span>'+esc(label)+'<span style="font-size:9px;opacity:0.4;cursor:pointer;margin-left:2px" onclick="event.stopPropagation();openAcctModal(\''+a.id+'\')">&#9998;</span></button>';
  }).join('');
}

function renderSideAcctInfo(){
  const el=document.getElementById('sideAcctInfo');if(!el)return;
  if(viewMode==='global'){el.innerHTML='<div class="s-label">Cuenta</div><div class="acct-info-card"><div class="acct-info-broker">&#8862; VISTA GLOBAL</div></div>';return;}
  const acct=accounts.find(a=>a.id===activeAccountId);if(!acct)return;
  const cap0=acct.balanceInicial||5000;
  const pnl=Object.values(data).filter(e=>e&&e.totalResult!==undefined).reduce((s,e)=>s+Number(e.totalResult||0),0);
  const balActual=cap0+pnl,dd=(pnl/cap0)*100,maxDD=acct.maxDrawdown||10;
  const ddUsed=Math.max(0,-dd),ddPct=Math.min(100,(ddUsed/maxDD)*100);
  const tgt=acct.target||10,progPct=Math.min(100,Math.max(0,(dd/tgt)*100));
  const label=acct.label||((acct.broker||'')+(acct.fase!=='n/a'?' '+acct.fase:'')).trim();
  const tipoLabel=acct.tipo==='funded'?'FUNDED':acct.tipo==='challenge'?'CHALLENGE':'PERSONAL';
  el.innerHTML='<div class="s-label">Cuenta activa</div><div class="acct-info-card"><div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:2px"><div class="acct-info-broker">'+esc(label)+'</div><span style="font-size:8px;padding:2px 6px;border-radius:20px;background:var(--gold-bg);color:var(--gold);font-weight:700;letter-spacing:1px">'+tipoLabel+'</span></div><div class="acct-info-row"><span class="acct-info-key">Balance inicial</span><span class="acct-info-val">$'+cap0.toLocaleString()+'</span></div><div class="acct-info-row"><span class="acct-info-key">Balance actual</span><span class="acct-info-val" style="color:'+(pnl>=0?'var(--win)':'var(--loss)')+'">$'+balActual.toFixed(2)+'</span></div><div class="acct-info-row"><span class="acct-info-key">P&amp;L</span><span class="acct-info-val" style="color:'+(pnl>=0?'var(--win)':'var(--loss)')+'">$'+pnl.toFixed(2)+' ('+dd.toFixed(2)+'%)</span></div><div class="acct-info-row"><span class="acct-info-key">Progreso target</span><span class="acct-info-val">'+dd.toFixed(2)+'% / '+tgt+'%</span></div><div class="acct-prog-bg" style="margin-top:8px"><div class="acct-prog-fill" style="width:'+progPct+'%;background:'+(progPct>=100?'var(--win)':'var(--gold)')+'"></div></div><div style="margin-top:7px"><div style="display:flex;justify-content:space-between;font-size:8px;color:var(--muted);margin-bottom:4px"><span>Drawdown usado</span><span style="color:'+(ddPct>70?'var(--loss)':'var(--text2)')+'">'+ddUsed.toFixed(2)+'% / '+maxDD+'%</span></div><div class="dd-track"><div class="dd-fill" style="width:'+ddPct+'%;background:'+(ddPct>70?'var(--loss)':ddPct>40?'var(--gold)':'var(--text2)')+'"></div></div></div></div>';
}

function calcularRiesgoCuenta(acct){
  const cap0=acct.balanceInicial||5000;
  const d=loadAccountData(acct.id);
  const pnl=Object.values(d).filter(e=>e&&e.totalResult!==undefined).reduce((s,e)=>s+Number(e.totalResult||0),0);
  const ddPct=(pnl/cap0)*100;
  let modo,riskPct,rrMin,mensaje,cssClass;
  if(ddPct<-3){modo='DEFENSIVO';riskPct=0.5;rrMin='1:2';cssClass='risk-defensivo';mensaje='Protege el capital. Sin operar por FOMO.';}
  else if(ddPct<=1){modo='NEUTRO';riskPct=0.75;rrMin='1:1.5';cssClass='risk-neutro';mensaje='Opera con disciplina. Sigue tu plan.';}
  else{modo='AGRESIVO CONTROLADO';riskPct=1.0;rrMin='1:1.5';cssClass='risk-agresivo';mensaje='Estas en ganancia. Sin salirte del plan.';}
  return{modo,riskPct,rrMin,mensaje,cssClass,riskDollar:(cap0*riskPct/100),ddPct,pnl};
}

function renderRiskCard(){
  const el=document.getElementById('riskCard');if(!el)return;
  if(viewMode==='global'){el.innerHTML='<div class="risk-card risk-neutro"><div class="risk-mode">VISTA GLOBAL</div><div class="risk-dollar">Selecciona una cuenta para ver el motor de riesgo.</div></div>';return;}
  const acct=accounts.find(a=>a.id===activeAccountId);if(!acct)return;
  const r=calcularRiesgoCuenta(acct);
  el.innerHTML='<div class="risk-card '+r.cssClass+'"><div class="risk-mode">'+r.modo+'</div><div class="risk-pct">'+r.riskPct+'%</div><div class="risk-dollar">$'+r.riskDollar.toFixed(2)+' por trade</div><div class="risk-rr">RR minimo: <span class="risk-rr-val">'+r.rrMin+'</span></div><div class="risk-msg">'+r.mensaje+'</div><div class="dd-bar-wrap"><div class="dd-label"><span>Drawdown vs balance</span><span>'+(r.ddPct>=0?'+':'')+r.ddPct.toFixed(2)+'%</span></div><div class="dd-track"><div class="dd-fill" style="width:'+Math.min(Math.max(-r.ddPct,0),100)+'%;background:'+(r.ddPct<-3?'var(--loss)':r.ddPct<0?'var(--gold)':'var(--win)')+'"></div></div></div></div>';
}

// ══════════════════════════════════════════════
// STATUS PANEL — estado challenge/funded + objetivo + tabla calidad
// (panel lateral vertical junto al calendario)
// ══════════════════════════════════════════════
function renderStatusPanel(){
  const el=document.getElementById('statusPanel');if(!el)return;

  const tableHtml=renderSetupQTable();

  if(viewMode==='global'){
    el.innerHTML='<div class="sp-block"><div class="sp-status-row"><span class="sp-dot personal"></span><span class="sp-status-label personal">Vista Global</span></div></div>'+tableHtml;
    return;
  }

  const acct=accounts.find(function(a){return a.id===activeAccountId;});
  if(!acct){el.innerHTML=tableHtml;return;}

  const cap0=acct.balanceInicial||5000;
  const pnl=Object.values(data).filter(function(e){return e&&e.totalResult!==undefined;}).reduce(function(s,e){return s+Number(e.totalResult||0);},0);
  const balActual=cap0+pnl;
  const m=calcMonthStats();
  const monthGain=m.monthPnl;
  const monthPct=m.monthPct;

  const tipo=acct.tipo||'challenge';
  const fase=acct.fase||'fase1';

  let statusHtml='',bodyHtml='';

  if(tipo==='funded'){
    statusHtml='<div class="sp-status-row"><span class="sp-dot funded"></span><span class="sp-status-label funded">Estado Funded</span></div>';
    bodyHtml='<div class="sp-block">'+
      '<div class="sp-label">Cuenta Funded</div>'+
      '<div class="sp-row"><span class="sp-row-key">Capital</span><span class="sp-row-val">$'+cap0.toLocaleString()+'</span></div>'+
      '<div class="sp-row"><span class="sp-row-key">Actualmente en</span><span class="sp-row-val" style="color:'+(balActual>=cap0?'var(--win)':'var(--loss)')+'">$'+balActual.toFixed(2)+'</span></div>'+
      '<div class="sp-row"><span class="sp-row-key">Progreso este mes</span><span class="sp-row-val" style="color:'+(monthPct>=0?'var(--win)':'var(--loss)')+'">'+(monthPct>=0?'+':'')+monthPct.toFixed(2)+'%</span></div>'+
      '<div class="sp-gain-box"><div class="sp-gain-lbl">Conseguido en el mes</div><div class="sp-gain-val" style="color:'+(monthGain>=0?'var(--win)':'var(--loss)')+'">'+fmt$(monthGain)+'</div></div>'+
    '</div>';
  }else{
    const faseLbl=fase==='fase2'?'Fase 2':(fase==='funded'?'Funded':'Fase 1');
    const isPersonal=tipo==='personal';
    const label=isPersonal?'Cuenta Personal':('Challenge '+faseLbl);
    const dotClass=isPersonal?'personal':'challenge';
    statusHtml='<div class="sp-status-row"><span class="sp-dot '+dotClass+'"></span><span class="sp-status-label '+dotClass+'">Estado '+label+'</span></div>';

    const targetPct=acct.target||10;
    const targetDollar=cap0*(1+targetPct/100);
    const progRange=targetDollar-cap0;
    const reached=balActual>=targetDollar;
    const remaining=Math.abs(targetDollar-balActual);
    const progPct=progRange>0?Math.max(0,Math.min(100,((balActual-cap0)/progRange)*100)):0;

    bodyHtml='<div class="sp-block">'+
      '<div class="sp-label">Target Objetivo</div>'+
      '<div class="sp-row"><span class="sp-row-key">Objetivo</span><span class="sp-row-val">+'+targetPct+'% &middot; $'+targetDollar.toFixed(0)+'</span></div>'+
      '<div class="sp-row"><span class="sp-row-key">Actualmente en</span><span class="sp-row-val" style="color:'+(balActual>=cap0?'var(--win)':'var(--loss)')+'">$'+balActual.toFixed(2)+'</span></div>'+
      '<div class="sp-row"><span class="sp-row-key">'+(reached?'Superado por':'Objetivo')+'</span><span class="sp-row-val" style="color:'+(reached?'var(--win)':'var(--text)')+'">'+(reached?'+':'')+'$'+remaining.toFixed(2)+'</span></div>'+
      '<div class="sp-progress-wrap"><div class="sp-progress-top"><span>Progreso</span><span>'+progPct.toFixed(0)+'%</span></div><div class="sp-progress-track"><div class="sp-progress-fill" style="width:'+progPct+'%;background:'+(reached?'var(--win)':'var(--gold)')+'"></div></div></div>'+
      '<div class="sp-gain-box"><div class="sp-gain-lbl">Conseguido en el mes</div><div class="sp-gain-val" style="color:'+(monthGain>=0?'var(--win)':'var(--loss)')+'">'+fmt$(monthGain)+'</div></div>'+
    '</div>';
  }

  el.innerHTML='<div class="sp-block">'+statusHtml+'</div>'+bodyHtml+tableHtml;
}

function key(y,m,d){return y+'-'+String(m+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');}
function fmt$(n){const v=Number(n);return(v>=0?'+$':'-$')+Math.abs(v).toFixed(2);}
function fmtP(n){const v=Number(n);return(v>=0?'+':'')+v.toFixed(2)+'%';}
function toast(msg){const t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2500);}

function migrateEntry(e){
  if(!e)return null;
  if(e.trades&&Array.isArray(e.trades)){
    e.trades=e.trades.map(normalizeTradeImages);
    return e;
  }
  const m={...e};
  if(m.ganado!==undefined&&m.result===undefined){m.result=m.ganado?Math.abs(Number(m.pnl||0)):-Math.abs(Number(m.pnl||0));m.type=m.ganado?'TP':'SL';m.pair=m.par||m.pair||'';m.session=m.sesion||m.session||'';}
  if(m.img&&!m.images)m.images=[m.img];
  const t1={type:m.type||null,result:m.result!==undefined?String(m.result):'',pair:m.pair||'',session:normalizeSessionValue(m.session)||'',executionType:m.executionType||'',setupType:m.setupType||'',setup:m.setup||'',notas:m.notas||'',images:m.images||[],imageNotas:m.imageNotas||[]};
  const normalizedT1=normalizeTradeImages(t1);
  const totalResult=t1.result!==''?parseFloat(t1.result):0;
  return{trades:[normalizedT1],totalResult,weekday:m.weekday||'',accountId:m.accountId||activeAccountId,result:totalResult,type:t1.type,pair:t1.pair,session:t1.session};
}

function migrateAllData(){
  let changed=false;
  Object.keys(data).forEach(k=>{
    if(!data[k])return;
    if(!Array.isArray(data[k].trades)){
      data[k]=migrateEntry(data[k]);changed=true;
    }else if(data[k].trades.some(t=>!Array.isArray(t.images)||t.images.length<4)){
      data[k]=migrateEntry(data[k]);changed=true;
    }
  });
  if(changed)saveAccountData(activeAccountId,data);
}

function getDayTotalResult(e){if(!e)return null;if(e.totalResult!==undefined)return e.totalResult;if(e.result!==undefined&&e.result!=='')return Number(e.result);return null;}
function getDayActiveTrades(e){if(!e)return[];if(Array.isArray(e.trades))return e.trades.filter(t=>t.result!==''&&t.result!==undefined&&t.result!==null);return[];}
function getMonthEntries(y,m){const prefix=y+'-'+String(m+1).padStart(2,'0')+'-';return Object.entries(data).filter(([k])=>k.startsWith(prefix)).map(([k,v])=>({...migrateEntry(v),_key:k}));}
function getAllEntries(){return Object.entries(data).map(([k,v])=>({...migrateEntry(v),_key:k}));}

function getAllIndividualTrades(){
  const result=[];
  Object.entries(data).forEach(([k,v])=>{
    const entry=migrateEntry(v);if(!entry)return;
    (entry.trades||[]).forEach((t,i)=>{if(t.result!==''&&t.result!==undefined)result.push({...t,session:normalizeSessionValue(t.session),_dayKey:k,_tradeIndex:i,weekday:entry.weekday||'',result:parseFloat(t.result)||0});});
  });
  return result;
}

function calcStats(){
  const cap0=config.capital||5000;
  const entries=Object.values(data).map(migrateEntry).filter(Boolean);
  const tradedDays=entries.filter(e=>getDayTotalResult(e)!==null);
  const totalPnl=tradedDays.reduce((s,e)=>s+(getDayTotalResult(e)||0),0);
  const allTrades=getAllIndividualTrades();
  const wins=allTrades.filter(t=>t.result>0),losses=allTrades.filter(t=>t.result<0);
  const winRate=allTrades.length?(wins.length/allTrades.length*100):0;
  const monthEntries=getMonthEntries(curYear,curMonth);
  const monthTraded=monthEntries.filter(e=>getDayTotalResult(e)!==null);
  const monthPnl=monthTraded.reduce((s,e)=>s+(getDayTotalResult(e)||0),0);
  const monthPct=cap0?(monthPnl/cap0*100):0;
  const now=new Date();
  const sow=new Date(now);sow.setDate(now.getDate()-((now.getDay()+6)%7));
  const weekKeys=[];for(let i=0;i<7;i++){const d=new Date(sow);d.setDate(d.getDate()+i);weekKeys.push(d.toISOString().split('T')[0]);}
  const weekPnl=weekKeys.reduce((s,k)=>{const e=data[k]?migrateEntry(data[k]):null;return s+(getDayTotalResult(e)||0);},0);
  const weekPct=cap0?(weekPnl/cap0*100):0;
  const todayEntry=data[TODAY]?migrateEntry(data[TODAY]):null;
  const todayPnl=getDayTotalResult(todayEntry)||0,todayPct=cap0?(todayPnl/cap0*100):0;
  const sortedDays=Object.keys(data).sort();
  let streak=0,streakType=null;
  for(let i=sortedDays.length-1;i>=0;i--){const e=migrateEntry(data[sortedDays[i]]);const r=getDayTotalResult(e);if(r===null)break;if(i===sortedDays.length-1)streakType=r>=0?'win':'loss';if((streakType==='win'&&r>=0)||(streakType==='loss'&&r<0))streak++;else break;}
  let best=null,worst=null;
  monthTraded.forEach(e=>{const r=getDayTotalResult(e);if(r===null)return;if(best===null||r>best)best=r;if(worst===null||r<worst)worst=r;});
  const greenDays=monthTraded.filter(e=>(getDayTotalResult(e)||0)>0).length;
  const redDays=monthTraded.filter(e=>(getDayTotalResult(e)||0)<0).length;
  const grossWin=wins.reduce((s,t)=>s+t.result,0);
  const grossLoss=Math.abs(losses.reduce((s,t)=>s+t.result,0));
  const profitFactor=grossLoss>0?(grossWin/grossLoss):(grossWin>0?Infinity:0);
  const avgWin=wins.length?grossWin/wins.length:0;
  const avgLoss=losses.length?grossLoss/losses.length:0;
  const lossRate=allTrades.length?(losses.length/allTrades.length*100):0;
  const expectancy=allTrades.length?((winRate/100*avgWin)-(lossRate/100*avgLoss)):0;
  let peak=0,cum=0,maxDD=0;
  sortedDays.forEach(k=>{const e=migrateEntry(data[k]);const r=getDayTotalResult(e);if(r===null)return;cum+=r;if(cum>peak)peak=cum;const dd=peak-cum;if(dd>maxDD)maxDD=dd;});
  return{cap0,totalPnl,wins,losses,totalTrades:allTrades.length,winRate,monthPnl,monthPct,weekPct,todayPct,streak,streakType,best,worst,greenDays,redDays,monthTraded,profitFactor,expectancy,maxDD,avgWin,avgLoss};
}


function calcMonthStats(){
  const cap0=config.capital||5000;
  const monthEntries=getMonthEntries(curYear,curMonth);
  const monthTraded=monthEntries.filter(e=>getDayTotalResult(e)!==null);
  const monthPnl=monthTraded.reduce((s,e)=>s+(getDayTotalResult(e)||0),0);
  const monthPct=cap0?(monthPnl/cap0*100):0;
  // Individual trades this month
  const prefix=curYear+'-'+String(curMonth+1).padStart(2,'0')+'-';
  const monthTrades=[];
  Object.entries(data).filter(([k])=>k.startsWith(prefix)).forEach(([k,v])=>{
    const entry=migrateEntry(v);if(!entry)return;
    (entry.trades||[]).forEach(t=>{if(t.result!==''&&t.result!==undefined)monthTrades.push({...t,result:parseFloat(t.result)||0});});
  });
  const wins=monthTrades.filter(t=>t.result>0);
  const losses=monthTrades.filter(t=>t.result<0);
  const winRate=monthTrades.length?(wins.length/monthTrades.length*100):0;
  const grossWin=wins.reduce((s,t)=>s+t.result,0);
  const grossLoss=Math.abs(losses.reduce((s,t)=>s+t.result,0));
  const profitFactor=grossLoss>0?(grossWin/grossLoss):(grossWin>0?Infinity:0);
  const avgWin=wins.length?grossWin/wins.length:0;
  const avgLoss=losses.length?grossLoss/losses.length:0;
  const lossRate=monthTrades.length?(losses.length/monthTrades.length*100):0;
  const expectancy=monthTrades.length?((winRate/100*avgWin)-(lossRate/100*avgLoss)):0;
  let best=null,worst=null;
  monthTraded.forEach(e=>{const r=getDayTotalResult(e);if(r===null)return;if(best===null||r>best)best=r;if(worst===null||r<worst)worst=r;});
  const greenDays=monthTraded.filter(e=>(getDayTotalResult(e)||0)>0).length;
  const redDays=monthTraded.filter(e=>(getDayTotalResult(e)||0)<0).length;
  // Max DD this month only
  let peak=0,cum=0,maxDD=0;
  const sortedMonthDays=Object.keys(data).filter(k=>k.startsWith(prefix)).sort();
  sortedMonthDays.forEach(k=>{const e=migrateEntry(data[k]);const r=getDayTotalResult(e);if(r===null)return;cum+=r;if(cum>peak)peak=cum;const dd=peak-cum;if(dd>maxDD)maxDD=dd;});
  return{wins,losses,totalTrades:monthTrades.length,winRate,profitFactor,expectancy,best,worst,greenDays,redDays,maxDD,monthPnl,monthPct};
}

function updateSidebar(){
  if(viewMode==='global')return;
  const s=calcStats();       // all-time: balance, streaks, diario/semanal/mensual
  const m=calcMonthStats();  // este mes: win rate, trades, PF, expectancy, best/worst
  // Balance (all-time)
  document.getElementById('sCapital').textContent='$'+(s.cap0+s.totalPnl).toFixed(2);
  document.getElementById('headerCapital').textContent='$'+(s.cap0+s.totalPnl).toFixed(2);
  const chg=document.getElementById('sCapitalChange');chg.textContent=fmt$(s.totalPnl);chg.className='capital-change '+(s.totalPnl>=0?'val-win':'val-loss');
  const pnlEl=document.getElementById('sPnl');pnlEl.textContent=fmt$(m.monthPnl);pnlEl.className='stat-row-val '+(m.monthPnl>=0?'val-win':'val-loss');
  document.getElementById('sDiario').textContent=fmtP(s.todayPct);document.getElementById('sDiario').className='stat-row-val '+(s.todayPct>=0?'val-win':'val-loss');
  document.getElementById('sSemanal').textContent=fmtP(s.weekPct);document.getElementById('sSemanal').className='stat-row-val '+(s.weekPct>=0?'val-win':'val-loss');
  document.getElementById('sMensual').textContent=fmtP(m.monthPct);document.getElementById('sMensual').className='stat-row-val '+(m.monthPct>=0?'val-win':'val-loss');
  // Win Rate — solo este mes
  const wr=m.winRate;
  document.getElementById('sWinRate').textContent=wr.toFixed(0)+'%';
  document.getElementById('sWinBar').style.width=wr+'%';
  document.getElementById('sWins').textContent=m.wins.length;
  document.getElementById('sLosses').textContent=m.losses.length;
  document.getElementById('sTotalTrades').textContent=m.totalTrades+' trades este mes';
  // Racha (all-time sigue siendo racha actual)
  const si=document.getElementById('streakIcon'),sv=document.getElementById('streakVal'),sl=document.getElementById('streakLbl');
  if(s.streak>0){si.textContent=s.streakType==='win'?'🔥':'🐢';sv.textContent=s.streak;sv.className='streak-val '+(s.streakType==='win'?'val-win':'val-loss');sl.textContent=s.streakType==='win'?'dias ganadores':'dias perdedores';}
  else{si.textContent='--';sv.textContent='0';sv.className='streak-val';sl.textContent='Sin operaciones';}
  // Extremos — solo este mes
  document.getElementById('sBest').textContent=m.best!==null?fmt$(m.best):'--';
  document.getElementById('sWorst').textContent=m.worst!==null?fmt$(m.worst):'--';
  document.getElementById('sGreenDays').textContent=m.greenDays;
  document.getElementById('sRedDays').textContent=m.redDays;
  // Performance — solo este mes
  const pfEl=document.getElementById('sProfitFactor');
  if(pfEl){pfEl.textContent=m.profitFactor===Infinity?'∞':m.profitFactor.toFixed(2);pfEl.className='stat-row-val '+(m.profitFactor>=1?'val-win':'val-loss');}
  const expEl=document.getElementById('sExpectancy');
  if(expEl){expEl.textContent=fmt$(m.expectancy);expEl.className='stat-row-val '+(m.expectancy>=0?'val-win':'val-loss');}
  const ddEl=document.getElementById('sMaxDD');
  if(ddEl){ddEl.textContent='-$'+m.maxDD.toFixed(2);ddEl.className='stat-row-val '+(m.maxDD>0?'val-loss':'');}
  drawConsistency();drawEquityChart();
}

function drawConsistency(){
  const now=new Date();const sow=new Date(now);sow.setDate(now.getDate()-((now.getDay()+6)%7));
  let html='';
  for(let i=0;i<7;i++){const d=new Date(sow);d.setDate(d.getDate()+i);const k=d.toISOString().split('T')[0];const e=data[k]?migrateEntry(data[k]):null;const r=getDayTotalResult(e);let color='var(--border2)';if(r!==null)color=r>=0?'rgba(53,212,154,0.5)':'rgba(255,92,112,0.5)';html+='<div class="cons-dot" title="'+k+'" style="background:'+color+'"></div>';}
  document.getElementById('consistencyDots').innerHTML=html;
}

function drawEquityChart(){
  const canvas=document.getElementById('equityChart');if(!canvas)return;
  const ctx=canvas.getContext('2d');const dpr=window.devicePixelRatio||1;
  canvas.width=canvas.offsetWidth*dpr;canvas.height=canvas.offsetHeight*dpr;ctx.scale(dpr,dpr);
  const W=canvas.offsetWidth,H=canvas.offsetHeight;ctx.clearRect(0,0,W,H);
  const sorted=Object.keys(data).sort();let cumPnl=0;const points=[{pnl:0}];
  sorted.forEach(k=>{const e=data[k]?migrateEntry(data[k]):null;const r=getDayTotalResult(e);if(r!==null){cumPnl+=r;points.push({pnl:cumPnl});}});
  if(points.length<2){ctx.fillStyle='rgba(139,146,176,0.4)';ctx.font='10px Syne';ctx.textAlign='center';ctx.fillText('Sin datos',W/2,H/2);return;}
  const vals=points.map(p=>p.pnl);const minV=Math.min(...vals),maxV=Math.max(...vals);const range=maxV-minV||1;
  const pad={t:4,b:4,l:4,r:4};const plotW=W-pad.l-pad.r,plotH=H-pad.t-pad.b;
  const toX=i=>pad.l+(i/(points.length-1))*plotW;const toY=v=>pad.t+plotH-((v-minV)/range)*plotH;
  const isUp=points[points.length-1].pnl>=0;
  const grad=ctx.createLinearGradient(0,pad.t,0,H);
  grad.addColorStop(0,isUp?'rgba(53,212,154,0.22)':'rgba(255,92,112,0.22)');grad.addColorStop(1,'rgba(0,0,0,0)');
  ctx.beginPath();ctx.moveTo(toX(0),toY(points[0].pnl));for(let i=1;i<points.length;i++)ctx.lineTo(toX(i),toY(points[i].pnl));
  ctx.lineTo(toX(points.length-1),H);ctx.lineTo(toX(0),H);ctx.closePath();ctx.fillStyle=grad;ctx.fill();
  ctx.beginPath();ctx.moveTo(toX(0),toY(points[0].pnl));for(let i=1;i<points.length;i++)ctx.lineTo(toX(i),toY(points[i].pnl));
  ctx.strokeStyle=isUp?'rgba(53,212,154,0.8)':'rgba(255,92,112,0.8)';ctx.lineWidth=1.5;ctx.stroke();
}

function renderCalendarGlobal(){
  const meses=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  document.getElementById('monthTitle').textContent=meses[curMonth]+' '+curYear+' -- Vista Global';
  document.getElementById('monthSub').textContent='Todas las cuentas combinadas';
  const daysInMonth=new Date(curYear,curMonth+1,0).getDate();
  let html='';let leadingDone=false;
  for(let d=1;d<=daysInMonth;d++){
    const wd=new Date(curYear,curMonth,d).getDay(); // 0=domingo..6=sabado
    if(wd===0)continue; // domingo: sin celda, mercado cerrado
    if(!leadingDone){for(let i=0;i<wd-1;i++)html+='<div></div>';leadingDone=true;}
    const k=key(curYear,curMonth,d);let totalPnl=0,hasAny=false;
    accounts.filter(a=>a.estado==='activa').forEach(a=>{const d2=loadAccountData(a.id);const e=d2[k]?migrateEntry(d2[k]):null;const r=getDayTotalResult(e);if(r!==null){totalPnl+=r;hasAny=true;}});
    const isToday=k===TODAY;let cls='day-cell';if(isToday)cls+=' today';if(hasAny&&totalPnl>0)cls+=' win-day';if(hasAny&&totalPnl<0)cls+=' loss-day';
    html+='<div class="'+cls+'"><div class="day-num">'+d+'</div>'+(hasAny?'<div class="day-result '+(totalPnl>=0?'pos':'neg')+'">'+fmt$(totalPnl)+'</div>':'')+'</div>';
  }
  document.getElementById('calendar').innerHTML=html;
}

function renderCalendar(){
  if(viewMode==='global'){renderCalendarGlobal();return;}
  const meses=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const daysInMonth=new Date(curYear,curMonth+1,0).getDate();
  const monthEntries=getMonthEntries(curYear,curMonth);const traded=monthEntries.filter(e=>getDayTotalResult(e)!==null);
  document.getElementById('monthTitle').textContent=meses[curMonth]+' '+curYear;
  let totalMonthTrades=0;traded.forEach(e=>{totalMonthTrades+=(e.trades||[]).filter(t=>t.result!=='').length;});
  document.getElementById('monthSub').textContent=totalMonthTrades+' trade'+(totalMonthTrades!==1?'s':'')+' registrado'+(totalMonthTrades!==1?'s':'');
  const winDaysCount=traded.filter(e=>(getDayTotalResult(e)||0)>0).length;
  const lossDaysCount=traded.filter(e=>(getDayTotalResult(e)||0)<0).length;
  const fbAllC=document.getElementById('fbAllCount');if(fbAllC)fbAllC.textContent=traded.length;
  const fbWinC=document.getElementById('fbWinCount');if(fbWinC)fbWinC.textContent=winDaysCount;
  const fbLossC=document.getElementById('fbLossCount');if(fbLossC)fbLossC.textContent=lossDaysCount;
  let best=null,worst=null;
  monthEntries.forEach(e=>{const r=getDayTotalResult(e);if(r===null)return;if(best===null||r>best)best=r;if(worst===null||r<worst)worst=r;});
  let html='';let leadingDone=false;
  for(let d=1;d<=daysInMonth;d++){
    const wd=new Date(curYear,curMonth,d).getDay(); // 0=domingo..6=sabado
    if(wd===0)continue; // domingo: sin celda, mercado cerrado
    if(!leadingDone){for(let i=0;i<wd-1;i++)html+='<div></div>';leadingDone=true;}
    const k=key(curYear,curMonth,d);const e=data[k]?migrateEntry(data[k]):null;
    const isToday=k===TODAY;const r=getDayTotalResult(e);const hasData=r!==null;
    const isWin=hasData&&r>0,isLoss=hasData&&r<0,isBE=hasData&&r===0;
    let filteredOut=false;if(curFilter==='win'&&!isWin)filteredOut=true;if(curFilter==='loss'&&!isLoss)filteredOut=true;
    let classes='day-cell';if(isToday)classes+=' today';if(isWin)classes+=' win-day';if(isLoss)classes+=' loss-day';if(isBE)classes+=' be-day';
    if(filteredOut)classes+=' filtered-out';if(hasData&&r===best&&best>0)classes+=' best-day';if(hasData&&r===worst&&worst<0)classes+=' worst-day';
    const activeTrades=getDayActiveTrades(e);
    const tradeCountHtml=activeTrades.length>1?'<div style="font-size:10px;color:#fff;font-weight:700;font-family:var(--mono)">'+activeTrades.length+' trades</div>':'';
    const pairs=[...new Set(activeTrades.map(t=>t.pair).filter(Boolean))];
    const pairHtml=pairs.length?'<div style="font-size:12px;color:#fff;font-weight:700;margin-top:2px;font-family:var(--mono);letter-spacing:0.3px">'+pairs.join(' · ')+'</div>':'';
    let badgeHtml='';
    if(activeTrades.length){const types=activeTrades.map(t=>t.type).filter(Boolean);const hasTP=types.includes('TP'),hasSL=types.includes('SL'),hasBE=types.includes('BE');if(hasTP&&hasSL)badgeHtml='<div class="day-badge badge-mixed">+-</div>';else if(hasTP)badgeHtml='<div class="day-badge badge-tp">TP</div>';else if(hasSL)badgeHtml='<div class="day-badge badge-sl">SL</div>';else if(hasBE)badgeHtml='<div class="day-badge badge-be">BE</div>';}
    const cap0=config.capital||5000;
    const displayVal=hasData?(calView==='percent'?fmtP((r/cap0)*100):fmt$(r)):'';
    const resultHtml=hasData?'<div class="day-result '+(isWin?'pos':isLoss?'neg':'be')+'" style="font-size:14px;font-weight:700;white-space:nowrap;text-align:center;line-height:1.15;">'+displayVal+'</div>':'';
    const centerWrap=(resultHtml||tradeCountHtml||pairHtml)?'<div class="day-cell-center">'+resultHtml+tradeCountHtml+pairHtml+'</div>':'';
    html+='<div class="'+classes+'" onclick="openDayModal(\''+k+'\')">'+badgeHtml+'<div class="day-num">'+d+'</div>'+centerWrap+(hasData?'<div style="position:absolute;inset:0;background:'+(isWin?'rgba(56,217,182,0.07)':isLoss?'rgba(255,48,48,0.06)':'rgba(150,155,165,0.05)')+';pointer-events:none;border-radius:inherit"></div>':'')+'</div>';
  }
  document.getElementById('calendar').innerHTML=html;
  updateSidebar();renderSideAcctInfo();renderRiskCard();renderStatusPanel();
}

function setFilter(f){
  curFilter=f;
  ['All','Win','Loss'].forEach(x=>{document.getElementById('fb'+x).className='filter-btn';});
  if(f==='all')document.getElementById('fbAll').className='filter-btn active-all';
  if(f==='win')document.getElementById('fbWin').className='filter-btn active-win';
  if(f==='loss')document.getElementById('fbLoss').className='filter-btn active-loss';
  renderCalendar();
}

function changeMonth(dir){curMonth+=dir;if(curMonth>11){curMonth=0;curYear++;}if(curMonth<0){curMonth=11;curYear--;}renderCalendar();}

let currentModalKey=null;

function openDayModal(k){
  const parts=k.split('-');const y=parts[0],m=parts[1],d=parts[2];
  currentModalKey=k;activeTradeTab=0;
  const meses=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  document.getElementById('modalDateTitle').textContent=parseInt(d)+' de '+meses[parseInt(m)-1]+' '+y;
  const existing=data[k]?migrateEntry(data[k]):null;
  const existingTrades=existing?existing.trades||[]:[]; 
  currentDayTrades=[0,1,2].map(function(i){
    if(existingTrades[i]){
      const t=existingTrades[i];
      return{type:t.type||null,result:t.result!==undefined?String(t.result):'',pair:t.pair||'',session:normalizeSessionValue(t.session)||'',executionType:t.executionType||'',setupType:t.setupType||'',setup:t.setup||'',notas:t.notas||'',images:normalizeTradeImages(t).images,imageNotas:normalizeTradeImages(t).imageNotas,discipline:t.discipline||{},confluences:t.confluences||{},errorTag:t.errorTag||'',lesson:t.lesson||'',htfDirection:t.htfDirection||'',rangeTF:t.rangeTF||'',entryModel:t.entryModel||'',plannedRR:t.plannedRR||'',riskAmount:t.riskAmount||'',entryTime:validTradeTime(t.entryTime),exitTime:validTradeTime(t.exitTime),exitNextDay:!!t.exitNextDay};
    }
    return EMPTY_TRADE();
  });
  renderTradePanels();switchTradeTab(0);updateDaySummary();
  document.getElementById('tradeModal').classList.add('open');
}

function renderTradePanels(){
  document.getElementById('tradePanels').innerHTML=currentDayTrades.map(function(t,i){return buildTradePanel(t,i);}).join('');
  [0,1,2].forEach(function(i){
    const tab=document.getElementById('tradeTab'+i);const t=currentDayTrades[i];const hasData=t.result!=='';
    tab.classList.toggle('has-data',hasData);
    if(hasData){const r=parseFloat(t.result)||0;tab.classList.toggle('tab-win',r>0);tab.classList.toggle('tab-loss',r<0);}
    else{tab.classList.remove('tab-win','tab-loss');}
  });
}

function buildTradePanel(t,i){
  const pares=[{v:'SP500',l:'SP500'},{v:'NAS100',l:'NAS100'},{v:'US30',l:'US30'},{v:'RUSSEL',l:'RUSSEL'},{v:'EURUSD',l:'EURUSD'},{v:'GBPUSD',l:'GBPUSD'},{v:'XAUUSD',l:'XAUUSD'},{v:'OTRO',l:'OTRO'}];
  const pairOpts=pares.map(function(p){return '<option value="'+p.v+'"'+(t.pair===p.v?' selected':'')+'>'+p.l+'</option>';}).join('');
  const currentSession=normalizeSessionValue(t.session);
  const sessOpts=SESSION_OPTIONS.map(function(v){return '<option value="'+v+'"'+(currentSession===v?' selected':'')+'>'+v+'</option>';}).join('');
  const execOpts=[['buena','Buena'],['mala','Mala'],['emocional','Emocional']].map(function(x){return '<option value="'+x[0]+'"'+(t.executionType===x[0]?' selected':'')+'>'+x[1]+'</option>';}).join('');
  const setupOpts='<option value="">-- Setup --</option><option value="Rango CRT - Order Block"'+(t.setupType==='Rango CRT - Order Block'?' selected':'')+'>Rango CRT - Order Block</option><option value="Rango CRT - Continuacion"'+(t.setupType==='Rango CRT - Continuacion'?' selected':'')+'>Rango CRT - Continuacion</option><option value="Rango CRT - Buy Stop / Sell Stop M1"'+(t.setupType==='Rango CRT - Buy Stop / Sell Stop M1'?' selected':'')+'>Rango CRT - Buy Stop / Sell Stop M1</option>';
  const imgLabels=IMG_LABELS;
  let imgHTML='';
  for(let si=0;si<IMG_LABELS.length;si++){
    const img=t.images[si];const nota=t.imageNotas[si]||'';
    imgHTML+='<div style="margin-bottom:12px">';
    imgHTML+='<div style="font-size:10px;color:var(--gold);margin-bottom:4px;font-weight:600">'+imgLabels[si]+'</div>';
    imgHTML+='<div class="img-slot" id="imgSlot_'+i+'_'+si+'" onclick="triggerImgUpload('+i+','+si+')" style="height:130px;cursor:pointer">';
    if(img){imgHTML+='<img src="'+img+'" style="width:100%;height:100%;object-fit:cover;border-radius:6px;cursor:zoom-in" onclick="event.stopPropagation();viewImgModal('+i+','+si+')">';imgHTML+='<button class="img-slot-del" onclick="removeImg(event,'+i+','+si+')">x</button>';}
    else{imgHTML+='<span class="img-slot-ico">&#128247;</span><span class="img-slot-lbl">'+imgLabels[si]+'</span>';}
    imgHTML+='</div>';
    imgHTML+='<textarea class="form-textarea" id="imgNota_'+i+'_'+si+'" placeholder="Nota de esta imagen..." rows="2" oninput="onImgNotaInput('+i+','+si+')" style="margin-top:4px;font-size:11px;min-height:38px">'+esc(nota)+'</textarea>';
    imgHTML+='</div>';
  }
  return '<div class="trade-panel" id="tradePanel'+i+'" style="display:none"><div class="result-type"><button class="type-btn'+(t.type==='TP'?' tp-active':'')+'" id="btnTP_'+i+'" onclick="setTradeType('+i+',\'TP\')">TP Ganado</button><button class="type-btn'+(t.type==='BE'?' be-active':'')+'" id="btnBE_'+i+'" onclick="setTradeType('+i+',\'BE\')">BE</button><button class="type-btn'+(t.type==='SL'?' sl-active':'')+'" id="btnSL_'+i+'" onclick="setTradeType('+i+',\'SL\')">SL Perdido</button></div><div class="form-row"><div class="form-group"><label class="form-label">Resultado ($)</label><input type="number" class="form-input" id="fRes_'+i+'" placeholder="45.50" step="0.01" value="'+esc(t.result)+'" oninput="onTradeInput('+i+')"></div><div class="form-group"><label class="form-label">Par</label><select class="form-select" id="fPair_'+i+'" onchange="onTradeInput('+i+')"><option value="">-- Par --</option>'+pairOpts+'</select></div></div><div class="form-row-3"><div class="form-group"><label class="form-label">Sesion</label><select class="form-select" id="fSess_'+i+'" onchange="onTradeInput('+i+')"><option value="">-- Sesion --</option>'+sessOpts+'</select></div><div class="form-group"><label class="form-label">Ejecucion</label><select class="form-select" id="fExec_'+i+'" onchange="onTradeInput('+i+')"><option value="">-- Ejecucion --</option>'+execOpts+'</select></div><div class="form-group"><label class="form-label">Setup CRT</label><select class="form-select" id="fSetupType_'+i+'" onchange="onTradeInput('+i+')">'+setupOpts+'</select></div></div>'+tradeTimeFields(t,i)+'<div class="form-row"><div class="form-group full"><label class="form-label">Detalle entrada</label><input type="text" class="form-input" id="fSetup_'+i+'" placeholder="Purge + OB H1 + FVG M5" value="'+esc(t.setup)+'" oninput="onTradeInput('+i+')"></div></div><div class="form-row"><div class="form-group full"><label class="form-label">Notas del trade</label><textarea class="form-textarea" id="fNotas_'+i+'" placeholder="Que salio bien? Que mejorar?" oninput="onTradeInput('+i+')">'+esc(t.notas)+'</textarea></div></div><div class="form-group" style="margin-top:12px"><label class="form-label">Screenshots (4 imágenes con notas)</label>'+imgHTML+'</div>'+buildDisciplineForm(t,i)+'</div>';
}

function switchTradeTab(idx){
  activeTradeTab=idx;
  [0,1,2].forEach(function(i){
    const tab=document.getElementById('tradeTab'+i);if(tab)tab.classList.toggle('active',i===idx);
    const panel=document.getElementById('tradePanel'+i);if(panel)panel.style.display=i===idx?'block':'none';
  });
}

function setTradeType(tradeIdx,type){
  currentDayTrades[tradeIdx].type=type;
  document.getElementById('btnTP_'+tradeIdx).className='type-btn'+(type==='TP'?' tp-active':'');
  document.getElementById('btnBE_'+tradeIdx).className='type-btn'+(type==='BE'?' be-active':'');
  document.getElementById('btnSL_'+tradeIdx).className='type-btn'+(type==='SL'?' sl-active':'');
  onTradeInput(tradeIdx);
}

function onTradeInput(tradeIdx){
  const t=currentDayTrades[tradeIdx];
  t.result=document.getElementById('fRes_'+tradeIdx)?document.getElementById('fRes_'+tradeIdx).value:'';
  t.pair=document.getElementById('fPair_'+tradeIdx)?document.getElementById('fPair_'+tradeIdx).value:'';
  t.session=normalizeSessionValue(document.getElementById('fSess_'+tradeIdx)?document.getElementById('fSess_'+tradeIdx).value:'');
  t.executionType=document.getElementById('fExec_'+tradeIdx)?document.getElementById('fExec_'+tradeIdx).value:'';
  t.setupType=document.getElementById('fSetupType_'+tradeIdx)?document.getElementById('fSetupType_'+tradeIdx).value:'';
  t.setup=document.getElementById('fSetup_'+tradeIdx)?document.getElementById('fSetup_'+tradeIdx).value:'';
  t.notas=document.getElementById('fNotas_'+tradeIdx)?document.getElementById('fNotas_'+tradeIdx).value:'';
  syncTradeTimes(tradeIdx);
  syncDisciplineForm(tradeIdx);
  updateDaySummary();
  const tab=document.getElementById('tradeTab'+tradeIdx);const hasData=t.result!=='';
  tab.classList.toggle('has-data',hasData);
  if(hasData){const r=parseFloat(t.result)||0;tab.classList.toggle('tab-win',r>0);tab.classList.toggle('tab-loss',r<0);}
  else{tab.classList.remove('tab-win','tab-loss');}
}

function onImgNotaInput(tradeIdx,slotIdx){
  const el=document.getElementById('imgNota_'+tradeIdx+'_'+slotIdx);
  if(el)currentDayTrades[tradeIdx].imageNotas[slotIdx]=el.value;
}

function updateDaySummary(){
  let total=0,count=0;
  currentDayTrades.forEach(function(t){if(t.result!==''&&t.result!==null&&t.result!==undefined){const v=parseFloat(t.result);if(!isNaN(v)){total+=v;count++;}}});
  const valEl=document.getElementById('daySummaryVal');const trdEl=document.getElementById('daySummaryTrades');
  if(valEl){valEl.textContent=fmt$(total);valEl.className='day-summary-val '+(total>=0?'val-win':'val-loss');}
  if(trdEl)trdEl.textContent=count+' trade'+(count!==1?'s':'')+' activo'+(count!==1?'s':'');
}

function triggerImgUpload(tradeIdx,slotIdx){activeImgTradeIdx=tradeIdx;activeImgSlotIdx=slotIdx;const inp=document.getElementById('fImagenMulti');if(inp){inp.value='';inp.click();}}

function handleMultiImage(event){
  const file=event.target.files[0];if(!file)return;
  const reader=new FileReader();
  reader.onload=function(e){currentDayTrades[activeImgTradeIdx].images[activeImgSlotIdx]=e.target.result;refreshImgSlot(activeImgTradeIdx,activeImgSlotIdx);};
  reader.readAsDataURL(file);
}

function refreshImgSlot(tradeIdx,slotIdx){
  const slot=document.getElementById('imgSlot_'+tradeIdx+'_'+slotIdx);if(!slot)return;
  const src=currentDayTrades[tradeIdx].images[slotIdx];
  const labels=IMG_LABELS;
  if(src){slot.innerHTML='<img src="'+src+'" style="width:100%;height:100%;object-fit:cover;border-radius:6px;cursor:zoom-in" onclick="event.stopPropagation();viewImgModal('+tradeIdx+','+slotIdx+')"><button class="img-slot-del" onclick="removeImg(event,'+tradeIdx+','+slotIdx+')">x</button>';}
  else{slot.innerHTML='<span class="img-slot-ico">&#128247;</span><span class="img-slot-lbl">'+labels[slotIdx]+'</span>';}
}

function removeImg(event,tradeIdx,slotIdx){event.stopPropagation();currentDayTrades[tradeIdx].images[slotIdx]=null;refreshImgSlot(tradeIdx,slotIdx);}

function viewImgModal(tradeIdx,slotIdx){
  const src=currentDayTrades[tradeIdx].images[slotIdx];if(!src)return;
  const nota=currentDayTrades[tradeIdx].imageNotas[slotIdx]||'';
  viewImg(src,nota);
}

function viewImg(src,nota){
  const overlay=document.createElement('div');
  overlay.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,0.95);z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;cursor:zoom-out';
  let inner='<div style="position:fixed;top:16px;right:20px;color:white;font-size:28px;cursor:pointer;z-index:10000" onclick="this.closest(\'[style*=fixed]\').remove()">X</div>';
  inner+='<img src="'+src+'" style="max-width:92vw;max-height:'+(nota?'72':'85')+'vh;border-radius:10px;box-shadow:0 0 60px rgba(0,0,0,0.9);object-fit:contain">';
  if(nota)inner+='<div style="margin-top:16px;max-width:85vw;background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.15);border-radius:8px;padding:12px 16px;color:#fff;font-size:13px;line-height:1.5;text-align:center;cursor:default" onclick="event.stopPropagation()">'+esc(nota)+'</div>';
  overlay.innerHTML=inner;
  overlay.onclick=function(e){if(e.target===overlay)document.body.removeChild(overlay);};
  document.body.appendChild(overlay);
}

function getMonthNoteKey(){return curYear+'-'+curMonth;}
function getMonthNote(){config.monthlyNotes=config.monthlyNotes||{};return config.monthlyNotes[getMonthNoteKey()]||'';}
function saveMonthNoteVal(v){config.monthlyNotes=config.monthlyNotes||{};config.monthlyNotes[getMonthNoteKey()]=v;saveAccountConfig(activeAccountId,config);}

function openMonthNote(){
  const meses=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const overlay=document.createElement('div');
  overlay.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box';
  const val=getMonthNote();
  let inner='<div onclick="event.stopPropagation()" style="background:var(--surface,#fff);border-radius:10px;padding:20px;max-width:480px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,0.3)">';
  inner+='<div style="font-family:var(--sans,sans-serif);font-weight:700;font-size:15px;margin-bottom:4px;color:var(--text,#111)">Resumen del mes</div>';
  inner+='<div style="font-family:var(--mono,monospace);font-size:11px;color:var(--muted,#888);margin-bottom:12px">'+meses[curMonth]+' '+curYear+' -- se incluye en el PDF exportado</div>';
  inner+='<textarea id="monthNoteInput" rows="6" placeholder="Ej: Mes disciplinado, respete 1-5-9. Unico error fue el SL del equilibrio del dia 25..." style="width:100%;font-family:var(--sans,sans-serif);font-size:13px;padding:10px;background:var(--surface2,#161B24);color:var(--text,#F2F4F7);border:1px solid var(--border2,#2B3240);border-radius:8px;resize:vertical;box-sizing:border-box;outline:none">'+esc(val)+'</textarea>';
  inner+='<div style="display:flex;gap:8px;margin-top:14px;justify-content:flex-end">';
  inner+='<button onclick="this.closest(\'[style*=fixed]\').remove()" style="padding:9px 16px;border-radius:8px;border:1px solid var(--border2,#ccc);background:var(--surface2,#eee);cursor:pointer;font-family:var(--mono,monospace);font-size:12px;font-weight:700;color:var(--text2,#555)">Cancelar</button>';
  inner+='<button onclick="saveMonthNoteVal(document.getElementById(\'monthNoteInput\').value);this.closest(\'[style*=fixed]\').remove();toast(\'Resumen del mes guardado\')" style="padding:9px 16px;border-radius:8px;border:none;background:var(--gold,#B8962E);cursor:pointer;font-family:var(--mono,monospace);font-size:12px;font-weight:700;color:#fff">Guardar</button>';
  inner+='</div></div>';
  overlay.innerHTML=inner;
  overlay.onclick=function(e){if(e.target===overlay)document.body.removeChild(overlay);};
  document.body.appendChild(overlay);
  setTimeout(function(){const ta=document.getElementById('monthNoteInput');if(ta)ta.focus();},50);
}

function saveDay(){
  if(!currentModalKey)return;
  const k=currentModalKey;
  const dateObj=new Date(k+'T12:00:00');
  const weekdays=['Domingo','Lunes','Martes','Miercoles','Jueves','Viernes','Sabado'];
  currentDayTrades.forEach((t,i)=>syncTradeTimes(i));
  onTradeInput(activeTradeTab);
  if(currentDayTrades.some(t=>t.result!=='' && t.entryTime && t.exitTime && tradeDuration(t)===null)){alert('Revisá la hora de salida. Si cerraste al día siguiente, marcá esa opción.');return;}
  const tradesWithData=currentDayTrades.filter(function(t){return t.result!==''&&t.result!==null;});
  if(!tradesWithData.length){delete data[k];saveAccountData(activeAccountId,data);closeTradeModal();renderCalendar();toast('Sin trades -- dia limpiado');return;}
  const totalResult=tradesWithData.reduce(function(s,t){return s+(parseFloat(t.result)||0);},0);
  currentDayTrades.forEach((t,i)=>syncDisciplineForm(i));
  const cleanTrades=currentDayTrades.map(function(t){return{type:t.type,result:t.result!==''?parseFloat(t.result):'',pair:t.pair,session:normalizeSessionValue(t.session),executionType:t.executionType,setupType:t.setupType,setup:t.setup,notas:t.notas,images:[t.images[0]||null,t.images[1]||null,t.images[2]||null,t.images[3]||null],imageNotas:[t.imageNotas[0]||'',t.imageNotas[1]||'',t.imageNotas[2]||'',t.imageNotas[3]||''],discipline:t.discipline||{},confluences:t.confluences||{},errorTag:t.errorTag||'',lesson:t.lesson||'',htfDirection:t.htfDirection||'',rangeTF:t.rangeTF||'',entryModel:t.entryModel||'',plannedRR:t.plannedRR||'',riskAmount:t.riskAmount||'',entryTime:validTradeTime(t.entryTime),exitTime:validTradeTime(t.exitTime),exitNextDay:!!t.exitNextDay};});
  data[k]={trades:cleanTrades,totalResult:totalResult,weekday:weekdays[dateObj.getDay()],accountId:activeAccountId,result:totalResult,type:cleanTrades[0]?cleanTrades[0].type:null,pair:cleanTrades[0]?cleanTrades[0].pair:'',session:cleanTrades[0]?normalizeSessionValue(cleanTrades[0].session):''};
  saveAccountData(activeAccountId,data);
  if(activeAccountId==='default')localStorage.setItem('mtj_data',JSON.stringify(data));
  closeTradeModal();renderCalendar();toast(tradesWithData.length+' trade'+(tradesWithData.length>1?'s':'')+' guardado'+(tradesWithData.length>1?'s':''));
}

function clearDay(){if(!currentModalKey)return;if(!confirm('Borrar todos los trades de este dia?'))return;delete data[currentModalKey];saveAccountData(activeAccountId,data);if(activeAccountId==='default')localStorage.setItem('mtj_data',JSON.stringify(data));closeTradeModal();renderCalendar();renderSideAcctInfo();renderRiskCard();renderStatusPanel();toast('Dia borrado');}
function closeTradeModal(){document.getElementById('tradeModal').classList.remove('open');currentModalKey=null;}

let editingAcctId=null;
function openAcctModal(id){
  editingAcctId=id;
  const acct=id?accounts.find(function(a){return a.id===id;}):null;
  document.getElementById('acctModalTitle').textContent=acct?'EDITAR CUENTA':'NUEVA CUENTA';
  document.getElementById('acctBroker').value=acct?acct.broker||'':'';
  document.getElementById('acctBalance').value=acct?acct.balanceInicial||'':'';
  document.getElementById('acctTipo').value=acct?acct.tipo||'challenge':'challenge';
  document.getElementById('acctFase').value=acct?acct.fase||'fase1':'fase1';
  document.getElementById('acctMaxDD').value=acct?acct.maxDrawdown||10:10;
  document.getElementById('acctTarget').value=acct?acct.target||10:10;
  document.getElementById('acctLabel').value=acct?acct.label||'':'';
  document.getElementById('acctDeleteBtn').style.display=acct?'block':'none';
  document.getElementById('acctModal').classList.add('open');
}
function closeAcctModal(){document.getElementById('acctModal').classList.remove('open');editingAcctId=null;}

function saveAccount(){
  const broker=document.getElementById('acctBroker').value.trim();
  if(!broker){alert('Ingresa el nombre del broker.');return;}
  const balance=parseFloat(document.getElementById('acctBalance').value)||5000;
  const tipo=document.getElementById('acctTipo').value;const fase=document.getElementById('acctFase').value;
  const maxDD=parseFloat(document.getElementById('acctMaxDD').value)||10;const target=parseFloat(document.getElementById('acctTarget').value)||10;
  const label=document.getElementById('acctLabel').value.trim()||broker;
  if(editingAcctId){
    const idx=accounts.findIndex(function(a){return a.id===editingAcctId;});
    if(idx>=0){accounts[idx]=Object.assign({},accounts[idx],{broker:broker,balanceInicial:balance,tipo:tipo,fase:fase,maxDrawdown:maxDD,target:target,label:label});
    const cfg=loadAccountConfig(editingAcctId);cfg.capital=balance;saveAccountConfig(editingAcctId,cfg);if(editingAcctId===activeAccountId)config.capital=balance;}
  }else{const newId='acct_'+Date.now();accounts.push({id:newId,broker:broker,balanceInicial:balance,tipo:tipo,fase:fase,maxDrawdown:maxDD,target:target,label:label,estado:'activa',createdAt:new Date().toISOString()});}
  saveAccounts();closeAcctModal();renderAccountBar();renderSideAcctInfo();renderRiskCard();renderStatusPanel();toast('Cuenta guardada');
}

function deleteAccount(){
  if(!editingAcctId)return;
  const acct=accounts.find(function(a){return a.id===editingAcctId;});
  if(!confirm('Eliminar "'+(acct?acct.label||acct.broker:'cuenta')+'" y todos sus datos?'))return;
  const idx=accounts.findIndex(function(a){return a.id===editingAcctId;});if(idx>=0)accounts.splice(idx,1);
  localStorage.removeItem(getAccountDataKey(editingAcctId));localStorage.removeItem(getAccountConfigKey(editingAcctId));
  if(editingAcctId==='default'){accounts.unshift({id:'default',broker:'Personal',tipo:'personal',fase:'n/a',balanceInicial:5000,maxDrawdown:10,target:10,label:'Cuenta Principal',estado:'activa',createdAt:new Date().toISOString()});}
  saveAccounts();closeAcctModal();const nextId=(accounts.find(function(a){return a.estado==='activa';})||{id:'default'}).id;switchAccount(nextId);toast('Cuenta eliminada');
}

function openSettings(){document.getElementById('fCapitalInicial').value=config.capital||5000;document.getElementById('settingsModal').classList.add('open');}
function closeSettings(){document.getElementById('settingsModal').classList.remove('open');}
function saveCapital(){
  const v=parseFloat(document.getElementById('fCapitalInicial').value);if(!v||v<=0)return;
  config.capital=v;saveAccountConfig(activeAccountId,config);if(activeAccountId==='default')localStorage.setItem('mtj_config',JSON.stringify(config));
  const acctIdx=accounts.findIndex(function(a){return a.id===activeAccountId;});if(acctIdx>=0){accounts[acctIdx].balanceInicial=v;saveAccounts();}
  closeSettings();renderCalendar();renderSideAcctInfo();renderRiskCard();renderStatusPanel();toast('Capital: $'+v.toFixed(2));
}

function openConsolidado(){renderConsolidado();document.getElementById('consolidadoPanel').classList.add('open');}
function closeConsolidado(){document.getElementById('consolidadoPanel').classList.remove('open');}
function renderConsolidado(){
  const el=document.getElementById('consolidadoContent');if(!el)return;
  const activeAccts=accounts.filter(function(a){return a.estado==='activa';});
  let totalPnl=0,totalTrades=0,totalWins=0;
  const rows=activeAccts.map(function(acct){
    const d=loadAccountData(acct.id);const entries=Object.values(d).map(migrateEntry).filter(Boolean);
    const pnl=entries.reduce(function(s,e){return s+(getDayTotalResult(e)||0);},0);
    const allT=[];entries.forEach(function(e){(e.trades||[]).forEach(function(t){if(t.result!=='')allT.push(t);});});
    const wins=allT.filter(function(t){return parseFloat(t.result||0)>0;}).length;
    const trades=allT.length;const wr=trades?(wins/trades*100):0;const r=calcularRiesgoCuenta(acct);
    totalPnl+=pnl;totalTrades+=trades;totalWins+=wins;
    const tipoClass=acct.tipo==='funded'?'cons-funded':acct.tipo==='challenge'?'cons-challenge':'cons-personal';
    const label=acct.label||((acct.broker||'')+(acct.fase!=='n/a'?' '+acct.fase:'')).trim();
    return '<div class="cons-acct-row"><div><div class="cons-broker">'+esc(label)+'</div><div style="font-size:9px;color:var(--muted)">'+esc(acct.broker||'')+'</div></div><div><span class="cons-tipo '+tipoClass+'">'+acct.tipo.toUpperCase()+'</span></div><div style="font-family:var(--mono);font-weight:700;font-size:11px;color:'+(pnl>=0?'var(--win)':'var(--loss)')+'">'+fmt$(pnl)+'</div><div style="font-family:var(--mono);font-size:10px;color:var(--text2)">'+wr.toFixed(0)+'%</div><div style="font-size:9px"><span style="font-size:8px;font-weight:700;color:'+(r.modo==='DEFENSIVO'?'var(--loss)':r.modo==='NEUTRO'?'var(--gold)':'var(--win)')+'">'+r.modo+'</span></div><div style="font-size:10px;color:var(--muted)">'+trades+' trades</div></div>';
  }).join('');
  const gWr=totalTrades?(totalWins/totalTrades*100):0;
  el.innerHTML='<div class="cons-grid"><div class="cons-kpi"><div class="cons-kpi-lbl">PnL Global</div><div class="cons-kpi-val" style="color:'+(totalPnl>=0?'var(--win)':'var(--loss)')+'">'+fmt$(totalPnl)+'</div></div><div class="cons-kpi"><div class="cons-kpi-lbl">Cuentas activas</div><div class="cons-kpi-val">'+activeAccts.length+'</div></div><div class="cons-kpi"><div class="cons-kpi-lbl">Total Trades</div><div class="cons-kpi-val">'+totalTrades+'</div></div><div class="cons-kpi"><div class="cons-kpi-lbl">Win Rate</div><div class="cons-kpi-val">'+gWr.toFixed(0)+'%</div></div></div><div style="background:var(--surface2);border:1px solid var(--border);border-radius:10px;overflow:hidden"><div class="cons-acct-row header"><div>Cuenta</div><div>Tipo</div><div>P&amp;L</div><div>WR</div><div>Modo</div><div>Trades</div></div>'+rows+'</div>';
}

function exportBackup(){
  const backup={_version:2,_exportedAt:new Date().toISOString(),data:{}};
  for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&(k===LS_ACCOUNTS||k===LS_DATA_LEGACY||k===LS_CFG_LEGACY||k.startsWith(LS_DATA_PFX)||k.startsWith(LS_CFG_PFX)||k.startsWith('mtj_review_v1_')||k==='mtj_shadow_v2'||k==='mtj_rank_withdrawals_v1'||k===LS_SETUPQ||k===LS_CALVIEW))backup.data[k]=localStorage.getItem(k);}
  const blob=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download='mareblu-backup-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();document.body.removeChild(a);URL.revokeObjectURL(url);toast('Backup exportado');
}
function importBackup(){
  const input=document.createElement('input');input.type='file';input.accept='.json';
  input.onchange=function(e){
    const file=e.target.files[0];if(!file)return;
    const reader=new FileReader();
    reader.onload=function(ev){try{const backup=JSON.parse(ev.target.result);if(!backup._version||!backup.data){alert('Archivo invalido.');return;}if(!confirm('Restaurar backup del '+( backup._exportedAt?backup._exportedAt.slice(0,10):'?')+'? Esto reemplazara todos los datos actuales.'))return;Object.entries(backup.data).forEach(function(pair){localStorage.setItem(pair[0],pair[1]);});toast('Backup restaurado -- recargando...');setTimeout(function(){location.reload();},1200);}catch(err){alert('Error al leer el archivo.');}};
    reader.readAsText(file);
  };
  document.body.appendChild(input);input.click();document.body.removeChild(input);
}

let intelCurTab='dashboard';
function openIntel(){migrateAllData();document.getElementById('intelPanel').classList.add('open');switchIntelTab(intelCurTab);}
function closeIntel(){document.getElementById('intelPanel').classList.remove('open');}
function switchIntelTab(tab){
  intelCurTab=tab;document.querySelectorAll('.intel-tab').forEach(function(el){el.classList.remove('active');});
  const tabs=['dashboard','pares','sesiones','dias','setups','horas','insights','contexto'];const idx=tabs.indexOf(tab);if(idx>=0)document.querySelectorAll('.intel-tab')[idx].classList.add('active');
  renderIntel(tab);
}
function analizarPatronesTrading(){
  const all=getAllIndividualTrades().filter(function(t){return t.result!==''&&t.result!==undefined;});
  function groupBy(k){const g={};all.forEach(function(e){const key=e[k]||'Sin especificar';if(!g[key])g[key]={trades:0,wins:0,pnl:0};g[key].trades++;if(Number(e.result)>0)g[key].wins++;g[key].pnl+=Number(e.result||0);});return Object.entries(g).map(function(pair){const n=pair[0],d=pair[1];return{name:n,trades:d.trades,wins:d.wins,pnl:d.pnl,winRate:d.trades?(d.wins/d.trades*100):0,avgPnl:d.trades?(d.pnl/d.trades):0};}).sort(function(a,b){return b.pnl-a.pnl;});}
  const dayOrder=['Lunes','Martes','Miercoles','Jueves','Viernes','Sabado','Domingo'];
  return{porPar:groupBy('pair'),porSession:groupBy('session'),porSetup:groupBy('setupType'),porDia:groupBy('weekday').sort(function(a,b){return dayOrder.indexOf(a.name)-dayOrder.indexOf(b.name);}),porExec:groupBy('executionType'),total:all.length};
}
function renderIntel(tab){
  const el=document.getElementById('intelContent');
  document.getElementById('cleanIntelContext').hidden=tab!=='contexto';
  el.hidden=tab==='contexto';
  if(tab==='contexto'){updateSidebar();return;}
  if(tab==='horas'){el.innerHTML=tradeHourPanel('intel');return;}
  const p=analizarPatronesTrading();
  if(!p.total){el.innerHTML='<div class="i-empty">No hay operaciones registradas. Registra trades para ver inteligencia.</div>';return;}
  if(tab==='dashboard')el.innerHTML=renderIntelDashboard(p);
  else if(tab==='pares')el.innerHTML=renderIntelTable(p.porPar,'Por Par','Par');
  else if(tab==='sesiones')el.innerHTML=renderIntelTable(p.porSession,'Por Sesion','Sesion');
  else if(tab==='dias')el.innerHTML=renderIntelTable(p.porDia,'Por Dia','Dia');
  else if(tab==='setups')el.innerHTML=renderIntelTable(p.porSetup,'Por Setup','Setup');
  else if(tab==='insights')el.innerHTML=renderIntelInsights(p);
}
function renderIntelDashboard(p){
  const bP=p.porPar.filter(function(r){return r.trades>=2;}).sort(function(a,b){return b.winRate-a.winRate;})[0];
  const bS=p.porSession.filter(function(r){return r.trades>=2;}).sort(function(a,b){return b.winRate-a.winRate;})[0];
  const bD=p.porDia.filter(function(r){return r.trades>=2;}).sort(function(a,b){return b.winRate-a.winRate;})[0];
  const bSt=p.porSetup.filter(function(r){return r.trades>=2;}).sort(function(a,b){return b.winRate-a.winRate;})[0];
  const bPnl=p.porPar.slice().sort(function(a,b){return b.pnl-a.pnl;})[0];
  function card(ico,lbl,val,sub,col){return '<div class="i-card"><div class="i-card-icon">'+ico+'</div><div class="i-card-label">'+lbl+'</div><div class="i-card-val" style="color:'+(col||'var(--gold)')+'">'+val+'</div><div class="i-card-sub">'+sub+'</div></div>';}
  return '<div class="i-grid">'+(bP?card('Par',bP.name,bP.winRate.toFixed(0)+'% WR',bP.trades+' trades'):card('Par','--','--','Sin datos'))+(bS?card('Sesion',bS.name,bS.winRate.toFixed(0)+'% WR',fmt$(bS.pnl)):card('Sesion','--','--','Sin datos'))+(bD?card('Dia',bD.name,bD.winRate.toFixed(0)+'% WR',bD.trades+' trades'):card('Dia','--','--','Sin datos'))+(bSt?card('Setup',bSt.name,bSt.winRate.toFixed(0)+'% WR',bSt.trades+' ops'):card('Setup','--','--','Sin datos'))+(bPnl?card('PnL',bPnl.name,fmt$(bPnl.pnl),'total',bPnl.pnl>=0?'var(--win)':'var(--loss)'):'')+'</div>'+(p.porPar.length?'<div class="i-section-title">Por par</div>'+renderMiniTable(p.porPar.slice(0,5)):'')+(p.porSession.length?'<div class="i-section-title">Por sesion</div>'+renderMiniTable(p.porSession):'');
}
function renderMiniTable(rows){return '<table class="i-table"><thead><tr><th>#</th><th>Nombre</th><th>Trades</th><th>Win Rate</th><th>PnL</th><th>Avg</th></tr></thead><tbody>'+rows.map(function(r,i){return '<tr><td class="i-rank">'+(i+1)+'</td><td class="i-name">'+r.name+'</td><td style="font-family:var(--mono);font-size:10px">'+r.trades+'</td><td><span style="font-family:var(--mono);font-weight:700;color:'+(r.winRate>=55?'var(--win)':r.winRate>=40?'var(--gold)':'var(--loss)')+'">'+r.winRate.toFixed(0)+'%</span></td><td style="font-family:var(--mono);font-weight:700;color:'+(r.pnl>=0?'var(--win)':'var(--loss)')+'">'+fmt$(r.pnl)+'</td><td style="font-family:var(--mono);font-size:10px;color:'+(r.avgPnl>=0?'rgba(53,212,154,0.8)':'rgba(255,92,112,0.8)')+'">'+fmt$(r.avgPnl)+'</td></tr>';}).join('')+'</tbody></table>';}
function renderIntelTable(rows,title,ico){if(!rows.length)return'<div class="i-empty">Sin datos para este analisis.</div>';return'<div class="i-section-title">'+ico+' '+title+'</div>'+renderMiniTable(rows);}
function renderIntelInsights(p){
  const ins=[];
  const pares=p.porPar.filter(function(r){return r.trades>=3;});
  if(pares.length){const best=pares.slice().sort(function(a,b){return b.winRate-a.winRate;})[0];ins.push({ico:'Par',txt:'<strong>'+best.name+'</strong> es tu par mas rentable con '+best.winRate.toFixed(0)+'% WR en '+best.trades+' trades.'});}
  const sess=p.porSession.filter(function(r){return r.trades>=2;});
  if(sess.length){const best=sess.slice().sort(function(a,b){return b.winRate-a.winRate;})[0];ins.push({ico:'Ses',txt:'Sesion <strong>'+best.name+'</strong> es la mas rentable: '+best.winRate.toFixed(0)+'% WR con '+fmt$(best.pnl)+' PnL.'});}
  if(!ins.length)return'<div class="i-empty">Registra al menos 3-5 trades con par, sesion y setup para ver insights.</div>';
  return ins.map(function(item){return'<div class="i-insight"><span class="i-insight-ico">'+item.ico+'</span><span class="i-insight-text">'+item.txt+'</span></div>';}).join('');
}

let heatmapCurTab='hora';
function openHeatmap(){document.getElementById('heatmapPanel').classList.add('open');renderHeatmap(heatmapCurTab);}
function closeHeatmap(){document.getElementById('heatmapPanel').classList.remove('open');}
function switchHeatmapTab(tab){heatmapCurTab=tab;document.querySelectorAll('.heatmap-tab').forEach(function(el){el.classList.remove('active');});const el=document.getElementById('htab-'+tab);if(el)el.classList.add('active');renderHeatmap(tab);}
function renderHeatmap(tab){
  const el=document.getElementById('heatmapContent');if(!el)return;
  const trades=getAllIndividualTrades().filter(function(t){return t.result!==''&&t.result!==undefined;});
  if(!trades.length){el.innerHTML='<div class="i-empty">Sin trades registrados.</div>';return;}
  if(tab==='hora')el.innerHTML=tradeHourPanel('heatmap');
  else if(tab==='dia')el.innerHTML=renderHeatmapDia(trades);
  else if(tab==='sesion')el.innerHTML=renderHeatmapSesion(trades);
}
function heatColor(pnl,maxAbs){if(maxAbs===0)return'rgba(42,48,72,0.6)';const r=Math.max(-1,Math.min(1,pnl/maxAbs));if(r>0){const a=Math.min(0.9,0.15+r*0.75);return'rgba(53,212,154,'+a.toFixed(2)+')';}else if(r<0){const a=Math.min(0.9,0.15+Math.abs(r)*0.75);return'rgba(255,92,112,'+a.toFixed(2)+')';}return'rgba(42,48,72,0.6)';}
function heatTC(pnl,maxAbs){return maxAbs===0?'var(--muted)':Math.abs(pnl/maxAbs)>0.3?'#fff':'var(--text2)';}
function renderHeatmapGrid(trades){
  const days=['Lunes','Martes','Miercoles','Jueves','Viernes','Sabado','Domingo'];
  const sessions=SESSION_OPTIONS.slice();
  const m={};days.forEach(function(d){m[d]={};sessions.forEach(function(s){m[d][s]={pnl:0,count:0,wins:0};});});
  trades.forEach(function(t){const day=t.weekday||'';const ses=normalizeSessionValue(t.session||'');if(m[day]&&m[day][ses]!==undefined){m[day][ses].pnl+=Number(t.result||0);m[day][ses].count++;if(Number(t.result)>0)m[day][ses].wins++;}});
  let maxAbs=0;days.forEach(function(d){sessions.forEach(function(s){const v=Math.abs(m[d][s].pnl);if(v>maxAbs)maxAbs=v;});});
  const totalPnl=trades.reduce(function(s,t){return s+Number(t.result||0);},0);
  const wins=trades.filter(function(t){return Number(t.result)>0;}).length;
  let html='<div class="hm-stats-row"><div class="hm-stat"><div class="hm-stat-lbl">P&amp;L Total</div><div class="hm-stat-val" style="color:'+(totalPnl>=0?'var(--win)':'var(--loss)')+'">'+fmt$(totalPnl)+'</div></div><div class="hm-stat"><div class="hm-stat-lbl">Trades</div><div class="hm-stat-val">'+trades.length+'</div></div><div class="hm-stat"><div class="hm-stat-lbl">Win Rate</div><div class="hm-stat-val" style="color:var(--win)">'+(trades.length?(wins/trades.length*100).toFixed(0):0)+'%</div></div></div>';
  html+='<div class="hm-grid-wrap"><table class="hm-table"><thead><tr><th class="hm-th-day"></th>'+sessions.map(function(s){return'<th class="hm-th-sess">'+s+'</th>';}).join('')+'</tr></thead><tbody>';
  days.forEach(function(day){
    html+='<tr><td class="hm-td-day">'+day+'</td>';
    sessions.forEach(function(ses){const cell=m[day][ses];const bg=heatColor(cell.pnl,maxAbs);const tc=heatTC(cell.pnl,maxAbs);if(cell.count===0)html+='<td class="hm-td empty"><span class="hm-empty">--</span></td>';else html+='<td class="hm-td" style="background:'+bg+'"><div class="hm-cell-pnl" style="color:'+tc+'">'+fmt$(cell.pnl)+'</div><div class="hm-cell-meta" style="color:'+tc+';opacity:0.75">'+cell.count+'t</div></td>';});
    html+='</tr>';
  });
  html+='</tbody></table></div>';return html;
}
function renderHeatmapDia(trades){
  const days=['Lunes','Martes','Miercoles','Jueves','Viernes','Sabado','Domingo'];
  const stats={};days.forEach(function(d){stats[d]={pnl:0,count:0,wins:0};});
  trades.forEach(function(t){const d=t.weekday||'';if(stats[d]){stats[d].pnl+=Number(t.result||0);stats[d].count++;if(Number(t.result)>0)stats[d].wins++;}});
  const maxAbs=Math.max.apply(null,days.map(function(d){return Math.abs(stats[d].pnl);}).concat([1]));
  let html='<div class="hm-bar-section">';
  days.forEach(function(day){const s=stats[day];if(s.count===0)return;const pct=Math.abs(s.pnl/maxAbs*100);const isPos=s.pnl>=0;html+='<div class="hm-bar-row"><div class="hm-bar-label">'+day+'</div><div class="hm-bar-track"><div class="hm-bar-fill" style="width:'+pct+'%;background:'+(isPos?'rgba(53,212,154,0.7)':'rgba(255,92,112,0.7)')+'"></div></div><div class="hm-bar-val" style="color:'+(isPos?'var(--win)':'var(--loss)')+'">'+fmt$(s.pnl)+'</div><div class="hm-bar-meta">'+s.count+'t</div></div>';});
  html+='</div>';return html;
}
function renderHeatmapSesion(trades){
  const sessions=SESSION_OPTIONS.slice();const stats={};sessions.forEach(function(s){stats[s]={pnl:0,count:0,wins:0};});
  trades.forEach(function(t){const s=normalizeSessionValue(t.session||'');if(stats[s]){stats[s].pnl+=Number(t.result||0);stats[s].count++;if(Number(t.result)>0)stats[s].wins++;}});
  const maxAbs=Math.max.apply(null,sessions.map(function(s){return Math.abs(stats[s].pnl);}).concat([1]));
  let html='<div class="hm-bar-section">';
  sessions.forEach(function(ses){const s=stats[ses];if(s.count===0)return;const pct=Math.abs(s.pnl/maxAbs*100);const isPos=s.pnl>=0;const col=ses==='London Lunch'?'rgba(91,156,246,0.7)':ses==='New York'?'rgba(200,168,75,0.7)':'rgba(139,146,176,0.5)';html+='<div class="hm-bar-row"><div class="hm-bar-label">'+ses+'</div><div class="hm-bar-track"><div class="hm-bar-fill" style="width:'+pct+'%;background:'+col+'"></div></div><div class="hm-bar-val" style="color:'+(isPos?'var(--win)':'var(--loss)')+'">'+fmt$(s.pnl)+'</div><div class="hm-bar-meta">'+s.count+'t</div></div>';});
  html+='</div>';return html;
}


function exportCalendarPDF(){
  const meses=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const acct=accounts.find(function(a){return a.id===activeAccountId;});
  const label=acct?acct.label||acct.broker:'Cuenta';
  const firstDay=new Date(curYear,curMonth,1).getDay();
  const offset=(firstDay+6)%7;
  const daysInMonth=new Date(curYear,curMonth+1,0).getDate();
  const monthEntries=getMonthEntries(curYear,curMonth);
  let totalPnl=0,greenCount=0,redCount=0;
  monthEntries.forEach(function(e){const r=getDayTotalResult(e);if(r!==null){totalPnl+=r;if(r>0)greenCount++;else redCount++;}});

  let cells='';
  const dias=['LUN','MAR','MIE','JUE','VIE','SAB','DOM'];
  dias.forEach(function(d){cells+='<div class="cal-hdr">'+d+'</div>';});
  for(let i=0;i<offset;i++)cells+='<div class="cal-cell empty"></div>';
  for(let d=1;d<=daysInMonth;d++){
    const k=key(curYear,curMonth,d);
    const e=data[k]?migrateEntry(data[k]):null;
    const r=getDayTotalResult(e);
    const hasData=r!==null;
    const activeTrades=getDayActiveTrades(e||{});
    const pairs=[...new Set(activeTrades.map(function(t){return t.pair;}).filter(Boolean))];
    const pairStr=pairs.join(' · ');
    const types=activeTrades.map(function(t){return t.type;}).filter(Boolean);
    const badge=types.includes('TP')&&types.includes('SL')?'±':types.includes('TP')?'TP':types.includes('SL')?'SL':types.includes('BE')?'BE':'';
    const badgeCls=badge==='BE'?'be':(r>=0?'tp':'sl');
    const bgColor=hasData?(r>=0?'#e8f5e9':'#ffebee'):'#fff';
    const pnlColor=hasData?(r>=0?'#1b5e20':'#b71c1c'):'';
    cells+='<div class="cal-cell" style="background:'+bgColor+'">';
    cells+='<div class="day-n">'+d+(badge?'<span class="bdg '+badgeCls+'">'+badge+'</span>':'')+'</div>';
    if(hasData)cells+='<div class="pnl" style="color:'+pnlColor+'">'+fmt$(r)+'</div>';
    if(pairStr)cells+='<div class="pair">'+pairStr+'</div>';
    cells+='</div>';
  }

  const m=calcMonthStats();
  const monthNote=getMonthNote();
  const noteHtml=monthNote?'<div class="month-note"><div class="month-note-lbl">Resumen del mes</div><div class="month-note-txt">'+esc(monthNote).replace(/\n/g,'<br>')+'</div></div>':'';
  const html='<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Mareblu Journal - '+meses[curMonth]+' '+curYear+'</title><style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:Arial,sans-serif;padding:20px;color:#111;}h1{font-size:18px;margin-bottom:4px;}h2{font-size:13px;color:#555;font-weight:normal;margin-bottom:16px;}.header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px;border-bottom:2px solid #111;padding-bottom:12px;}.stats{display:flex;gap:24px;}.stat{text-align:center;}.stat-val{font-size:16px;font-weight:700;}.stat-lbl{font-size:10px;color:#777;}.cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;}.cal-hdr{text-align:center;font-size:10px;font-weight:700;color:#555;padding:4px 0;border-bottom:1px solid #ccc;}.cal-cell{min-height:80px;border:1px solid #ddd;border-radius:4px;padding:6px;display:flex;flex-direction:column;}.cal-cell.empty{border:none;background:transparent;}.day-n{font-size:10px;font-weight:700;color:#333;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;}.bdg{font-size:8px;padding:1px 4px;border-radius:3px;font-weight:700;}.bdg.tp{background:#c8e6c9;color:#1b5e20;}.bdg.sl{background:#ffcdd2;color:#b71c1c;}.bdg.be{background:#d6e4f0;color:#2c4f75;}.pnl{font-size:14px;font-weight:700;text-align:center;flex:1;display:flex;align-items:center;justify-content:center;}.pair{font-size:9px;font-weight:700;color:#111;text-align:center;margin-top:2px;}.footer{margin-top:16px;font-size:9px;color:#aaa;text-align:right;}.month-note{margin-top:16px;padding:12px 14px;border:1px solid #ddd;border-left:3px solid #B8962E;border-radius:4px;background:#faf9f5;}.month-note-lbl{font-size:10px;font-weight:700;color:#8E7523;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px;}.month-note-txt{font-size:12px;color:#222;line-height:1.5;white-space:pre-wrap;}@media print{body{padding:10px;}}</style></head><body>';
  const winPct=m.totalTrades?(m.wins.length/m.totalTrades*100).toFixed(0):0;
  const result='<div class="header"><div><h1>Mareblu Trading Journal</h1><h2>'+esc(label)+' &mdash; '+meses[curMonth]+' '+curYear+'</h2></div><div class="stats"><div class="stat"><div class="stat-val" style="color:'+(totalPnl>=0?'#1b5e20':'#b71c1c')+'">'+fmt$(totalPnl)+'</div><div class="stat-lbl">P&amp;L Mensual</div></div><div class="stat"><div class="stat-val">'+greenCount+'</div><div class="stat-lbl">Dias verdes</div></div><div class="stat"><div class="stat-val">'+redCount+'</div><div class="stat-lbl">Dias rojos</div></div><div class="stat"><div class="stat-val">'+winPct+'%</div><div class="stat-lbl">Win Rate</div></div><div class="stat"><div class="stat-val">'+m.totalTrades+'</div><div class="stat-lbl">Trades</div></div></div></div><div class="cal">'+cells+'</div>'+noteHtml+'<div class="footer">Mareblu Journal &mdash; Exportado el '+new Date().toLocaleDateString('es-PY')+'</div>';
  const win=window.open('','_blank');
  win.document.write(html+result+'</body></html>');
  win.document.close();
  setTimeout(function(){win.print();},500);
}

document.addEventListener('keydown',function(e){
  if(e.key==='Escape'){closeTradeModal();closeSettings();closeIntel();closeConsolidado();closeAcctModal();closeHeatmap();closeSetupQModal();}
  if(e.key==='Enter'){if(document.getElementById('settingsModal').classList.contains('open'))saveCapital();else if(document.getElementById('tradeModal').classList.contains('open')&&document.activeElement.tagName!=='TEXTAREA'&&document.activeElement.tagName!=='SELECT')saveDay();}
});
var tm=document.getElementById('tradeModal');if(tm)tm.addEventListener('click',function(e){if(e.target===e.currentTarget)closeTradeModal();});
var sm=document.getElementById('settingsModal');if(sm)sm.addEventListener('click',function(e){if(e.target===e.currentTarget)closeSettings();});
var ip=document.getElementById('intelPanel');if(ip)ip.addEventListener('click',function(e){if(e.target===e.currentTarget)closeIntel();});
var cp=document.getElementById('consolidadoPanel');if(cp)cp.addEventListener('click',function(e){if(e.target===e.currentTarget)closeConsolidado();});
var am=document.getElementById('acctModal');if(am)am.addEventListener('click',function(e){if(e.target===e.currentTarget)closeAcctModal();});
var hp=document.getElementById('heatmapPanel');if(hp)hp.addEventListener('click',function(e){if(e.target===e.currentTarget)closeHeatmap();});
var sqm=document.getElementById('setupQModal');if(sqm)sqm.addEventListener('click',function(e){if(e.target===e.currentTarget)closeSetupQModal();});

loadAccounts();
migrateToMultiAccount();
data=loadAccountData(activeAccountId);
config=loadAccountConfig(activeAccountId);
var _ia=accounts.find(function(a){return a.id===activeAccountId;});
if(_ia&&!config.capital)config.capital=_ia.balanceInicial||5000;
migrateAllData();
loadCalView();
loadSetupQ();
(function(){
  var bd=document.getElementById('vmDollar'),bp=document.getElementById('vmPercent');
  if(bd)bd.classList.toggle('active',calView==='dollar');
  if(bp)bp.classList.toggle('active',calView==='percent');
})();
renderAccountBar();renderCalendar();renderSideAcctInfo();renderRiskCard();renderStatusPanel();


window.addEventListener('resize',drawEquityChart);



// ═══ MAREBLU v5: disciplina, revisión guiada y exportaciones ═══
const MB_CHECKS=[
 ['bias','Respeté el sesgo HTF'],
 ['range','Operé un rango H3/H4 a favor'],
 ['confirmation','Esperé confirmación para entrar'],
 ['risk','Respeté el riesgo y el stop planificado'],
 ['fomo','Evité FOMO y entradas impulsivas'],
 ['limit','Respeté mi límite diario de trades'],
 ['plan','Seguí mi plan sin improvisar'],
 ['management','Gestioné la posición según el plan']
];
const MB_CONFLUENCES=[['gangDaily50','50% Rango de Gang Diario'],['gangDaily50SMT','50% Rango de Gang Diario + SMT']];
function mbConfluenceLabel(t,k){const v=(t.confluences||{})[k];return v==='yes'?'Sí':v==='no'?'No':'Sin evaluar';}
function mbConfluenceRows(t,i){return '<div class="mb-hint" style="margin-top:12px;color:var(--gold)">CONFLUENCIAS DEL SETUP · No afectan la disciplina</div>'+MB_CONFLUENCES.map(([k,label])=>'<div class="mb-check"><span>'+esc(label)+'</span><select aria-label="'+esc(label)+'" class="form-select mb-answer" id="mb_conf_'+k+'_'+i+'" onchange="syncDisciplineForm('+i+')">'+[['','Sin evaluar'],['yes','✓ Sí'],['no','✕ No']].map(([v,l])=>'<option value="'+v+'"'+(((t.confluences||{})[k]||'')===v?' selected':'')+'>'+l+'</option>').join('')+'</select></div>').join('');}
const MB_ERRORS=['','Entrada anticipada','Contra el sesgo HTF','Sin confirmación','FOMO','Riesgo excesivo','Moví el stop','Cerré antes de tiempo','Sobreoperación','Otro'];
function mbOptions(list,sel){return list.map(v=>'<option value="'+esc(v)+'"'+(sel===v?' selected':'')+'>'+esc(v||'Sin especificar')+'</option>').join('');}
function buildDisciplineForm(t,i){
  const c=t.discipline||{};
  let rows=MB_CHECKS.map(([k,label])=>'<div class="mb-check"><span>'+esc(label)+'</span><select class="form-select mb-answer" id="mb_'+k+'_'+i+'" onchange="syncDisciplineForm('+i+');updateMbScore('+i+')"><option value=""'+(c[k]===undefined||c[k]===''?' selected':'')+'>Sin evaluar</option><option value="yes"'+(c[k]==='yes'?' selected':'')+'>✓ Sí</option><option value="no"'+(c[k]==='no'?' selected':'')+'>✕ No</option></select></div>').join('');
  return '<section class="mb-review"><div class="mb-review-title">◈ DISCIPLINA Y CALIDAD DE EJECUCIÓN <span id="mbScore_'+i+'">'+mbScoreLabel(t)+'</span></div><p class="mb-hint">Marcá cada regla después del trade. Sin evaluar no cuenta como fallo. La rentabilidad no modifica esta puntuación.</p>'+rows+mbConfluenceRows(t,i)+
  '<div class="mb-grid"><label>Sesgo HTF<select class="form-select" id="mbHtf_'+i+'" onchange="syncDisciplineForm('+i+')">'+mbOptions(['','Alcista','Bajista','Neutral'],t.htfDirection||'')+'</select></label><label>Rango<select class="form-select" id="mbRange_'+i+'" onchange="syncDisciplineForm('+i+')">'+mbOptions(['','H3','H4','H3 + H4','Sin rango'],t.rangeTF||'')+'</select></label><label>Modelo de entrada<select class="form-select" id="mbEntry_'+i+'" onchange="syncDisciplineForm('+i+')">'+mbOptions(['','OB M5','OB M10','OB M15','FVG','CRT','Otro'],t.entryModel||'')+'</select></label><label>R:R planificado<input type="number" min="0" step="0.01" class="form-input" id="mbRR_'+i+'" value="'+esc(t.plannedRR)+'" placeholder="1.50 (para 1:1.50)" oninput="syncDisciplineForm('+i+')"></label><label>Riesgo ($)<input type="number" min="0" step="0.01" class="form-input" id="mbRisk_'+i+'" value="'+esc(t.riskAmount)+'" placeholder="25" oninput="syncDisciplineForm('+i+')"></label><label>R realizado (automático)<output class="form-input" style="display:block" id="mbActualR_'+i+'">'+mbActualRLabel(t)+'</output></label><label>Error principal<select class="form-select" id="mbError_'+i+'" onchange="syncDisciplineForm('+i+')">'+mbOptions(MB_ERRORS,t.errorTag||'')+'</select></label></div><label class="mb-full-label">Lección / mejora para el próximo trade<textarea class="form-textarea" id="mbLesson_'+i+'" placeholder="¿Qué repetir o cambiar?" oninput="syncDisciplineForm('+i+')">'+esc(t.lesson||'')+'</textarea></label></section>';
}
function syncDisciplineForm(i){
  const t=currentDayTrades[i];if(!t)return;
  t.discipline=t.discipline||{};
  MB_CHECKS.forEach(([k])=>{const el=document.getElementById('mb_'+k+'_'+i);if(el)t.discipline[k]=el.value;});
  t.confluences=t.confluences||{};
  MB_CONFLUENCES.forEach(([k])=>{const el=document.getElementById('mb_conf_'+k+'_'+i);if(el)t.confluences[k]=el.value;});
  const fields=[['mbHtf','htfDirection'],['mbRange','rangeTF'],['mbEntry','entryModel'],['mbRR','plannedRR'],['mbRisk','riskAmount'],['mbError','errorTag'],['mbLesson','lesson']];
  fields.forEach(([id,prop])=>{const el=document.getElementById(id+'_'+i);if(el)t[prop]=el.value;});
  const out=document.getElementById('mbActualR_'+i);if(out)out.textContent=mbActualRLabel(t);
}
function mbActualR(t){const risk=Number(t.riskAmount),result=Number(t.result);return t.result!==''&&t.result!=null&&Number.isFinite(result)&&Number.isFinite(risk)&&risk>0?result/risk:null;}
function mbActualRLabel(t){const r=mbActualR(t);return r===null?'N/D':(r>0?'+':'')+r.toFixed(2)+'R';}
function mbScore(t){const vals=MB_CHECKS.map(([k])=>(t.discipline||{})[k]).filter(v=>v==='yes'||v==='no');return {ok:vals.filter(v=>v==='yes').length,answered:vals.length,score:vals.length?100*vals.filter(v=>v==='yes').length/vals.length:null};}
function mbScoreLabel(t){const s=mbScore(t);return s.score===null?'Sin evaluar':s.score.toFixed(0)+'% ('+s.answered+'/'+MB_CHECKS.length+')';}
function updateMbScore(i){const el=document.getElementById('mbScore_'+i);if(el)el.textContent=mbScoreLabel(currentDayTrades[i]);}
function mbMonthTrades(y=curYear,m=curMonth){const p=y+'-'+String(m+1).padStart(2,'0')+'-';return Object.entries(data).filter(([k])=>k.startsWith(p)).sort((a,b)=>a[0].localeCompare(b[0])).flatMap(([date,entry])=>getDayActiveTrades(migrateEntry(entry)).map((t,i)=>({...t,date,tradeNumber:i+1,result:Number(t.result)||0})));}
function mbStats(trades){
 const wins=trades.filter(t=>t.result>0),losses=trades.filter(t=>t.result<0),grossProfit=wins.reduce((a,t)=>a+t.result,0),grossLoss=-losses.reduce((a,t)=>a+t.result,0),pnl=trades.reduce((a,t)=>a+t.result,0);
 const rated=trades.map(mbScore).filter(x=>x.score!==null);let cum=0,peak=0,maxDD=0;trades.forEach(t=>{cum+=t.result;peak=Math.max(peak,cum);maxDD=Math.max(maxDD,peak-cum);});
 const grouped={};trades.forEach(t=>{const k=t.setupType||'Sin setup';(grouped[k]||(grouped[k]={name:k,trades:0,wins:0,pnl:0}));grouped[k].trades++;grouped[k].pnl+=t.result;if(t.result>0)grouped[k].wins++;});
 const bestSetup=Object.values(grouped).filter(x=>x.trades>=3).sort((a,b)=>b.pnl-a.pnl)[0];
 const errors={};trades.forEach(t=>{if(t.errorTag)errors[t.errorTag]=(errors[t.errorTag]||0)+1;});
 const rules=MB_CHECKS.map(([k,label])=>({label,yes:trades.filter(t=>(t.discipline||{})[k]==='yes').length,no:trades.filter(t=>(t.discipline||{})[k]==='no').length}));
 return{count:trades.length,wins:wins.length,losses:losses.length,pnl,winRate:trades.length?100*wins.length/trades.length:0,pf:grossLoss?grossProfit/grossLoss:(grossProfit?Infinity:null),expectancy:trades.length?pnl/trades.length:0,avgWin:wins.length?grossProfit/wins.length:0,avgLoss:losses.length?grossLoss/losses.length:0,maxDD,discipline:rated.length?rated.reduce((a,s)=>a+s.score,0)/rated.length:null,rated:rated.length,bestSetup,errors,rules,rr:trades.filter(t=>Number(t.riskAmount)>0).map(t=>t.result/Number(t.riskAmount))};
}
function mbFmtPF(pf){return pf===null?'N/D':pf===Infinity?'∞':pf.toFixed(2);}
function mbReviewKey(){return 'mtj_review_v1_'+activeAccountId+'_'+curYear+'-'+String(curMonth+1).padStart(2,'0');}
function mbGetReview(){try{return JSON.parse(localStorage.getItem(mbReviewKey())||'{}');}catch(e){return {};}}
function mbReviewSummary(st){
 const errors=Object.entries(st.errors).sort((a,b)=>b[1]-a[1]);const weak=st.rules.filter(r=>r.no).sort((a,b)=>b.no-a.no);
 return ['OPERACIONES: '+st.count+' | P&L: '+fmt$(st.pnl),'Disciplina evaluada: '+st.rated+'/'+st.count+' trades; promedio: '+(st.discipline===null?'N/D':st.discipline.toFixed(0)+'%'), 'Setup más rentable (mín. 3 trades): '+(st.bestSetup?st.bestSetup.name+' ('+fmt$(st.bestSetup.pnl)+')':'Datos insuficientes'),'Errores más repetidos: '+(errors.length?errors.map(([k,v])=>k+' ('+v+')').join(', '):'Sin errores etiquetados'),'Reglas más incumplidas: '+(weak.length?weak.map(r=>r.label+' ('+r.no+')').join('; '):'Sin incumplimientos marcados'),'Lecciones registradas: '+st.count+' operaciones; consultar el journal para las notas particulares.'].join('\n');
}
function mbOpenMonthlyReview(){
 const t=mbMonthTrades(),st=mbStats(t),review=mbGetReview(),overlay=document.createElement('div');overlay.className='mb-overlay';overlay.id='mbReviewOverlay';
 const text=(id,label,placeholder)=>'<label class="mb-full-label">'+label+'<textarea id="mbReview_'+id+'" class="form-textarea" placeholder="'+placeholder+'">'+esc(review[id]||'')+'</textarea></label>';
 overlay.innerHTML='<div class="mb-dialog"><div class="mb-dialog-head"><div><strong>◈ REVISIÓN MENSUAL GUIADA</strong><p>'+curYear+'-'+String(curMonth+1).padStart(2,'0')+' · Datos de la cuenta activa</p></div><button class="btn-cancel" onclick="document.getElementById(\'mbReviewOverlay\').remove()">✕</button></div><div class="mb-auto"><strong>Resumen generado desde tus trades</strong><pre>'+esc(mbReviewSummary(st))+'</pre></div><div class="mb-review-grid">'+text('didWell','¿Qué hice bien?','Ej: Seguí mi sesgo y esperé el OB...')+text('repeatErrors','¿Qué errores repetí?','El sistema detecta etiquetas arriba; agregá contexto aquí...')+text('bestSetup','¿Qué setup me funcionó mejor?','Contrastá el dato con el tamaño de muestra...')+text('nextRule','¿Qué regla priorizaré el próximo mes?','Ej: No anticiparme a la confirmación')+text('goals','Objetivos concretos para el próximo mes','Ej: Respetar riesgo en todos los trades')+text('reflection','Conclusión personal','Qué aprendí y qué voy a mantener')+'</div><div class="mb-actions"><button class="btn-cancel" onclick="document.getElementById(\'mbReviewOverlay\').remove()">Cerrar</button><button class="btn-save" onclick="mbSaveReview()">Guardar revisión</button></div></div>';
 document.body.appendChild(overlay);overlay.addEventListener('click',e=>{if(e.target===overlay)overlay.remove();});
}
function mbSaveReview(){const r={};['didWell','repeatErrors','bestSetup','nextRule','goals','reflection'].forEach(k=>r[k]=document.getElementById('mbReview_'+k)?.value||'');try{localStorage.setItem(mbReviewKey(),JSON.stringify(r));document.getElementById('mbReviewOverlay')?.remove();toast('Revisión mensual guardada');}catch(e){alert('No se pudo guardar: '+e.message);}}
function mbReviewHTML(){const r=mbGetReview(),trades=mbMonthTrades(),st=mbStats(trades);const labels={didWell:'¿Qué hice bien?',repeatErrors:'¿Qué errores repetí?',bestSetup:'¿Qué setup funcionó mejor?',nextRule:'¿Qué regla priorizaré?',goals:'Objetivos para el próximo mes',reflection:'Conclusión personal'};return '<section class="mb-print-review"><h3>Revisión mensual guiada</h3><pre>'+esc(mbReviewSummary(st))+'</pre>'+Object.entries(labels).map(([k,label])=>'<p><strong>'+label+'</strong><br>'+esc(r[k]||'Sin completar').replace(/\n/g,'<br>')+'</p>').join('')+'<h3>Disciplina por regla</h3><table><tr><th>Regla</th><th>Sí</th><th>No</th></tr>'+st.rules.map(x=>'<tr><td>'+esc(x.label)+'</td><td>'+x.yes+'</td><td>'+x.no+'</td></tr>').join('')+'</table><p><small>Casillas sin evaluar excluidas del promedio. Datos insuficientes se indican como N/D.</small></p></section>';}
function mbPdfStatsHTML(){const s=mbStats(mbMonthTrades());return '<div class="mb-print-stats">'+[['Profit Factor',mbFmtPF(s.pf)],['Expectancy',fmt$(s.expectancy)],['Max Drawdown',fmt$(s.maxDD)],['Win Rate',s.winRate.toFixed(1)+'%'],['Disciplina',s.discipline===null?'N/D':s.discipline.toFixed(0)+'%'],['Media ganadora',fmt$(s.avgWin)],['Media perdedora',fmt$(s.avgLoss)],['R:R realizado',s.rr.length?(s.rr.reduce((a,b)=>a+b,0)/s.rr.length).toFixed(2)+'R':'N/D']].map(([k,v])=>'<div><strong>'+esc(v)+'</strong><small>'+esc(k)+'</small></div>').join('')+'</div>';
}
// Printing is still done by the browser using Save as PDF, preserving the existing UX.
const mbOriginalExportCalendarPDF=exportCalendarPDF;
exportCalendarPDF=function(){
 const oldOpen=window.open;
 try{
 window.open=function(...args){const w=oldOpen.apply(window,args);if(!w)return w;const oldWrite=w.document.write.bind(w.document);w.document.write=function(markup){markup=markup.replace('</style></head>','.mb-print-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:16px 0}.mb-print-stats>div{border:1px solid #ddd;padding:7px;display:flex;flex-direction:column}.mb-print-stats strong{font-size:14px}.mb-print-stats small{font-size:9px;color:#777}.mb-print-review{break-before:page;page-break-before:always}.mb-print-review pre{white-space:pre-wrap;font-family:Arial;font-size:11px;line-height:1.5;background:#f6f6f6;padding:10px}.mb-print-review p{margin:12px 0;font-size:11px;line-height:1.5}.mb-print-review h3{margin:14px 0 8px}.mb-print-review table{width:100%;border-collapse:collapse;font-size:10px}.mb-print-review td,.mb-print-review th{padding:5px;border:1px solid #ddd}</style></head>').replace('<div class="cal">',mbPdfStatsHTML()+'<div class="cal">').replace('<div class="footer">',mbReviewHTML()+'<div class="footer">');return oldWrite(markup);};return w;};
 return mbOriginalExportCalendarPDF();
 }finally{window.open=oldOpen;}
};
function mbMakeCsv(trades){const rows=[['Fecha','Trade','Par','Sesión','Hora entrada PY','Hora salida PY','Salida día siguiente','Duración min','Setup','HTF','Rango','Entrada','Resultado USD','Riesgo USD','R planificado','R realizado','Disciplina pct','Checks evaluados','Error','Lección','Notas',...MB_CONFLUENCES.map(x=>x[1])]];trades.forEach(t=>{const score=mbScore(t),rr=mbActualR(t)??'';rows.push([t.date,t.tradeNumber,t.pair,t.session,validTradeTime(t.entryTime),validTradeTime(t.exitTime),t.exitTime?(t.exitNextDay?'Sí':'No'):'',tradeDuration(t)??'',t.setupType,t.htfDirection,t.rangeTF,t.entryModel,t.result,t.riskAmount,t.plannedRR,rr,score.score===null?'':score.score.toFixed(0),score.answered,t.errorTag,t.lesson,t.notas,...MB_CONFLUENCES.map(([k])=>mbConfluenceLabel(t,k))]);});return '\uFEFF'+rows.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');}
function mbDownload(blob,name){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);}
// Native ZIP writer (store method, CRC32). No external libraries or servers.
function mbCrc(bytes){let crc=0xffffffff;for(const b of bytes){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return(crc^0xffffffff)>>>0;}
function mbU16(n){return[n&255,(n>>>8)&255];}function mbU32(n){return[n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255];}
function mbZip(files){const enc=new TextEncoder(),locals=[],centrals=[];let offset=0;for(const f of files){const name=enc.encode(f.name),bytes=typeof f.data==='string'?enc.encode(f.data):f.data,crc=mbCrc(bytes),size=bytes.length;const local=new Uint8Array([...mbU32(0x04034b50),...mbU16(20),...mbU16(0x0800),...mbU16(0),...mbU16(0),...mbU16(0),...mbU32(crc),...mbU32(size),...mbU32(size),...mbU16(name.length),...mbU16(0),...name]);locals.push(local,bytes);centrals.push(new Uint8Array([...mbU32(0x02014b50),...mbU16(20),...mbU16(20),...mbU16(0x0800),...mbU16(0),...mbU16(0),...mbU16(0),...mbU32(crc),...mbU32(size),...mbU32(size),...mbU16(name.length),...mbU16(0),...mbU16(0),...mbU16(0),...mbU16(0),...mbU32(0),...mbU32(offset),...name]));offset+=local.length+size;}
 const centralSize=centrals.reduce((a,b)=>a+b.length,0);const end=new Uint8Array([...mbU32(0x06054b50),...mbU16(0),...mbU16(0),...mbU16(files.length),...mbU16(files.length),...mbU32(centralSize),...mbU32(offset),...mbU16(0)]);return new Blob([...locals,...centrals,end],{type:'application/zip'});}
function mbSafeFile(s){return String(s||'trade').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,65);}
function mbHtmlTrade(t){const checks=MB_CHECKS.map(([k,label])=>'<li>'+esc(label)+': '+(t.discipline?.[k]==='yes'?'Sí':t.discipline?.[k]==='no'?'No':'Sin evaluar')+'</li>').join('');return '<!DOCTYPE html><html lang="es"><meta charset="utf-8"><title>'+t.date+' Trade '+t.tradeNumber+'</title><style>body{font-family:Arial,sans-serif;margin:32px;max-width:900px}h1{border-bottom:2px solid #111;padding-bottom:12px}p,li{line-height:1.5}.cap{margin:22px 0;page-break-inside:avoid}img{max-width:100%;max-height:650px}pre{white-space:pre-wrap}button{padding:10px}@media print{button{display:none}}</style><button onclick="print()">Guardar como PDF / Imprimir</button><h1>'+esc(t.date)+' — Trade '+t.tradeNumber+'</h1><p><b>Par:</b> '+esc(t.pair)+' | <b>Sesión:</b> '+esc(t.session)+' | <b>Resultado:</b> '+fmt$(t.result)+' | <b>Setup:</b> '+esc(t.setupType)+'</p><p><b>HTF:</b> '+esc(t.htfDirection)+' | <b>Rango:</b> '+esc(t.rangeTF)+' | <b>Entrada:</b> '+esc(t.entryModel)+' | <b>R:R planificado:</b> '+esc(t.plannedRR)+'</p><p><b>Horario Paraguay:</b> '+esc(t.entryTime||'Sin registrar')+' — '+esc(t.exitTime||'Sin registrar')+(t.exitNextDay?' (+1 día)':'')+' | Duración: '+durationLabel(tradeDuration(t))+'</p><p><b>Detalle:</b> '+esc(t.setup)+'</p><h2>Notas</h2><pre>'+esc(t.notas)+'</pre><h2>Disciplina — '+mbScoreLabel(t)+'</h2><ul>'+checks+'</ul><h2>Confluencias</h2><ul>'+MB_CONFLUENCES.map(([k,label])=>'<li>'+esc(label)+': '+mbConfluenceLabel(t,k)+'</li>').join('')+'</ul><p><b>Error:</b> '+esc(t.errorTag)+'</p><p><b>Lección:</b> '+esc(t.lesson)+'</p>'+IMG_LABELS.map((label,i)=>'<section class="cap"><h2>'+esc(label)+'</h2><p>'+esc((t.imageNotas||[])[i])+'</p>'+((t.images||[])[i]?'<img src="'+t.images[i]+'">':'<p>Sin captura</p>')+'</section>').join('')+'</html>';}
function mbChooseExport(){const el=document.createElement('div');el.id='mbExportOverlay';el.className='mb-overlay';const start=curYear+'-'+String(curMonth+1).padStart(2,'0')+'-01',end=curYear+'-'+String(curMonth+1).padStart(2,'0')+'-'+String(new Date(curYear,curMonth+1,0).getDate()).padStart(2,'0');el.innerHTML='<div class="mb-dialog mb-export-dialog"><div class="mb-dialog-head"><strong>⬇ EXPORTAR JOURNAL CON CAPTURAS</strong><button class="btn-cancel" onclick="document.getElementById(\'mbExportOverlay\').remove()">✕</button></div><p class="mb-hint">Elegí fechas. Incluye solo operaciones de esta cuenta dentro del período. ZIP descargado directamente en tu equipo.</p><div class="mb-grid"><label>Desde<input class="form-input" type="date" id="mbExportFrom" value="'+start+'"></label><label>Hasta<input class="form-input" type="date" id="mbExportTo" value="'+end+'"></label></div><p class="mb-hint">Cada trade incluye capturas originales, notas, análisis HTML listo para imprimir a PDF y datos en JSON. También se incluye CSV general. No se necesita conexión a un servidor.</p><div class="mb-actions"><button class="btn-cancel" onclick="document.getElementById(\'mbExportOverlay\').remove()">Cancelar</button><button class="btn-save" onclick="mbExportZip()">Descargar ZIP</button></div></div>';document.body.appendChild(el);el.addEventListener('click',e=>{if(e.target===el)el.remove();});}
async function mbExportZip(){const from=document.getElementById('mbExportFrom').value,to=document.getElementById('mbExportTo').value;if(!from||!to||from>to){alert('Seleccioná un intervalo de fechas válido.');return;}const trades=Object.entries(data).filter(([k])=>k>=from&&k<=to).sort((a,b)=>a[0].localeCompare(b[0])).flatMap(([date,entry])=>getDayActiveTrades(migrateEntry(entry)).map((t,i)=>({...t,date,tradeNumber:i+1,result:Number(t.result)||0})));if(!trades.length){alert('No hay operaciones en esas fechas.');return;}
 const files=[{name:'00_Estadisticas_Trades.csv',data:mbMakeCsv(trades)},{name:'00_Resumen.json',data:JSON.stringify({account:activeAccountId,from,to,stats:mbStats(trades),generatedAt:new Date().toISOString()},null,2)}];
 for(const t of trades){const folder=t.date+'/Trade_'+String(t.tradeNumber).padStart(2,'0')+'/';files.push({name:folder+'Analisis_Trade.html',data:mbHtmlTrade(t)},{name:folder+'Datos_Trade.json',data:JSON.stringify(t,null,2)});(t.images||[]).forEach((uri,i)=>{if(!uri||!uri.startsWith('data:'))return;try{const match=uri.match(/^data:([^;,]+)(?:;[^,]*)?;base64,(.*)$/s);if(!match)return;const ext=match[1].includes('png')?'png':match[1].includes('webp')?'webp':match[1].includes('jpeg')?'jpg':'bin';const b=atob(match[2]);const bytes=Uint8Array.from(b,c=>c.charCodeAt(0));files.push({name:folder+String(i+1).padStart(2,'0')+'_'+mbSafeFile(IMG_LABELS[i]||'Imagen')+'.'+ext,data:bytes});}catch(e){console.warn('Imagen omitida',e);}});}
 try{mbDownload(mbZip(files),'Mareblu_'+mbSafeFile(activeAccountId)+'_'+from+'_a_'+to+'.zip');document.getElementById('mbExportOverlay')?.remove();toast('Journal ZIP exportado: '+trades.length+' trades');}catch(e){alert('No se pudo crear el ZIP. Revisá espacio y tamaño de capturas. '+e.message);}}

function mbAxisRows(trades,prop){const groups={};trades.forEach(t=>{const k=t[prop]||'Sin registrar';if(!groups[k])groups[k]={name:k,n:0,w:0,pnl:0,discipline:[]};const g=groups[k];g.n++;g.w+=(t.result>0?1:0);g.pnl+=t.result;const s=mbScore(t);if(s.score!==null)g.discipline.push(s.score);});return Object.values(groups).sort((a,b)=>b.n-a.n);}
function mbOpenAnalytics(){
 const t=mbMonthTrades(),st=mbStats(t),el=document.createElement('div');el.className='mb-overlay';el.id='mbAnalyticsOverlay';
 const table=(label,field)=>'<h3>'+label+'</h3><table class="mb-data-table"><thead><tr><th>Condición</th><th>Trades</th><th>WR</th><th>P&L</th><th>Disciplina</th></tr></thead><tbody>'+mbAxisRows(t,field).map(x=>'<tr><td>'+esc(x.name)+'</td><td>'+x.n+'</td><td>'+(100*x.w/x.n).toFixed(0)+'%</td><td>'+fmt$(x.pnl)+'</td><td>'+(x.discipline.length?(x.discipline.reduce((a,b)=>a+b,0)/x.discipline.length).toFixed(0)+'%':'N/D')+'</td></tr>').join('')+'</tbody></table>';
 const months=Array.from({length:6},(_,i)=>{const d=new Date(curYear,curMonth-i,1);return {date:d,stats:mbStats(mbMonthTrades(d.getFullYear(),d.getMonth()))};}).reverse();
 const comparison='<h3>Comparación de los últimos 6 meses</h3><div class="mb-table-wrap"><table class="mb-data-table"><thead><tr><th>Mes</th><th>Trades</th><th>P&L</th><th>WR</th><th>PF</th><th>Disciplina</th></tr></thead><tbody>'+months.map(x=>'<tr><td>'+x.date.toLocaleDateString('es-PY',{month:'short',year:'numeric'})+'</td><td>'+x.stats.count+'</td><td>'+fmt$(x.stats.pnl)+'</td><td>'+x.stats.winRate.toFixed(0)+'%</td><td>'+mbFmtPF(x.stats.pf)+'</td><td>'+(x.stats.discipline===null?'N/D':x.stats.discipline.toFixed(0)+'%')+'</td></tr>').join('')+'</tbody></table></div>';
 el.innerHTML='<div class="mb-dialog"><div class="mb-dialog-head"><div><strong>◈ INTELIGENCIA FRACTAL Y DISCIPLINA</strong><p>'+curYear+'-'+String(curMonth+1).padStart(2,'0')+' · '+st.count+' operaciones registradas</p></div><button class="btn-cancel" onclick="this.parentNode.parentNode.parentNode.remove()">✕</button></div><div class="mb-auto"><strong>Calidad de ejecución ≠ rentabilidad</strong><pre>Disciplina: '+(st.discipline===null?'N/D':st.discipline.toFixed(0)+'%')+' ('+st.rated+' trades evaluados) | P&L: '+fmt$(st.pnl)+' | Profit Factor: '+mbFmtPF(st.pf)+'</pre></div>'+comparison+'<div class="mb-table-wrap">'+table('Dirección HTF','htfDirection')+table('Rango H3/H4','rangeTF')+table('Modelo de entrada','entryModel')+table('Setup','setupType')+table('Sesión','session')+'</div><p class="mb-hint">Estas agrupaciones muestran resultados descriptivos, no demuestran una ventaja estadística con pocas operaciones. Los trades antiguos sin clasificación aparecen como “Sin registrar”.</p></div>';document.body.appendChild(el);el.addEventListener('click',e=>{if(e.target===el)el.remove();});}

// HORARIOS — hora local de Paraguay, sin imputación de registros históricos.
function validTradeTime(v){return typeof v==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)?v:'';}
function tradeMinutes(v){return validTradeTime(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):null;}
function tradeDuration(t){const a=tradeMinutes(t.entryTime),b=tradeMinutes(t.exitTime);if(a===null||b===null)return null;const d=b-a+(t.exitNextDay?1440:0);return d>=0?d:null;}
function durationLabel(n){return n===null?'N/D':Math.floor(n/60)+'h '+n%60+'m';}
function tradeTimeFields(t,i){return '<div class="form-row"><div class="form-group"><label class="form-label" for="fEntryTime_'+i+'">Hora de entrada · PY</label><input type="time" class="form-input trade-time" id="fEntryTime_'+i+'" value="'+validTradeTime(t.entryTime)+'" oninput="syncTradeTimes('+i+')"></div><div class="form-group"><label class="form-label" for="fExitTime_'+i+'">Hora de salida · PY</label><input type="time" class="form-input trade-time" id="fExitTime_'+i+'" value="'+validTradeTime(t.exitTime)+'" oninput="syncTradeTimes('+i+')"></div></div><div class="trade-time-meta"><label><input type="checkbox" id="fExitNext_'+i+'" '+(t.exitNextDay?'checked':'')+' onchange="syncTradeTimes('+i+')"> Salida al día siguiente</label><span id="fDuration_'+i+'">Duración: '+durationLabel(tradeDuration(t))+'</span></div>';}
function syncTradeTimes(i){const t=currentDayTrades[i],a=document.getElementById('fEntryTime_'+i),b=document.getElementById('fExitTime_'+i),n=document.getElementById('fExitNext_'+i);if(!t||!a||!b||!n)return;t.entryTime=validTradeTime(a.value);t.exitTime=validTradeTime(b.value);t.exitNextDay=n.checked;const el=document.getElementById('fDuration_'+i);if(el)el.textContent='Duración: '+durationLabel(tradeDuration(t));}
function hourRows(trades,step){const groups=new Map();for(const t of trades){const m=tradeMinutes(t.entryTime);if(m===null)continue;const k=Math.floor(m/step)*step;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(t);}return [...groups.entries()].sort((a,b)=>a[0]-b[0]).map(([start,ts])=>{const s=mbStats(ts),dur=ts.map(tradeDuration).filter(v=>v!==null);return {start,...s,be:ts.filter(t=>t.result===0).length,avgR:s.rr.length?s.rr.reduce((a,b)=>a+b,0)/s.rr.length:null,duration:dur.length?Math.round(dur.reduce((a,b)=>a+b,0)/dur.length):null};});}
function hourLabel(m){return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
function hourTrades(){return viewMode==='global'?accounts.flatMap(a=>Object.entries(loadAccountData(a.id)).flatMap(([date,e])=>getDayActiveTrades(migrateEntry(e)).map(t=>({...t,_dayKey:date,result:Number(t.result),session:normalizeSessionValue(t.session)})))):getAllIndividualTrades();}
function tradeHourPanel(id){const ts=hourTrades();const select=(key,label,values)=>'<label>'+label+'<select class="form-select" id="'+id+'Hour'+key+'" onchange="refreshTradeHours(\''+id+'\')"><option value="">Todos</option>'+[...new Set(values.filter(Boolean))].sort().map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('')+'</select></label>';return '<div class="i-section-title">Rendimiento por hora de entrada · Paraguay</div><div class="hour-filters">'+select('Pair','Par',ts.map(t=>t.pair))+select('Session','Sesión',ts.map(t=>t.session))+select('Model','Modelo',ts.map(t=>t.entryModel||t.setupType))+ '<label>Intervalo<select class="form-select" id="'+id+'HourStep" onchange="refreshTradeHours(\''+id+'\')"><option value="60">60 minutos</option><option value="30">30 minutos</option></select></label><label>Período<select class="form-select" id="'+id+'HourPeriod" onchange="refreshTradeHours(\''+id+'\')"><option value="all">Histórico</option><option value="month">Mes seleccionado</option></select></label></div><div id="'+id+'HourResults">'+tradeHourResults(ts,60)+'</div>';}
function refreshTradeHours(id){const val=k=>document.getElementById(id+'Hour'+k).value;const p=val('Pair'),s=val('Session'),m=val('Model'),period=val('Period'),prefix=curYear+'-'+String(curMonth+1).padStart(2,'0')+'-';const ts=hourTrades().filter(t=>(!p||t.pair===p)&&(!s||t.session===s)&&(!m||(t.entryModel||t.setupType)===m)&&(period!=='month'||t._dayKey.startsWith(prefix)));document.getElementById(id+'HourResults').innerHTML=tradeHourResults(ts,Number(val('Step')));}
function tradeHourResults(ts,step){const rows=hourRows(ts,step),known=rows.reduce((a,r)=>a+r.count,0);const hint='<p class="mb-hint">'+known+' de '+ts.length+' trades con hora registrada · '+(ts.length-known)+' sin hora (excluidos). WR incluye BE en el denominador. Expectancy R usa solo trades con riesgo registrado. Muestras pequeñas no prueban una ventaja.</p>';if(!rows.length)return hint+'<div class="i-empty">Registrá la hora de entrada para ver estadísticas.</div>';return hint+'<div class="mb-table-wrap"><table class="i-table hour-table"><thead><tr><th>Hora PY</th><th>Trades</th><th>WR</th><th>BE ($0)</th><th>P&L</th><th>PF</th><th>Exp. $</th><th>Exp. R (n)</th><th>Duración media</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+hourLabel(r.start)+'–'+hourLabel(r.start+step)+'</td><td>'+r.count+'</td><td>'+r.winRate.toFixed(1)+'%</td><td>'+r.be+'</td><td style="color:'+(r.pnl>=0?'var(--win)':'var(--loss)')+'">'+fmt$(r.pnl)+'</td><td>'+mbFmtPF(r.pf)+'</td><td>'+fmt$(r.expectancy)+'</td><td>'+(r.avgR===null?'N/D':r.avgR.toFixed(2)+'R ('+r.rr.length+')')+'</td><td>'+durationLabel(r.duration)+'</td></tr>').join('')+'</tbody></table></div>';}

// Navegación centralizada; no modifica los datos almacenados.
function cleanExportCSV(){const trades=mbMonthTrades();if(!trades.length){toast('No hay operaciones en el mes');return;}mbDownload(new Blob(['\uFEFF',mbMakeCsv(trades)],{type:'text/csv;charset=utf-8'}),'Buraikan_'+curYear+'-'+String(curMonth+1).padStart(2,'0')+'.csv');}
const cleanMenus=[...document.querySelectorAll('.clean-menu')];
cleanMenus.forEach(menu=>{menu.addEventListener('toggle',()=>{if(menu.open)cleanMenus.forEach(other=>{if(other!==menu)other.open=false;});});menu.addEventListener('click',e=>{if(e.target.closest('button'))menu.open=false;});});
document.addEventListener('click',e=>{if(!e.target.closest('.clean-menu'))cleanMenus.forEach(m=>m.open=false);});
document.addEventListener('keydown',e=>{if(e.key==='Escape')cleanMenus.forEach(m=>m.open=false);});

// SHADOW SYSTEM 2.0 — datos globales, independientes del balance de las cuentas.
const SHADOW_KEY='mtj_shadow_v2',SHADOW_LEGACY='mtj_rank_withdrawals_v1';
const SHADOW_RULES=['Respeté el riesgo establecido','Respeté el límite de operaciones diarias','Solo ejecuté setups válidos','Documenté todas las operaciones','Realicé la revisión semanal'];
const SHADOW_RANKS=[['E','Initiate'],['D','Operator'],['C','Funded Trader'],['B','Consistent Trader'],['A','Elite Trader'],['S','Shadow Monarch']];
let shadowTab='overview';
function shadowToday(){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Asuncion',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).reduce((a,p)=>(a[p.type]=p.value,a),{});}
function shadowDate(){const d=shadowToday();return d.year+'-'+d.month+'-'+d.day;}
function shadowMonday(date){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10);}
function shadowMonthShift(month,n){const d=new Date(month+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,7);}
function shadowRead(){const raw=localStorage.getItem(SHADOW_KEY);if(raw){const s=JSON.parse(raw);return {...s,ledger:s.ledger||[],weeks:s.weeks||{},months:s.months||{},history:s.history||[],approved:s.approved||[],settings:s.settings||{},legacySeen:s.legacySeen||[]};}return {ledger:[],weeks:{},months:{},history:[],approved:[],settings:{},legacySeen:[]};}
function shadowSave(s){try{localStorage.setItem(SHADOW_KEY,JSON.stringify(s));return true;}catch(e){alert('No se pudo guardar Evolución. Revisá el espacio del navegador y exportá un backup.');return false;}}
function shadowMoney(n){return '$'+Number(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});}
function shadowLegacy(){try{const x=JSON.parse(localStorage.getItem(SHADOW_LEGACY)||'[]');return Array.isArray(x)?x:null;}catch(e){return null;}}
function shadowStats(s){const today=shadowDate(),month=today.slice(0,7),rows=s.ledger.filter(r=>r.date<=today),p=rows.filter(r=>r.kind==='payout'),c=rows.filter(r=>r.kind==='cost');const sum=rs=>rs.reduce((a,r)=>a+Number(r.amount),0),total=sum(p),cost=sum(c),monthly={};for(const r of rows){const m=r.date.slice(0,7);monthly[m]=(monthly[m]||0)+(r.kind==='payout'?Number(r.amount):-Number(r.amount));}const closed=Object.entries(s.months).filter(([m,v])=>m<month&&v.pnl!==''&&Number.isFinite(Number(v.pnl)));const profitable=closed.filter(([,v])=>Number(v.pnl)>0).length;let streak=0;for(let m=shadowMonthShift(month,-1);s.months[m]&&s.months[m].pnl!==''&&Number(s.months[m].pnl)>0;m=shadowMonthShift(m,-1))streak++;let cashStreak=0;const expenses=Number(s.settings.expenses)||0;if(expenses>0)for(let m=shadowMonthShift(month,-1);monthly[m]>=expenses;m=shadowMonthShift(m,-1))cashStreak++;const perfect=Object.entries(s.weeks).filter(([,v])=>v.answers?.length===5&&v.answers.every(x=>x===true)).map(([k])=>k).sort();let perfectStreak=0,run=0,prev=null;for(const k of perfect){run=prev&&(Date.parse(k)-Date.parse(prev)===604800000)?run+1:1;perfectStreak=Math.max(run,perfectStreak);prev=k;}return {total,cost,net:total-cost,count:p.length,biggest:Math.max(0,...p.map(r=>Number(r.amount))),monthPayout:sum(p.filter(r=>r.date.startsWith(month))),profitable,streak,perfectStreak,cashStreak,monthly,capital:accounts.filter(a=>a.tipo==='funded'&&a.estado==='activa').reduce((n,a)=>n+Number(a.balanceInicial||0),0)};}
function shadowQualifies(s,z){const conditions=[true,s.approved.length>0,z.total>0,z.total>=5000&&z.profitable>=3,z.total>=25000&&z.streak>=6,z.total>=100000&&z.streak>=12];let rank=0;for(let i=1;i<conditions.length&&conditions[i];i++)rank=i;return rank;}
function shadowAdvance(s,z){let old=Math.max(0,...s.history.map(h=>Number(h.rank)||0)),now=shadowQualifies(s,z);for(let i=old+1;i<=now;i++)s.history.push({rank:i,date:shadowDate()});if(now>old)shadowSave(s);return Math.max(old,now);}
function shadowOpen(){document.getElementById('shadowPanel').classList.add('open');shadowTab='overview';shadowRender();}
function shadowClose(){document.getElementById('shadowPanel').classList.remove('open');}
function shadowSwitch(t){shadowTab=t;shadowRender();}
function shadowRender(){const el=document.getElementById('shadowContent');try{const s=shadowRead(),z=shadowStats(s),rank=shadowAdvance(s,z);document.getElementById('shadowTabs').innerHTML=[['overview','Resumen'],['cash','Retiros y costes'],['weekly','Disciplina semanal'],['monthly','Evaluación mensual'],['milestones','Hitos']].map(([k,n])=>`<button class="intel-tab ${shadowTab===k?'active':''}" onclick="shadowSwitch('${k}')">${n}</button>`).join('');el.innerHTML=({overview:()=>shadowOverview(s,z,rank),cash:()=>shadowCash(s,z),weekly:()=>shadowWeekly(s,shadowMonday(new Date(Date.parse(shadowDate())-7*86400000).toISOString().slice(0,10))),monthly:()=>shadowMonthly(s,shadowMonthShift(shadowDate().slice(0,7),-1)),milestones:()=>shadowMilestones(s,z,rank)})[shadowTab]();}catch(e){el.textContent='No fue posible leer los datos de Evolución. No se han reiniciado. Exportá un backup.';console.error(e);}}
function shadowKpi(label,val){return `<div class="shadow-kpi"><small>${label}</small><strong>${val}</strong></div>`;}
function shadowOverview(s,z,rank){return `<div class="shadow-rank"><small>RANGO HISTÓRICO · ${SHADOW_RANKS[rank][0]}</small><h2>${SHADOW_RANKS[rank][1]}</h2><p>Ascensos acumulativos. Sin EXP ni obligación de operar.</p></div><div class="shadow-grid">${shadowKpi('Retiros históricos',shadowMoney(z.total))}${shadowKpi('Retirado este mes',shadowMoney(z.monthPayout))}${shadowKpi('Costes pagados',shadowMoney(z.cost))}${shadowKpi('Flujo neto real',shadowMoney(z.net))}${shadowKpi('Mayor retiro',shadowMoney(z.biggest))}${shadowKpi('Retiros recibidos',z.count)}${shadowKpi('Meses rentables cerrados',z.profitable)}${shadowKpi('Racha rentable actual',z.streak+' meses')}</div><p class="mb-hint">Datos globales de todas las cuentas. Retiros netos recibidos menos costes registrados; no es P&L ni rentabilidad fiscal. Meses rentables: evaluaciones manuales cerradas, sin mezclar challenges.</p>`;}
function shadowCash(s,z){const opts=accounts.map(a=>`<option value="${esc(a.label||a.broker||a.id)}"></option>`).join('');const legacy=shadowLegacy();return `<div class="shadow-grid">${shadowKpi('Recibido',shadowMoney(z.total))}${shadowKpi('Costes',shadowMoney(z.cost))}${shadowKpi('Neto',shadowMoney(z.net))}</div><form class="shadow-form" onsubmit="shadowAddCash(event)"><label>Tipo<select class="form-select" name="kind"><option value="payout">Retiro cobrado</option><option value="cost">Coste pagado</option></select></label><label>Fecha<input class="form-input" name="date" type="date" required max="${shadowDate()}" value="${shadowDate()}"></label><label>Firma / cuenta<input class="form-input" name="account" list="shadowAccounts" required><datalist id="shadowAccounts">${opts}</datalist></label><label>Importe USD recibido / pagado<input class="form-input" type="number" name="amount" min="0.01" step="0.01" required></label><label>Nota / comisión incluida<input class="form-input" name="note" placeholder="Importe final, sin duplicar comisiones"></label><button class="btn-save" type="submit">Registrar</button></form><p class="mb-hint">Solo dinero efectivamente recibido o pagado. Para retiros, ingresá el importe después de comisiones.</p>${legacy&&legacy.length?`<button class="hdr-btn" onclick="shadowShowLegacy()">Revisar ${legacy.length} retiros antiguos</button><div id="shadowLegacyBox"></div>`:localStorage.getItem(SHADOW_LEGACY)?'<p class="mb-hint">Existe un registro antiguo de formato no reconocido o vacío. Se conserva en backup.</p>':''}<div class="mb-table-wrap"><table class="i-table"><thead><tr><th>Fecha</th><th>Tipo</th><th>Cuenta</th><th>USD</th><th>Nota</th><th></th></tr></thead><tbody>${s.ledger.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(r=>`<tr><td>${esc(r.date)}</td><td>${r.kind==='payout'?'Retiro':'Coste'}</td><td>${esc(r.account)}</td><td>${shadowMoney(r.amount)}</td><td>${esc(r.note)}</td><td><button class="hdr-btn" onclick="shadowRemoveCash('${esc(r.id)}')">Eliminar</button></td></tr>`).join('')||'<tr><td colspan="6">Sin registros</td></tr>'}</tbody></table></div>`;}
function shadowAddCash(e){e.preventDefault();const f=new FormData(e.target),amount=Number(f.get('amount')),date=f.get('date');if(!(amount>0&&Number.isFinite(amount))||!date||date>shadowDate())return;const s=shadowRead();s.ledger.push({id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),kind:f.get('kind'),date,account:f.get('account').trim(),amount,note:f.get('note').trim()});if(shadowSave(s))shadowRender();}
function shadowRemoveCash(id){if(!confirm('¿Eliminar este movimiento? Los rangos históricos se mantienen.'))return;const s=shadowRead();s.ledger=s.ledger.filter(r=>r.id!==id);if(shadowSave(s))shadowRender();}
function shadowShowLegacy(){const x=shadowLegacy(),s=shadowRead();document.getElementById('shadowLegacyBox').innerHTML=x.map((r,i)=>`<div class="shadow-legacy"><pre>${esc(JSON.stringify(r,null,2))}</pre>${s.legacySeen.includes(i)?'Revisado':`<button class="hdr-btn" onclick="shadowImportLegacy(${i})">Confirmar e importar</button>`}</div>`).join('');}
function shadowImportLegacy(i){const r=shadowLegacy()?.[i],s=shadowRead();if(!r||s.legacySeen.includes(i))return;const amount=Number(prompt('Confirmá el importe neto en USD:',r.amount??r.monto??r.usd??''));if(!(amount>0&&Number.isFinite(amount)))return;const date=prompt('Fecha real del cobro (AAAA-MM-DD):',String(r.date??r.fecha??'').slice(0,10));if(!date||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||date>shadowDate())return;const account=prompt('Firma / cuenta:',r.account??r.firma??r.broker??'');if(!account)return;s.ledger.push({id:'legacy-'+i,kind:'payout',amount,date,account,note:'Importado del registro anterior'});s.legacySeen.push(i);if(shadowSave(s))shadowRender();}
function shadowWeekly(s,date){const v=s.weeks[date]||{},end=new Date(date+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+6);const closed=end.toISOString().slice(0,10)<shadowDate(),score=v.answers?.length===5?String(v.answers.filter(Boolean).length*20)+'%':'Sin evaluar';return `<div class="shadow-period"><label>Semana (lunes)<input class="form-input" type="date" value="${date}" max="${shadowDate()}" onchange="shadowSelectWeek(this.value)"></label><strong>${score}</strong></div><p class="mb-hint">${date} a ${end.toISOString().slice(0,10)} · ${closed?'Semana cerrada':'Semana en curso. Se puede revisar al finalizar.'} · Sin trades también puede ser perfecta.</p><form class="shadow-form shadow-audit" onsubmit="shadowSaveWeek(event,'${date}')">${SHADOW_RULES.map((r,i)=>`<label>${r}<select class="form-select" name="r${i}" required><option value="">Sin evaluar</option><option value="yes" ${v.answers?.[i]===true?'selected':''}>Sí</option><option value="no" ${v.answers?.[i]===false?'selected':''}>No</option></select></label>`).join('')}<label>Aprendizaje / ajuste<textarea class="form-input" name="note">${esc(v.note)}</textarea></label><button class="btn-save" type="submit" ${closed?'':'disabled'}>Guardar auditoría</button></form><div class="i-section-title">Historial semanal</div>${Object.entries(s.weeks).sort((a,b)=>b[0].localeCompare(a[0])).map(([k,w])=>`<div class="shadow-row"><span>${k} · ${w.answers.filter(Boolean).length*20}%</span><button class="hdr-btn" onclick="shadowSelectWeek('${k}')">Revisar</button></div>`).join('')||'<p class="mb-hint">Sin auditorías guardadas.</p>'}`;}
function shadowSelectWeek(date){if(!date||date>shadowDate())return;document.getElementById('shadowContent').innerHTML=shadowWeekly(shadowRead(),shadowMonday(date));}
function shadowSaveWeek(e,date){e.preventDefault();const end=new Date(date+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+6);if(end.toISOString().slice(0,10)>=shadowDate())return;const f=new FormData(e.target),a=SHADOW_RULES.map((_,i)=>f.get('r'+i));if(a.some(v=>v!=='yes'&&v!=='no'))return;const s=shadowRead();s.weeks[date]={answers:a.map(v=>v==='yes'),note:f.get('note')};if(shadowSave(s))shadowSelectWeek(date);}
const SHADOW_MONTH_RULES=[['Disciplina operativa',30],['Gestión de riesgo',30],['Calidad de ejecución',20],['Registro y revisión',20]];
function shadowGrade(n){return n>=95?'S':n>=85?'A':n>=75?'B':n>=60?'C':'D';}
function shadowMonthly(s,m){const v=s.months[m]||{},closed=m<shadowDate().slice(0,7),score=v.scores?.length===4?v.scores.reduce((n,x,i)=>n+x*SHADOW_MONTH_RULES[i][1]/100,0):null;return `<div class="shadow-period"><label>Mes<input type="month" class="form-input" value="${m}" max="${shadowDate().slice(0,7)}" onchange="shadowSelectMonth(this.value)"></label><strong>${score===null?'Sin evaluar':shadowGrade(score)+' · '+score.toFixed(1)+'/100'}</strong></div><p class="mb-hint">Evaluación manual de 0 a 100 por criterio, independiente de la rentabilidad. Solo se guardan meses cerrados.</p><form class="shadow-form shadow-audit" onsubmit="shadowSaveMonth(event,'${m}')">${SHADOW_MONTH_RULES.map(([n,w],i)=>`<label>${n} · ${w}%<input type="number" min="0" max="100" step="1" required class="form-input" name="s${i}" value="${v.scores?.[i]??''}"></label>`).join('')}<label>P&L neto del mes en USD (funded / personal)<input type="number" step="0.01" class="form-input" name="pnl" value="${v.pnl??''}" placeholder="Vacío si no hay datos"></label><label>Conclusión<textarea class="form-input" name="note">${esc(v.note)}</textarea></label><button class="btn-save" type="submit" ${closed?'':'disabled'}>Guardar evaluación</button></form><div class="i-section-title">Historial mensual</div>${Object.entries(s.months).sort((a,b)=>b[0].localeCompare(a[0])).map(([k,w])=>`<div class="shadow-row"><span>${k} · ${shadowGrade(w.scores.reduce((n,x,i)=>n+x*SHADOW_MONTH_RULES[i][1]/100,0))} · ${w.pnl===''?'P&L N/D':fmt$(Number(w.pnl))}</span><button class="hdr-btn" onclick="shadowSelectMonth('${k}')">Revisar</button></div>`).join('')||'<p class="mb-hint">Sin evaluaciones guardadas.</p>'}`;}
function shadowSelectMonth(m){if(!/^\d{4}-\d{2}$/.test(m)||m>shadowDate().slice(0,7))return;document.getElementById('shadowContent').innerHTML=shadowMonthly(shadowRead(),m);}
function shadowSaveMonth(e,m){e.preventDefault();if(m>=shadowDate().slice(0,7))return;const f=new FormData(e.target),scores=SHADOW_MONTH_RULES.map((_,i)=>Number(f.get('s'+i)));if(scores.some(x=>!Number.isFinite(x)||x<0||x>100))return;const pnl=f.get('pnl');if(pnl!==''&&!Number.isFinite(Number(pnl)))return;const s=shadowRead();s.months[m]={scores,pnl,note:f.get('note')};if(shadowSave(s)){shadowAdvance(s,shadowStats(s));shadowSelectMonth(m);}}
function shadowMilestones(s,z,rank){const req=['Construir y documentar el sistema','Primer challenge aprobado','Primer retiro recibido','USD 5.000 retirados + 3 meses rentables','USD 25.000 retirados + 6 meses rentables consecutivos','USD 100.000 retirados + 12 meses rentables consecutivos'];const salary=Number(s.settings.salary)||0,expenses=Number(s.settings.expenses)||0;const achievements=[['First Blood',z.count>0],['Discipline Master',z.perfectStreak>=4],['Consistency',z.streak>=3],['Self Sustaining',z.cost>0&&z.net>=0],['Salary Breaker',salary>0&&Object.values(z.monthly).some(x=>x>=salary)],['Financial Freedom',z.cashStreak>=6],['Capital Manager',z.capital>=100000],['Millionaire Operator',z.capital>=1000000]];return `<div class="i-section-title">Rangos profesionales</div>${SHADOW_RANKS.map(([r,n],i)=>`<div class="shadow-row"><div><strong>${r} · ${n}</strong><small>${req[i]}</small></div><span class="${rank>=i?'shadow-earned':''}">${rank>=i?'Alcanzado':'Pendiente'}</span></div>`).join('')}<div class="i-section-title">Challenge aprobado · registro manual</div><form class="shadow-form" onsubmit="shadowApprove(event)"><label>Firma / cuenta<input name="account" class="form-input" required></label><label>Fecha<input name="date" type="date" class="form-input" required max="${shadowDate()}" value="${shadowDate()}"></label><button class="btn-save" type="submit">Registrar aprobación</button></form>${s.approved.map(r=>`<div class="shadow-row">${esc(r.date)} · ${esc(r.account)}</div>`).join('')}<div class="i-section-title">Hitos</div>${achievements.map(([n,ok])=>`<div class="shadow-row"><span>${n}</span><span class="${ok?'shadow-earned':''}">${ok?'Cumplido':'Pendiente'}</span></div>`).join('')}<p class="mb-hint">Hitos calculados con registros actuales; capital nominal de cuentas funded activas. Libertad financiera: seis meses cerrados consecutivos con flujo neto suficiente. No garantiza ingresos futuros.</p><form class="shadow-form" onsubmit="shadowSettings(event)"><label>Salario mensual equivalente USD<input name="salary" type="number" min="0" step="0.01" class="form-input" value="${salary||''}"></label><label>Gastos mensuales objetivo USD<input name="expenses" type="number" min="0" step="0.01" class="form-input" value="${expenses||''}"></label><button class="btn-save" type="submit">Guardar objetivos</button></form><div class="i-section-title">Historial de ascensos</div>${s.history.map(h=>`<div class="shadow-row">${esc(h.date)} · ${SHADOW_RANKS[h.rank]?.join(' — ')||'Rango'}</div>`).join('')||'<p class="mb-hint">Rango inicial E.</p>'}`;}
function shadowApprove(e){e.preventDefault();const f=new FormData(e.target),s=shadowRead(),date=f.get('date'),account=f.get('account').trim();if(!account||!date||date>shadowDate())return;if(!s.approved.some(r=>r.date===date&&r.account===account))s.approved.push({date,account});if(shadowSave(s))shadowRender();}
function shadowSettings(e){e.preventDefault();const f=new FormData(e.target),s=shadowRead();s.settings={salary:Number(f.get('salary'))||0,expenses:Number(f.get('expenses'))||0};if(shadowSave(s))shadowRender();}
document.addEventListener('keydown',e=>{if(e.key==='Escape')shadowClose();});

// V7 Batcave — calculadora independiente; no escribe en localStorage ni en trades.
(function initExecutionCalculator(){
  function init(){
    const panel=document.getElementById('executionCalc');if(!panel)return;
    const el=id=>document.getElementById(id);
    const ids=['execAsset','execRisk','execSL','execTP'];
    const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
    let copyValue='';
    function calculate(){
      const asset=el('execAsset').value, index=asset==='NAS100'||asset==='US500',mult=index?1:10,unit=index?'puntos':'pips';
      el('execUnitSL').textContent=unit;el('execUnitTP').textContent=unit;
      el('execContract').textContent=index?(asset==='US500'?'US500 CFD: $1 por punto / lote':'NAS CFD: $1 por punto / lote (según tu especificación)'):'Forex: $10 por pip / lote';
      const [risk,sl,tp]=ids.slice(1).map(id=>el(id).value.trim()===''?NaN:Number(el(id).value));
      const costs=0,step=0.01;
      copyValue='';el('execCopy').disabled=true;
      for(const id of ['execLot','execLoss','execGain','execRR'])el(id).textContent='—';
      el('execNotice').textContent='';
      if(![risk,sl,tp,costs,step].every(Number.isFinite)||risk<=0||sl<=0||tp<0||costs<0||costs>=risk||step<0.001){el('execNotice').textContent='Revisá riesgo, SL y TP.';return;}
      const raw=(risk-costs)/(sl*mult),q=raw/step;
      if(!Number.isFinite(q)||q>Number.MAX_SAFE_INTEGER){el('execNotice').textContent='Valores fuera de rango.';return;}
      const decimals=Math.min(10,Math.max(0,(String(step).split('.')[1]||'').length));
      let lot=Number((Math.floor(q+1e-10)*step).toFixed(decimals));
      if(lot*sl*mult+costs>risk+1e-8)lot=Number(Math.max(0,lot-step).toFixed(decimals));
      el('execRR').textContent='1:'+ (tp/sl).toFixed(2);
      if(lot<step||lot<=0){el('execLot').textContent=(0).toFixed(decimals);el('execNotice').textContent='El lote mínimo supera el riesgo disponible. No ejecutar.';return;}
      const loss=lot*sl*mult+costs,gain=lot*tp*mult;
      if(!Number.isFinite(loss)||!Number.isFinite(gain)){el('execNotice').textContent='Valores fuera de rango.';return;}
      copyValue=lot.toFixed(decimals);el('execLot').textContent=copyValue;
      el('execLoss').textContent='−'+money(loss);el('execGain').textContent='+'+money(gain);el('execCopy').disabled=false;
    }
    ids.forEach(id=>{el(id).addEventListener('input',calculate);el(id).addEventListener('change',calculate);});
    el('execCopy').addEventListener('click',async()=>{if(!copyValue)return;try{await navigator.clipboard.writeText(copyValue);el('execNotice').textContent='Lotaje copiado.';}catch(e){el('execNotice').textContent='No se pudo copiar. Lotaje: '+copyValue;}});
    calculate();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
