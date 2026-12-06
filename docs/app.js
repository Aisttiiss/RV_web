(() => {
'use strict';
const $ = id => document.getElementById(id);
const cfg = window.REISOVEDLYS_CONFIG || {};
const client = cfg.supabaseUrl && cfg.supabasePublishableKey && window.supabase ?
 window.supabase.createClient(cfg.supabaseUrl, cfg.supabasePublishableKey) : null;
let user = null, allRuns = [], currentDate = '', shift = [], shiftId = null, saved = [], page = 0;
let period = 'all';
const selected = new Set();
const pageSize = 100;
const routes = new Map();
function info(id, s) { $(id).textContent = s; }
function clean(s, n=120){return String(s??'').trim().slice(0,n)}
function fmt(t){const x=Number(t);return `${String(Math.floor(x/3600)).padStart(2,'0')}:${String(Math.floor(x/60)%60).padStart(2,'0')}`}
function litDate(){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Vilnius',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-')}
function key(r){return [r.route, r.departure, r.first, r.last, r.id].join('|')}
function normalize(r){return {id:clean(r.id,150),route:clean(r.route,35),label:clean(r.label,250),first:clean(r.first,150),last:clean(r.last,150),departure:Number(r.departure),originName:clean(r.originName,150),terminalName:clean(r.terminalName,150)}}
function safeRun(r){return r&&/^([ATM])\s+\S+/.test(r.route)&&Number.isInteger(r.departure)&&r.departure>=0&&r.departure<=172800}
function noticeError(id,e){info(id, (e && e.message) || String(e))}
function configureAuth(){if(!client){info('authMessage','Prisijungimas dar nesukonfigūruotas. Užpildykite docs/config.js „Supabase“ viešais nustatymais. Tvarkaraštis veikia ir neprisijungus.');return}
 client.auth.onAuthStateChange((event, session)=>{user=session?.user||null;updateSession();if(event==='PASSWORD_RECOVERY'){$('authCard').hidden=false;$('recoveryPanel').hidden=false;info('authMessage','Įrašykite naują slaptažodį.')}setTimeout(()=>loadSaved().catch(e=>noticeError('shiftMessage',e)),0)});
 client.auth.getUser().then(({data,error})=>{if(error)return; user=data.user;updateSession();loadSaved()}).catch(console.error)
}
function updateSession(){info('userLabel',user?.email||'Neprisijungta');$('logout').hidden=!user;$('authCard').hidden=!!user}
async function loginAction(method){if(!client){info('authMessage','Pirmiausia nustatykite „Supabase“ parametrus config.js');return}
 const email=$('email').value.trim(), password=$('password').value;
 if(!email.includes('@')){info('authMessage','Įveskite teisingą el. paštą');return}
 if(method!=='reset' && password.length<8){info('authMessage','Slaptažodis turi būti bent 8 simbolių');return}
 try{let result;
 if(method==='signup')result=await client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}});
 else if(method==='login')result=await client.auth.signInWithPassword({email,password});
 else result=await client.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
 if(result.error)throw result.error;
 info('authMessage',method==='signup'?'Registracija pateikta. Jei įjungtas patvirtinimas, patikrinkite el. paštą.':method==='reset'?'Slaptažodžio atkūrimo nuoroda išsiųsta, jei toks el. paštas registruotas.':'Prisijungta.');
 }catch(e){noticeError('authMessage',e)}
}
async function loadDate(date){ currentDate=date;page=0;selected.clear();info('feedStatus','Kraunamas '+date+' tvarkaraštis…');
 try{const response=await fetch('data/'+encodeURIComponent(date)+'.json?cache='+Math.floor(Date.now()/3600000), {cache:'no-cache'});
 if(!response.ok)throw Error('Šios dienos tvarkaraštis dar neparuoštas ('+response.status+'). Paleiskite GitHub Actions GTFS atnaujinimą.');
 const payload=await response.json();
 if(payload.date!==date||!Array.isArray(payload.runs))throw Error('Neteisingas GTFS duomenų formatas');
 allRuns=payload.runs.filter(safeRun);
 info('feedStatus', `${date} · ${allRuns.length} išvykimų · atnaujinta ${new Date(payload.generatedAt).toLocaleString('lt-LT')}`);
 populateRoutes();renderResults();
 }catch(e){allRuns=[];populateRoutes();renderResults();noticeError('feedStatus',e)}
}
function routeCompare(a,b){const [x,num]=a.split(' '),[y,num2]=b.split(' ');if(x!==y)return x.localeCompare(y);return num.localeCompare(num2,'lt',{numeric:true})}
function populateRoutes(){const old=$('route').value;routes.clear();for(const r of allRuns)routes.set(r.route,(routes.get(r.route)||0)+1);
 $('route').replaceChildren(new Option('Pasirinkite maršrutą',''),...Array.from(routes.keys()).sort(routeCompare).map(r=>new Option(r+' ('+routes.get(r)+')',r)));
 if(routes.has(old))$('route').value=old;populateDirections()}
function populateDirections(){const route=$('route').value,old=$('direction').value;
 const dirs=new Map();for(const r of allRuns.filter(r=>r.route===route)){
 const k=[r.first,r.last].join('|');let d=dirs.get(k);if(!d)dirs.set(k,d={origin:r.originName,terminal:r.terminalName,count:0});d.count++;
 }
 $('direction').replaceChildren(new Option('Visos kryptys ir pradinės stotelės',''),...Array.from(dirs.entries()).sort((a,b)=>b[1].count-a[1].count).map(([k,d])=>new Option(`${d.terminal||'?'} · iš ${d.origin||'?'} (${d.count})`,k)));
 if(dirs.has(old))$('direction').value=old;page=0;renderResults()}
function filtered(){const route=$('route').value, dir=$('direction').value,q=$('search').value.toLocaleLowerCase('lt').trim();
 if(!route)return[];
 return allRuns.filter(r=>r.route===route&&(!dir||[r.first,r.last].join('|')===dir)&&
 (period==='all'||(r.departure>=Number(period.split('-')[0])*3600&&r.departure<Number(period.split('-')[1])*3600))&&
 (!q||[r.originName,r.terminalName,r.headsign,r.routeName,fmt(r.departure)].some(v=>(v||'').toLocaleLowerCase('lt').includes(q))))}
function renderResults(){const rows=filtered(),pages=Math.max(1,Math.ceil(rows.length/pageSize));page=Math.min(Math.max(0,page),pages-1);
 $('results').replaceChildren();info('filterStatus', rows.length ? `${rows.length} reisų pagal filtrą. Pažymėta: ${selected.size}.` :'Pagal pasirinktus filtrus reisų nerasta.');
 for(const r of rows.slice(page*pageSize,(page+1)*pageSize)){
  const box=document.createElement('div');box.className='result';const check=document.createElement('input');check.type='checkbox';check.checked=selected.has(key(r));
  check.setAttribute('aria-label','Pažymėti '+r.route+' '+fmt(r.departure));check.addEventListener('change',()=>{check.checked?selected.add(key(r)):selected.delete(key(r));info('filterStatus',`${rows.length} reisų pagal filtrą. Pažymėta: ${selected.size}.`)});
  const label=document.createElement('label');const primary=document.createElement('span');primary.className='route';primary.textContent=fmt(r.departure)+' · '+r.route;
  const other=document.createElement('small');other.textContent=`${r.originName||'?'} → ${r.terminalName||'?'}${r.headsign?' · '+r.headsign:''}`;
  label.append(primary,other);label.addEventListener('click',()=>{check.checked=!check.checked;check.dispatchEvent(new Event('change'))});box.append(check,label);$('results').append(box)
 }
 info('pageInfo',`${page+1} / ${pages}`);$('prev').disabled=page===0;$('next').disabled=page>=pages-1;
}
function renderPeriod(){let root=$('periods');root.replaceChildren();for(const [v,t] of [['all','Visi'],['0-6','00–06'],['6-10','06–10'],['10-14','10–14'],['14-18','14–18'],['18-24','18–24'],['24-48','Po vidurnakčio']]){
 const b=document.createElement('button');b.textContent=t;b.className=period===v?'active':'';b.addEventListener('click',()=>{period=v;page=0;renderPeriod();renderResults()});root.append(b)}}
function renderShift(){shift.sort((a,b)=>a.departure-b.departure||a.route.localeCompare(b.route));info('shiftCount',shift.length+' reisų');$('shiftItems').replaceChildren();
 if(!shift.length){const e=document.createElement('div');e.className='empty';e.textContent='Pamaina tuščia – pasirink reisus iš tvarkaraščio.';$('shiftItems').append(e);return}
 shift.forEach((r,i)=>{const div=document.createElement('div');div.className='shift-row';const time=document.createElement('span');time.className='time';time.textContent=fmt(r.departure);
 const main=document.createElement('div');main.className='main';const strong=document.createElement('span');strong.className='route';strong.textContent=r.route;const small=document.createElement('small');small.textContent=(r.originName||'?')+' → '+(r.terminalName||'?');main.append(strong,small);
 const remove=document.createElement('button');remove.className='ghostDark';remove.textContent='Šalinti';remove.addEventListener('click',()=>{shift.splice(i,1);renderShift()});div.append(time,main,remove);$('shiftItems').append(div)})}
function addSelected(){const indices=new Set(selected);let count=0;for(const r of allRuns){if(indices.has(key(r))&&!shift.some(x=>key(x)===key(r))){shift.push(normalize(r));count++}}selected.clear();renderShift();renderResults();info('shiftMessage',`Įtraukta reisų: ${count}`)}
async function loadSaved(){saved=[];if(!client||!user){renderSaved();return}
 const {data,error}=await client.from('shift_sets').select('id,name,shift_date,runs,updated_at').order('updated_at',{ascending:false}).limit(150);
 if(error)throw error;saved=data||[];renderSaved()}
function renderSaved(){$('savedShifts').replaceChildren();if(!saved.length){let d=document.createElement('div');d.className='empty';d.textContent='Išsaugotų pamainų dar nėra.';$('savedShifts').append(d);return}
 for(const x of saved){const row=document.createElement('div');row.className='stored-row';const main=document.createElement('div');main.className='main';const a=document.createElement('strong');a.textContent=x.name;const s=document.createElement('small');s.textContent=x.shift_date+' · '+x.runs.length+' reisų';main.append(a,s);
 const load=document.createElement('button');load.className='secondary';load.textContent='Atidaryti';load.addEventListener('click',()=>{shift=x.runs.map(normalize).filter(safeRun);shiftId=x.id;$('shiftName').value=x.name;$('date').value=x.shift_date;loadDate(x.shift_date);renderShift();info('shiftMessage','Pamaina atidaryta')});
 const del=document.createElement('button');del.className='ghostDark';del.textContent='Ištrinti';del.addEventListener('click',async()=>{if(!confirm('Ištrinti pamainą „'+x.name+'“?'))return;try{const {error}=await client.from('shift_sets').delete().eq('id',x.id);if(error)throw error;if(shiftId===x.id)shiftId=null;await loadSaved()}catch(e){noticeError('shiftMessage',e)}});
 row.append(main,load,del);$('savedShifts').append(row)}}
async function saveShift(){if(!user||!client){info('shiftMessage','Prisijunkite, jei norite saugoti pamainas debesijoje. JSON eksportas veikia ir be prisijungimo.');return}
 const name=clean($('shiftName').value,100);if(!name){info('shiftMessage','Įrašykite pamainos pavadinimą');return}if(!shift.length){info('shiftMessage','Pirmiausia pridėkite reisus');return}
 const payload={user_id:user.id,name,shift_date:$('date').value,runs:shift.map(normalize)};
 try{let result=shiftId?await client.from('shift_sets').update(payload).eq('id',shiftId).select('id').single():await client.from('shift_sets').upsert(payload,{onConflict:'user_id,name,shift_date'}).select('id').single();
 if(result.error)throw result.error;shiftId=result.data.id;info('shiftMessage','Pamaina išsaugota jūsų paskyroje');await loadSaved()}
 catch(e){noticeError('shiftMessage',e)}}
function exportJSON(){const name=clean($('shiftName').value)||'Dienos pamaina';const obj={format:'reisovedlys-shifts',version:1,sets:[{name,runs:shift.map(normalize)}]};
 const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='ReisoVedlys-'+name.replace(/[^\p{L}\p{N}_-]/gu,'_')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
async function importJSON(file){if(!file||file.size>2e6)throw Error('Failas per didelis arba nepasirinktas');const json=JSON.parse(await file.text());
 if(json.format!=='reisovedlys-shifts'||json.version!==1||!Array.isArray(json.sets)||!json.sets.length)throw Error('Nepalaikomas JSON pamainų formatas');
 const x=json.sets[0];if(!Array.isArray(x.runs)||x.runs.length>300)throw Error('Neteisingas reisų sąrašas');shift=x.runs.map(normalize).filter(safeRun);shiftId=null;$('shiftName').value=clean(x.name,100);renderShift();info('shiftMessage','JSON įkeltas. Patikrinkite reisų atitikimą dabartiniam GTFS.');}
function events(){
 $('login').onclick=()=>loginAction('login');$('signup').onclick=()=>loginAction('signup');$('resetPassword').onclick=()=>loginAction('reset');$('logout').onclick=async()=>{if(client)await client.auth.signOut()};$('applyNewPassword').onclick=async()=>{const password=$('newPassword').value;if(password.length<8){info('authMessage','Slaptažodis turi būti bent 8 simbolių');return}try{const {error}=await client.auth.updateUser({password});if(error)throw error;$('recoveryPanel').hidden=true;info('authMessage','Slaptažodis pakeistas.')}catch(e){noticeError('authMessage',e)}};
 $('date').onchange=()=>{shiftId=null;loadDate($('date').value)};
 $('route').onchange=()=>{selected.clear();populateDirections()};$('direction').onchange=()=>{page=0;renderResults()};$('search').oninput=()=>{page=0;renderResults()};
 $('prev').onclick=()=>{page--;renderResults()};$('next').onclick=()=>{page++;renderResults()};
 $('selectPage').onclick=()=>{const r=filtered().slice(page*pageSize,(page+1)*pageSize);for(const x of r)selected.add(key(x));renderResults()};
 $('addSelected').onclick=addSelected;$('saveShift').onclick=saveShift;
 $('fresh').onclick=()=>{shift=[];shiftId=null;$('shiftName').value='';renderShift();info('shiftMessage','Pradėta nauja pamaina')};
 $('download').onclick=exportJSON;$('import').onclick=()=>$('importFile').click();$('importFile').onchange=async e=>{try{await importJSON(e.target.files[0])}catch(err){noticeError('shiftMessage',err)}finally{e.target.value=''}};
 $('print').onclick=()=>window.print();$('refreshShifts').onclick=()=>loadSaved().catch(e=>noticeError('shiftMessage',e));
}
$('date').value=litDate();renderPeriod();events();renderShift();renderSaved();configureAuth();loadDate($('date').value);
})();
