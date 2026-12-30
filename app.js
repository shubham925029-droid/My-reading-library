const BOOKS_KEY='my-reading-library-v1';
const SESSIONS_KEY='my-reading-sessions-v1';
const GOALS_KEY='my-reading-goals-v1';
const READER_PREF_KEY='my-reading-reader-prefs-v1';
const UI_THEME_KEY='my-reading-ui-theme-v1';
const DRIVE_META_KEY='my-reading-drive-meta-v1';
const PRE_SYNC_SNAP_KEY='my-reading-pre-sync-backup-v1';

// यहाँ अपना Google OAuth 2.0 Web Client ID (केवल Client ID, Secret नहीं) सेट कर सकते हैं या ऐप UI में डालें
const DEFAULT_GOOGLE_CLIENT_ID='';
const DRIVE_SCOPE='https://www.googleapis.com/auth/drive.file';
const DRIVE_ROOT_FOLDER='My Reading Library';
const DRIVE_META_FILENAME='library-sync-v1.json';

const STATUS_OPTS=['पढ़ना बाकी','पढ़ रहे हैं','पूरी हुई'];
const PDFJS_VERSION='3.11.174';
const PDFJS_SOURCES=[
 {js:`https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.min.js`,worker:`https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.worker.min.js`},
 {js:`https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.min.js`,worker:`https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.worker.min.js`}
];
const $=id=>document.getElementById(id);

/* App Light / Dark Theme Manager */
function getInitialUiTheme(){
 const saved=localStorage.getItem(UI_THEME_KEY);
 if(saved==='light'||saved==='dark') return saved;
 return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light';
}
let currentUiTheme=getInitialUiTheme();
function applyUiTheme(theme){
 currentUiTheme=theme==='dark'?'dark':'light';
 document.documentElement.setAttribute('data-theme',currentUiTheme);
 const metaTheme=document.querySelector('meta[name="theme-color"]');
 if(metaTheme) metaTheme.setAttribute('content',currentUiTheme==='dark'?'#0b1120':'#f5f3ee');
 const btn=$('themeToggleBtn');
 const lbl=$('themeToggleLabel');
 if(lbl) lbl.textContent=currentUiTheme==='dark'?'लाइट':'डार्क';
 if(btn){
  btn.setAttribute('aria-pressed',currentUiTheme==='dark'?'true':'false');
  btn.setAttribute('aria-label',currentUiTheme==='dark'?'लाइट थीम चालू करें':'डार्क थीम चालू करें');
 }
}
applyUiTheme(currentUiTheme);
if($('themeToggleBtn')){
 $('themeToggleBtn').onclick=()=>{
  const next=currentUiTheme==='dark'?'light':'dark';
  localStorage.setItem(UI_THEME_KEY,next);
  applyUiTheme(next);
 };
}

function uid(){
 if(typeof crypto!=='undefined' && typeof crypto.randomUUID==='function') return crypto.randomUUID();
 return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
}
function formatLocalYMD(dt){return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;}
function getLocalDate(){return formatLocalYMD(new Date());}
function parseLocalDate(ymd){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(String(ymd||''))) return null;
 const [y,m,d]=ymd.split('-').map(Number);
 const dt=new Date(y,m-1,d);
 return (dt.getFullYear()===y && dt.getMonth()===m-1 && dt.getDate()===d)?dt:null;
}
function shiftLocalYMD(ymd,deltaDays){
 const dt=parseLocalDate(ymd);if(!dt)return ymd;
 dt.setDate(dt.getDate()+deltaDays);return formatLocalYMD(dt);
}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function formatBytes(bytes){const n=Number(bytes)||0;if(n<1024)return n+' B';if(n<1048576)return (n/1024).toFixed(1)+' KB';return (n/1048576).toFixed(2)+' MB';}
function formatDuration(mins){const t=Math.max(0,Math.round(Number(mins)||0));if(t<60)return `${t} मिनट`;const h=Math.floor(t/60),m=t%60;return m>0?`${h} घंटे ${m} मिनट`:`${h} घंटे`;}
function formatDateTime(iso){
 if(!iso) return 'अभी तक नहीं';
 try{return new Intl.DateTimeFormat('hi-IN',{dateStyle:'medium',timeStyle:'short'}).format(new Date(iso));}
 catch(e){return String(iso);}
}
function detectFileType(file){
 const name=String(file.name||'').toLowerCase(),type=String(file.type||'').toLowerCase();
 if(name.endsWith('.pdf')||type==='application/pdf') return 'pdf';
 if(name.endsWith('.epub')||type==='application/epub+zip') return 'epub';
 if(name.endsWith('.md')||type==='text/markdown') return 'md';
 if(name.endsWith('.txt')||type.startsWith('text/')) return 'txt';
 return 'other';
}
function guessMimeFromExt(name){
 const n=String(name||'').toLowerCase();
 if(n.endsWith('.pdf')) return 'application/pdf';
 if(n.endsWith('.epub')) return 'application/epub+zip';
 if(n.endsWith('.md')) return 'text/markdown';
 if(n.endsWith('.txt')) return 'text/plain';
 if(n.endsWith('.png')) return 'image/png';
 if(n.endsWith('.webp')) return 'image/webp';
 if(n.endsWith('.jpg')||n.endsWith('.jpeg')) return 'image/jpeg';
 return 'application/octet-stream';
}
function safeLoad(key,fallback){try{const r=localStorage.getItem(key);return r?(JSON.parse(r)??fallback):fallback;}catch(e){return fallback;}}
function safeSave(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch(e){showToast('स्टोरेज भर गया है या सेव नहीं हो सका।');return false;}}

function normalizeBook(b){
 if(!b || typeof b!=='object') return null;
 const title=String(b.title??'').trim();if(!title) return null;
 const pages=Math.max(0,Number(b.pages)||0),current=Math.max(0,Number(b.current)||0);
 const out={
  ...b,id:String(b.id||uid()),title,author:String(b.author??'').trim(),
  category:String(b.category||'सामान्य').trim()||'सामान्य',status:String(b.status||'पढ़ना बाकी'),
  pages,current:pages>0?Math.min(current,pages):current,notes:String(b.notes??''),
  cover:b.cover?String(b.cover):null,coverLookupDone:Boolean(b.coverLookupDone),updatedAt:b.updatedAt?String(b.updatedAt):''
 };
 if(Array.isArray(b.highlights)) out.highlights=b.highlights.filter(h=>h && h.text);
 if(Array.isArray(b.pdfBookmarks)){
  out.pdfBookmarks=b.pdfBookmarks.filter(bm=>bm && Number.isInteger(Number(bm.page)) && Number(bm.page)>0)
   .map(bm=>({...bm,id:String(bm.id||uid()),page:Number(bm.page),label:String(bm.label||'')}));
 }
 return out;
}
function normalizeSession(s){
 if(!s || typeof s!=='object') return null;
 const date=String(s.date||'').trim(),minutes=Number(s.minutes);
 if(!parseLocalDate(date) || !Number.isFinite(minutes) || minutes<=0) return null;
 return {...s,id:String(s.id||uid()),bookId:String(s.bookId??''),date,minutes:Math.round(minutes),pages:Math.max(0,Math.round(Number(s.pages)||0)),note:String(s.note??'')};
}
function deduplicateSessions(list){
 const seen=new Set(),out=[];
 for(const item of (Array.isArray(list)?list:[])){
  const norm=normalizeSession(item);if(!norm||seen.has(norm.id)) continue;
  seen.add(norm.id);out.push(norm);
 }
 return out;
}
function normalizeGoals(g){
 return {
  dailyMinutes:Math.max(5,Math.min(1440,Math.round(Number(g?.dailyMinutes)||30))),
  dailyPages:Math.max(0,Math.min(5000,Math.round(Number(g?.dailyPages)||0))),
  updatedAt:g?.updatedAt?String(g.updatedAt):''
 };
}

let books=(Array.isArray(safeLoad(BOOKS_KEY,[]))?safeLoad(BOOKS_KEY,[]):[]).map(normalizeBook).filter(Boolean);
let sessions=deduplicateSessions(safeLoad(SESSIONS_KEY,[]));
let goals=normalizeGoals(safeLoad(GOALS_KEY,{dailyMinutes:30,dailyPages:0}));
let driveMeta=Object.assign({deviceId:uid(),clientId:'',userEmail:'',userName:'',rootFolderId:'',ebooksFolderId:'',coversFolderId:'',metaFileId:'',lastSyncedAt:'',autoSync:false},safeLoad(DRIVE_META_KEY,{})||{});
safeSave(DRIVE_META_KEY,driveMeta);
let showAllBookProgress=false;

let toastTimer=null;
function showToast(msg){const el=$('toast');el.textContent=msg;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.hidden=true;},3200);}

/* IndexedDB */
const LibraryDB=(()=>{
 const DB_NAME='MyReadingLibraryDB',DB_VERSION=1;let dbPromise=null;
 function open(){
  if(typeof indexedDB==='undefined') return Promise.reject(new Error('IDB_UNAVAILABLE'));
  if(dbPromise) return dbPromise;
  dbPromise=new Promise((resolve,reject)=>{
   try{
    const req=indexedDB.open(DB_NAME,DB_VERSION);
    req.onupgradeneeded=e=>{const db=e.target.result;if(!db.objectStoreNames.contains('files'))db.createObjectStore('files',{keyPath:'id'});if(!db.objectStoreNames.contains('covers'))db.createObjectStore('covers',{keyPath:'id'});};
    req.onsuccess=e=>resolve(e.target.result);req.onerror=e=>reject(e.target.error||new Error('IDB_OPEN_FAILED'));
   }catch(err){reject(err);}
  });
  return dbPromise;
 }
 async function put(s,r){const db=await open();return new Promise((res,rej)=>{const tx=db.transaction(s,'readwrite');tx.objectStore(s).put(r);tx.oncomplete=()=>res(true);tx.onerror=e=>rej(e.target.error);});}
 async function get(s,id){if(!id)return null;const db=await open();return new Promise((res,rej)=>{const tx=db.transaction(s,'readonly');const q=tx.objectStore(s).get(id);q.onsuccess=()=>res(q.result||null);q.onerror=e=>rej(e.target.error);});}
 async function del(s,id){if(!id)return;const db=await open();return new Promise((res,rej)=>{const tx=db.transaction(s,'readwrite');tx.objectStore(s).delete(id);tx.oncomplete=()=>res(true);tx.onerror=e=>rej(e.target.error);});}
 async function getAll(s){const db=await open();return new Promise((res,rej)=>{const tx=db.transaction(s,'readonly');const q=tx.objectStore(s).getAll();q.onsuccess=()=>res(q.result||[]);q.onerror=e=>rej(e.target.error);});}
 async function stats(){
  const [f,c]=await Promise.all([getAll('files').catch(()=>[]),getAll('covers').catch(()=>[])]);
  return {fileCount:f.length,coverCount:c.length,bytes:f.reduce((a,x)=>a+(Number(x.size)||0),0)+c.reduce((a,x)=>a+(Number(x.size)||0),0)};
 }
 return {put,get,del,getAll,stats};
})();

const coverUrlCache=new Map();
async function resolveCustomCovers(visibleBooks){
 for(const b of visibleBooks){
  if(!b.customCoverId || coverUrlCache.has(b.customCoverId)) continue;
  try{
   const rec=await LibraryDB.get('covers',b.customCoverId);
   if(rec && rec.blob){
    coverUrlCache.set(b.customCoverId,URL.createObjectURL(rec.blob));
    const img=document.querySelector(`img[data-custom-cover="${CSS.escape(b.customCoverId)}"]`);
    if(img) img.src=coverUrlCache.get(b.customCoverId);
    else renderBooksOnly();
   }
  }catch(e){}
 }
}
function revokeCustomCover(coverId){if(coverId && coverUrlCache.has(coverId)){URL.revokeObjectURL(coverUrlCache.get(coverId));coverUrlCache.delete(coverId);}}
async function refreshStorageStats(){
 try{const s=await LibraryDB.stats();$('storageStats').textContent=`ऑफ़लाइन डिजिटल स्टोरेज: ${s.fileCount} ई-बुक फ़ाइलें, ${s.coverCount} कस्टम कवर (${formatBytes(s.bytes)})`;}
 catch(e){$('storageStats').textContent='ऑफ़लाइन फ़ाइल स्टोरेज (IndexedDB) इस ब्राउज़र मोड में उपलब्ध नहीं है।';}
}

function touchBook(b){if(b) b.updatedAt=new Date().toISOString();return b;}
function saveBooks({triggerSync=true}={}){safeSave(BOOKS_KEY,books);render();if(triggerSync)scheduleAutoSync();}
function saveSessions({triggerSync=true}={}){sessions=deduplicateSessions(sessions);safeSave(SESSIONS_KEY,sessions);render();if(triggerSync)scheduleAutoSync();}

/* Dashboard & Analytics */
const SHORT_DAYS=['रवि','सोम','मंगल','बुध','गुरु','शुक्र','शनि'];
function computeReadingAnalytics(){
 const uniqueSessions=deduplicateSessions(sessions),today=getLocalDate(),todayDate=parseLocalDate(today);
 const byDate=new Map(),byBook=new Map();let totalMinutes=0,totalSessionPages=0;
 for(const s of uniqueSessions){
  totalMinutes+=s.minutes;totalSessionPages+=s.pages;
  if(!byDate.has(s.date)) byDate.set(s.date,{minutes:0,pages:0,count:0});
  const dE=byDate.get(s.date);dE.minutes+=s.minutes;dE.pages+=s.pages;dE.count++;
  if(s.bookId){
   if(!byBook.has(s.bookId)) byBook.set(s.bookId,{minutes:0,pages:0,count:0,lastDate:s.date});
   const bE=byBook.get(s.bookId);bE.minutes+=s.minutes;bE.pages+=s.pages;bE.count++;
   if(s.date>bE.lastDate) bE.lastDate=s.date;
  }
 }
 const bookPagesTotal=books.reduce((sum,b)=>sum+(Number(b.current)||0),0);
 const activeDates=new Set();
 for(const [date,info] of byDate.entries()) if(date<=today && (info.minutes>0||info.pages>0)) activeDates.add(date);
 let currentStreak=0;const yesterday=shiftLocalYMD(today,-1);
 let cursor=activeDates.has(today)?today:(activeDates.has(yesterday)?yesterday:null);
 while(cursor && activeDates.has(cursor)){currentStreak++;cursor=shiftLocalYMD(cursor,-1);}
 const sortedActive=Array.from(activeDates).sort((a,b)=>a.localeCompare(b));
 let longestStreak=0,run=0,prevDate=null;
 for(const d of sortedActive){if(prevDate && shiftLocalYMD(prevDate,1)===d)run++;else run=1;if(run>longestStreak)longestStreak=run;prevDate=d;}
 const todayStats=byDate.get(today)||{minutes:0,pages:0,count:0};
 const weekly=[];
 for(let o=-6;o<=0;o++){
  const ymd=shiftLocalYMD(today,o),dt=parseLocalDate(ymd),e=byDate.get(ymd)||{minutes:0,pages:0,count:0};
  weekly.push({ymd,dayName:dt?SHORT_DAYS[dt.getDay()]:'',shortDate:dt?`${dt.getDate()}/${dt.getMonth()+1}`:ymd,minutes:e.minutes,pages:e.pages,isToday:ymd===today});
 }
 const curMonthPrefix=today.slice(0,7),daysInCurMonth=todayDate?new Date(todayDate.getFullYear(),todayDate.getMonth()+1,0).getDate():30;
 let prevMonthPrefix='';if(todayDate){const pm=new Date(todayDate.getFullYear(),todayDate.getMonth()-1,1);prevMonthPrefix=formatLocalYMD(pm).slice(0,7);}
 let monthMinutes=0,monthPages=0,monthSessions=0,prevMonthMinutes=0,prevMonthPages=0;const monthActiveSet=new Set();
 for(const s of uniqueSessions){
  if(s.date.startsWith(curMonthPrefix)){monthMinutes+=s.minutes;monthPages+=s.pages;monthSessions++;monthActiveSet.add(s.date);}
  else if(prevMonthPrefix && s.date.startsWith(prevMonthPrefix)){prevMonthMinutes+=s.minutes;prevMonthPages+=s.pages;}
 }
 const catMap=new Map();
 for(const b of books){
  const cat=b.category||'सामान्य';if(!catMap.has(cat)) catMap.set(cat,{category:cat,total:0,done:0,reading:0,unread:0});
  const c=catMap.get(cat);c.total++;if(b.status==='पूरी हुई')c.done++;else if(b.status==='पढ़ रहे हैं')c.reading++;else c.unread++;
 }
 return {uniqueSessions,today,todayDate,totalMinutes,totalSessionPages,bookPagesTotal,byBook,currentStreak,longestStreak,todayStats,weekly,month:{minutes:monthMinutes,pages:monthPages,sessions:monthSessions,activeDays:monthActiveSet.size,daysInMonth:daysInCurMonth,avgPerActiveDay:monthActiveSet.size>0?Math.round(monthMinutes/monthActiveSet.size):0,prevMinutes:prevMonthMinutes,prevPages:prevMonthPages},categories:Array.from(catMap.values()).sort((a,b)=>b.total-a.total||a.category.localeCompare(b.category))};
}

function renderWeeklyChart(weekly,dailyGoalMinutes){
 const maxVal=Math.max(dailyGoalMinutes||30,...weekly.map(d=>d.minutes),10);
 const W=560,H=185,padL=34,padR=12,padT=22,padB=38,chartW=W-padL-padR,chartH=H-padT-padB,step=chartW/weekly.length,barW=Math.min(40,step*0.56);
 const goalY=padT+chartH-Math.min(1,(dailyGoalMinutes/maxVal))*chartH;
 const bars=weekly.map((d,i)=>{
  const barH=d.minutes>0?Math.max(4,(d.minutes/maxVal)*chartH):2,x=padL+i*step+(step-barW)/2,y=padT+chartH-barH;
  const barCls=d.minutes===0?'bar-empty':(d.minutes>=dailyGoalMinutes?'bar-met':(d.isToday?'bar-today':'bar-normal'));
  return `<g><title>${esc(`${d.dayName} (${d.shortDate}): ${d.minutes} मिनट, ${d.pages} पेज`)}</title><rect class="${barCls}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="6"></rect><text class="chart-val" x="${(x+barW/2).toFixed(1)}" y="${Math.max(12,y-5).toFixed(1)}" text-anchor="middle">${d.minutes>0?d.minutes+'m':'0'}</text><text class="chart-day${d.isToday?' today':''}" x="${(x+barW/2).toFixed(1)}" y="${H-20}" text-anchor="middle">${esc(d.dayName)}</text><text class="chart-date" x="${(x+barW/2).toFixed(1)}" y="${H-6}" text-anchor="middle">${esc(d.shortDate)}</text></g>`;
 }).join('');
 $('weeklyChartWrap').innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="पिछले 7 दिनों की पढ़ाई"><line class="chart-axis" x1="${padL}" y1="${padT+chartH}" x2="${W-padR}" y2="${padT+chartH}"></line><line class="chart-goal-line" x1="${padL}" y1="${goalY.toFixed(1)}" x2="${W-padR}" y2="${goalY.toFixed(1)}"></line><text class="chart-goal-label" x="${padL-4}" y="${(goalY+3).toFixed(1)}" text-anchor="end">${dailyGoalMinutes}m</text>${bars}</svg>`;
 $('weeklySummary').textContent=`इस सप्ताह कुल: ${formatDuration(weekly.reduce((a,d)=>a+d.minutes,0))} · ${weekly.reduce((a,d)=>a+d.pages,0)} पेज · ${weekly.filter(d=>d.minutes>0).length}/7 सक्रिय दिन`;
}

function renderDashboard(){
 const data=computeReadingAnalytics();
 $('total').textContent=books.length;$('done').textContent=books.filter(b=>b.status==='पूरी हुई').length;$('reading').textContent=books.filter(b=>b.status==='पढ़ रहे हैं').length;$('unread').textContent=books.filter(b=>b.status==='पढ़ना बाकी').length;
 $('dashTotalTime').textContent=formatDuration(data.totalMinutes);$('dashSessionCount').textContent=`${data.uniqueSessions.length} सेशन दर्ज`;
 if(data.bookPagesTotal>0||data.totalSessionPages===0){$('dashTotalPages').textContent=String(data.bookPagesTotal);$('dashPagesSub').textContent=`किताब प्रगति से · सेशन लॉग: ${data.totalSessionPages} पेज`;}
 else{$('dashTotalPages').textContent=String(data.totalSessionPages);$('dashPagesSub').textContent='सेशन लॉग से दर्ज पेज';}
 $('dashStreak').textContent=`${data.currentStreak} दिन`;$('dashBestStreak').textContent=`सर्वश्रेष्ठ: ${data.longestStreak} दिन`;
 $('dashTodayTime').textContent=formatDuration(data.todayStats.minutes);
 const minPct=Math.min(100,Math.round((data.todayStats.minutes/goals.dailyMinutes)*100));
 $('dashTodayStatus').textContent=data.todayStats.minutes>=goals.dailyMinutes?'🎉 दैनिक लक्ष्य पूरा!':`${minPct}% पूरा (${goals.dailyMinutes}m लक्ष्य)`;
 $('goalProgressText').textContent=`आज: ${data.todayStats.minutes} / ${goals.dailyMinutes} मिनट (${minPct}%)`;$('goalProgressBar').style.width=`${minPct}%`;
 const badge=$('goalBadge');
 if(data.todayStats.minutes>=goals.dailyMinutes){badge.textContent='🎉 लक्ष्य पूरा';badge.className='tag accent';}
 else if(data.todayStats.minutes>0){badge.textContent=`${Math.max(0,goals.dailyMinutes-data.todayStats.minutes)} मिनट बाकी`;badge.className='tag warn';}
 else{badge.textContent='आज शुरू करें';badge.className='tag';}
 if(goals.dailyPages>0){const pp=Math.min(100,Math.round((data.todayStats.pages/goals.dailyPages)*100));$('goalPagesWrap').hidden=false;$('goalPagesText').textContent=`आज के पेज: ${data.todayStats.pages} / ${goals.dailyPages} पेज (${pp}%)`;$('goalPagesBar').style.width=`${pp}%`;}else $('goalPagesWrap').hidden=true;

 renderWeeklyChart(data.weekly,goals.dailyMinutes);
 let mLabel='🗓️ मासिक आँकड़े';if(data.todayDate){try{mLabel='🗓️ '+new Intl.DateTimeFormat('hi-IN',{month:'long',year:'numeric'}).format(data.todayDate);}catch(e){}}
 $('monthlyTitle').textContent=mLabel;
 $('monthlyStatsGrid').innerHTML=`<div class="month-pill"><strong>${esc(formatDuration(data.month.minutes))}</strong><span>इस महीने का समय</span></div><div class="month-pill"><strong>${data.month.pages} पेज</strong><span>सेशन में पढ़े पेज</span></div><div class="month-pill"><strong>${data.month.activeDays} / ${data.month.daysInMonth}</strong><span>सक्रिय दिन</span></div><div class="month-pill"><strong>${data.month.avgPerActiveDay} मिनट</strong><span>औसत प्रति सक्रिय दिन</span></div>`;
 $('monthlyPrevNote').textContent=data.month.prevMinutes>0?`पिछले महीने: ${formatDuration(data.month.prevMinutes)} (${data.month.prevPages} पेज) · इस महीने ${data.month.sessions} सेशन`:`इस महीने कुल ${data.month.sessions} रीडिंग सेशन दर्ज हैं।`;

 if(data.categories.length){
  const maxCat=Math.max(1,...data.categories.map(c=>c.total));
  $('categoryStats').innerHTML=data.categories.map(c=>`<div class="cat-row"><div class="cat-top"><strong>${esc(c.category)}</strong><span>${c.total} किताबें</span></div><div class="stacked-bar"><i class="seg-done" style="width:${(c.done/maxCat*100).toFixed(1)}%"></i><i class="seg-reading" style="width:${(c.reading/maxCat*100).toFixed(1)}%"></i><i class="seg-unread" style="width:${(c.unread/maxCat*100).toFixed(1)}%"></i></div><div class="meta" style="margin:4px 0 0">पूरी: ${c.done} · पढ़ रहे: ${c.reading} · बाकी: ${c.unread}</div></div>`).join('');
  $('categoryLegend').hidden=false;
 }else{$('categoryStats').innerHTML='<div class="empty">श्रेणी आँकड़ों के लिए पहले किताबें जोड़ें।</div>';$('categoryLegend').hidden=true;}

 const rank={'पढ़ रहे हैं':0,'पढ़ना बाकी':1,'पूरी हुई':2};
 const sorted=books.slice().sort((a,b)=>(rank[a.status]??1)-(rank[b.status]??1)||(b.pages>0?(b.current||0)/b.pages:0)-(a.pages>0?(a.current||0)/a.pages:0));
 const shown=sorted.slice(0,showAllBookProgress?sorted.length:5);
 $('toggleAllProgressBtn').hidden=sorted.length<=5;$('toggleAllProgressBtn').textContent=showAllBookProgress?'कम दिखाएँ':`सभी देखें (${sorted.length})`;
 $('bookProgressStats').innerHTML=shown.length?shown.map(b=>{
  const pct=b.pages>0?Math.min(100,Math.round((b.current||0)/b.pages*100)):(b.status==='पूरी हुई'?100:0),sInfo=data.byBook.get(b.id);
  const pageText=b.pages>0?`${b.current||0}/${b.pages} पेज (${pct}%)`:(b.current>0?`${b.current} पेज पढ़े`:'पेज संख्या नहीं');
  return `<div class="prog-item"><div class="prog-top"><strong>${esc(b.title)}</strong><span class="tag">${esc(b.status)}</span></div><div class="meta" style="margin:3px 0 4px">${esc(pageText)}${sInfo?` · ⏱️ ${formatDuration(sInfo.minutes)}`:''}</div>${(b.pages>0||b.status==='पूरी हुई')?`<div class="progress" style="margin:0"><i style="width:${pct}%"></i></div>`:''}</div>`;
 }).join(''):'<div class="empty">प्रगति देखने के लिए किताबें जोड़ें।</div>';
}

$('toggleDashBtn').onclick=()=>{const c=$('dashContent');c.hidden=!c.hidden;$('toggleDashBtn').textContent=c.hidden?'दिखाएँ':'छुपाएँ';};
$('editGoalBtn').onclick=()=>{const f=$('goalForm');$('goalMinutesInput').value=goals.dailyMinutes;$('goalPagesInput').value=goals.dailyPages;f.hidden=!f.hidden;if(!f.hidden)$('goalMinutesInput').focus();};
$('cancelGoalBtn').onclick=()=>{$('goalForm').hidden=true;};
$('goalForm').addEventListener('submit',e=>{
 e.preventDefault();const mins=Number($('goalMinutesInput').value),pgs=Number($('goalPagesInput').value)||0;
 if(!Number.isFinite(mins)||mins<5||mins>1440){showToast('कृपया 5 से 1440 मिनट के बीच लक्ष्य चुनें।');return;}
 goals=normalizeGoals({dailyMinutes:mins,dailyPages:pgs,updatedAt:new Date().toISOString()});
 safeSave(GOALS_KEY,goals);$('goalForm').hidden=true;renderDashboard();scheduleAutoSync();showToast('दैनिक पढ़ाई लक्ष्य सेव हो गया!');
});
$('toggleAllProgressBtn').onclick=()=>{showAllBookProgress=!showAllBookProgress;renderDashboard();};

/* Cover Lookup Queue */
const coverQueue=[],coverInFlight=new Set(),coverFailedSession=new Set();let activeCoverFetches=0;
function queueCoverLookups(list){
 if(typeof navigator!=='undefined' && navigator.onLine===false) return;
 for(const b of list){if(!b.customCoverId && !b.cover && !b.coverLookupDone && !coverInFlight.has(b.id) && !coverFailedSession.has(b.id) && !coverQueue.includes(b.id)) coverQueue.push(b.id);}
 while(activeCoverFetches<2 && coverQueue.length>0){
  const id=coverQueue.shift(),b=books.find(x=>x.id===id);
  if(!b || b.customCoverId || b.cover || b.coverLookupDone || coverInFlight.has(id) || coverFailedSession.has(id)) continue;
  activeCoverFetches++;coverInFlight.add(id);
  fetchCoverForBook(b).finally(()=>{coverInFlight.delete(id);activeCoverFetches--;queueCoverLookups([]);});
 }
}
async function fetchCoverForBook(book){
 try{
  const p=new URLSearchParams({title:book.title,limit:'5'});if(book.author) p.set('author',book.author);
  let res=await fetch('https://openlibrary.org/search.json?'+p.toString());if(!res.ok)throw new Error();
  let docs=(await res.json()).docs||[];
  if(!docs.some(x=>x.cover_i)&&book.author){res=await fetch('https://openlibrary.org/search.json?'+new URLSearchParams({title:book.title,limit:'5'}).toString());if(res.ok)docs=(await res.json()).docs||[];}
  let match=docs.find(x=>x.cover_i&&(!book.author||!x.author_name||x.author_name.some(a=>a.toLowerCase().includes(book.author.toLowerCase()))))||docs.find(x=>x.cover_i);
  book.coverLookupDone=true;if(match){book.cover='https://covers.openlibrary.org/b/id/'+match.cover_i+'-M.jpg';touchBook(book);}
  safeSave(BOOKS_KEY,books);if(match)renderBooksOnly();
 }catch(e){coverFailedSession.add(book.id);}
}

function renderBooksOnly(){
 const q=$('search').value.trim().toLowerCase(),f=$('filter').value,tf=$('typeFilter').value;
 const list=books.filter(b=>(f==='all'||b.status===f)&&(tf!=='digital'||Boolean(b.fileId||b.driveFileId))&&`${b.title} ${b.author} ${b.category} ${b.fileName||''}`.toLowerCase().includes(q));
 $('books').innerHTML=list.length?list.map(b=>{
  const pct=b.pages>0?Math.min(100,Math.round((b.current||0)/b.pages*100)):0;
  let coverHtml='<div class="coverfallback">📚</div>';
  if(b.customCoverId && coverUrlCache.has(b.customCoverId)) coverHtml=`<img class="cover" data-custom-cover="${esc(b.customCoverId)}" src="${esc(coverUrlCache.get(b.customCoverId))}" alt="${esc(b.title)}">`;
  else if(b.customCoverId) coverHtml=`<img class="cover" data-custom-cover="${esc(b.customCoverId)}" alt="${esc(b.title)}">`;
  else if(b.cover) coverHtml=`<img class="cover" src="${esc(b.cover)}" alt="${esc(b.title)}" loading="lazy">`;
  const hlCount=Array.isArray(b.highlights)?b.highlights.length:0,bmCount=Array.isArray(b.pdfBookmarks)?b.pdfBookmarks.length:0;
  const hasDigital=Boolean(b.fileId||b.driveFileId),fileLabel=hasDigital?`${String(b.fileType||'FILE').toUpperCase()}${b.fileSize?` · ${formatBytes(b.fileSize)}`:''}`:'';
  const lastPdfPage=(b.fileType==='pdf' && b.readerPos?.page)?b.readerPos.page:null;
  const statusCls=b.status==='पूरी हुई'?'tag accent':(b.status==='पढ़ रहे हैं'?'tag warn':'tag');
  return `<article class="book" data-book-id="${esc(b.id)}"><div class="bookrow">${coverHtml}<div class="bookbody"><div class="booktop"><div><h3>${esc(b.title)}</h3><div class="meta">${esc(b.author||'लेखक अज्ञात')} · ${esc(b.category)}</div></div><div class="badges">${fileLabel?`<span class="tag file">${esc(fileLabel)}</span>`:''}<span class="${statusCls}">${esc(b.status)}</span></div></div>${b.pages>0?`<div class="meta">${b.current||0} / ${b.pages} पेज · ${pct}%</div><div class="progress"><i style="width:${pct}%"></i></div>`:(b.current>0?`<div class="meta">पढ़े गए पेज: ${b.current}</div>`:'')}${lastPdfPage?`<div class="meta">PDF अंतिम पढ़ा पेज: ${lastPdfPage}${bmCount?` · ${bmCount} बुकमार्क`:''}</div>`:(bmCount?`<div class="meta">${bmCount} PDF बुकमार्क</div>`:'')}${b.notes?`<p class="subtext" style="white-space:pre-line">${esc(b.notes)}</p>`:''}<div class="actions">${hasDigital?`<button type="button" class="primary-soft" data-action="read" data-id="${esc(b.id)}">📖 पढ़ें</button>`:''}<button type="button" class="light" data-action="status" data-id="${esc(b.id)}">स्थिति बदलें</button><button type="button" class="light" data-action="pages" data-id="${esc(b.id)}">पेज अपडेट</button><button type="button" class="light" data-action="highlights" data-id="${esc(b.id)}">हाइलाइट्स${hlCount?` (${hlCount})`:''}</button><button type="button" class="light" data-action="edit" data-id="${esc(b.id)}">संपादित करें</button><button type="button" class="danger" data-action="delete" data-id="${esc(b.id)}">हटाएँ</button></div></div></div></article>`;
 }).join(''):'<div class="empty">अभी कोई किताब नहीं मिली। ऊपर से अपनी पहली किताब जोड़ें।</div>';
 resolveCustomCovers(list);queueCoverLookups(list);
}

function renderSessionsOnly(){
 const unique=deduplicateSessions(sessions),bookMap=new Map(books.map(b=>[b.id,b])),filterId=$('sessionFilterBook').value;
 const filtered=filterId==='all'?unique:unique.filter(s=>s.bookId===filterId);
 $('sessions').innerHTML=filtered.length?filtered.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(s=>{
  const book=bookMap.get(s.bookId),title=book?book.title:(s.bookTitle||'हटाई गई किताब');
  return `<article class="session-card"><div class="booktop"><div><h3 style="margin:0 0 2px;font-size:15px">${esc(title)}</h3><div class="session-badges"><span class="session-pill">📅 ${esc(s.date)}</span><span class="session-pill">⏱️ ${s.minutes} मिनट</span><span class="session-pill">📄 ${s.pages||0} पेज</span></div></div><button type="button" class="light btn-compact" data-action="delete-session" data-id="${esc(s.id)}">हटाएँ</button></div>${s.note?`<p class="session-note">${esc(s.note)}</p>`:''}</article>`;
 }).join(''):'<div class="empty">अभी कोई Reading Session सेव नहीं है।</div>';
}

function render(){
 renderDashboard();renderBooksOnly();
 const select=$('sessionBook'),old=select.value,opts=books.map(b=>`<option value="${esc(b.id)}">${esc(b.title)}</option>`).join('');
 select.innerHTML='<option value="">किताब चुनें</option>'+opts;if(books.some(b=>b.id===old))select.value=old;
 const hf=$('sessionFilterBook'),oldH=hf.value;hf.innerHTML='<option value="all">सभी किताबें</option>'+opts;
 hf.value=(oldH==='all'||books.some(b=>b.id===oldH))?oldH:'all';
 renderSessionsOnly();refreshStorageStats();renderDriveUI();
}

/* Modals */
function closeModal(id){if(id==='readerModal'){closeReaderModal();return;}$(id).hidden=true;}
document.addEventListener('click',e=>{const ct=e.target.closest('[data-close]');if(ct){closeModal(ct.getAttribute('data-close'));return;}if(e.target.classList.contains('modal-backdrop')&&e.target.id!=='conflictModal')closeModal(e.target.id);});
document.addEventListener('keydown',e=>{if(e.key==='Escape')['confirmModal','pdfBookmarksModal','highlightsModal','editModal','importModal','readerModal'].forEach(id=>{if(!$(id).hidden)closeModal(id);});});
let confirmCallback=null;
function openConfirm({title,message,confirmText='हाँ, हटाएँ',danger=true,onConfirm}){
 $('confirmTitle').textContent=title;$('confirmMessage').textContent=message;
 const btn=$('confirmOkBtn');btn.textContent=confirmText;btn.className=danger?'danger':'';confirmCallback=onConfirm;$('confirmModal').hidden=false;
}
$('confirmOkBtn').onclick=()=>{const fn=confirmCallback;confirmCallback=null;closeModal('confirmModal');if(fn)fn();};
function ensureSelectOption(sel,val){if(!val)return;if(!Array.from(sel.options).some(o=>o.value===val||o.text===val)){const o=document.createElement('option');o.value=val;o.textContent=val;sel.appendChild(o);}}

/* Add Book */
let pendingAddFile=null;
$('pickAddFileBtn').onclick=()=>$('addBookFile').click();
$('addBookFile').onchange=e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 if(detectFileType(f)==='other'){showToast('कृपया PDF, EPUB, TXT या MD फ़ाइल चुनें।');return;}
 pendingAddFile=f;$('addFileInfo').textContent=`चुनी गई फ़ाइल: ${f.name} (${formatBytes(f.size)})`;$('clearAddFileBtn').hidden=false;
 if(!$('title').value.trim()) $('title').value=f.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim();
};
$('clearAddFileBtn').onclick=()=>{pendingAddFile=null;$('addFileInfo').textContent='कोई फ़ाइल चुनी नहीं गई है। फ़ाइल आपके डिवाइस पर ऑफ़लाइन सेव रहेगी।';$('clearAddFileBtn').hidden=true;};
$('bookForm').addEventListener('submit',async e=>{
 e.preventDefault();const err=$('bookFormErr');err.hidden=true;
 const title=$('title').value.trim(),pages=Math.max(0,Number($('pages').value)||0),current=Math.max(0,Number($('current').value)||0);
 if(!title){err.textContent='कृपया किताब का नाम डालें।';err.hidden=false;return;}
 if(pages>0&&current>pages){err.textContent='पढ़े गए पेज कुल पेज से अधिक नहीं हो सकते।';err.hidden=false;return;}
 const bookId=uid(),nb=touchBook({id:bookId,title,author:$('author').value.trim(),category:$('category').value,status:$('status').value,pages,current,notes:$('notes').value.trim(),cover:null,coverLookupDone:false});
 if(pendingAddFile){
  try{
   const fid='file-'+uid(),ft=detectFileType(pendingAddFile);
   await LibraryDB.put('files',{id:fid,bookId,name:pendingAddFile.name,mimeType:pendingAddFile.type||'application/octet-stream',ext:ft,size:pendingAddFile.size,blob:pendingAddFile,addedAt:new Date().toISOString()});
   nb.fileId=fid;nb.fileName=pendingAddFile.name;nb.fileType=ft;nb.fileSize=pendingAddFile.size;
  }catch(ex){showToast('फ़ाइल ऑफ़लाइन सेव नहीं हो सकी, लेकिन किताब की जानकारी सेव हो रही है।');}
 }
 books.unshift(nb);e.target.reset();$('current').value=0;pendingAddFile=null;
 $('addFileInfo').textContent='कोई फ़ाइल चुनी नहीं गई है। फ़ाइल आपके डिवाइस पर ऑफ़लाइन सेव रहेगी।';$('clearAddFileBtn').hidden=true;
 saveBooks();showToast(nb.fileId?'किताब और डिजिटल फ़ाइल सेव हो गई।':'किताब सेव हो गई।');
});

/* Edit Book */
let editPendingFile=null,editRemoveFile=false,editPendingCover=null,editRemoveCustomCover=false;
function openEditModal(id,focusField='editTitle'){
 const b=books.find(x=>x.id===id);if(!b)return;
 editPendingFile=null;editRemoveFile=false;editPendingCover=null;editRemoveCustomCover=false;
 $('editId').value=b.id;$('editTitle').value=b.title;$('editAuthor').value=b.author||'';
 ensureSelectOption($('editCategory'),b.category);$('editCategory').value=b.category;
 ensureSelectOption($('editStatus'),b.status);$('editStatus').value=b.status;
 $('editPages').value=b.pages||'';$('editCurrent').value=b.current||0;$('editCover').value=b.cover||'';$('editNotes').value=b.notes||'';$('editFormErr').hidden=true;
 $('editCoverInfo').textContent=b.customCoverId?'डिवाइस से कस्टम कवर जुड़ा है।':'कोई कस्टम कवर अपलोड नहीं है।';$('removeCoverBtn').hidden=!b.customCoverId;
 $('editFileInfo').textContent=b.fileId?`जुड़ी हुई फ़ाइल: ${b.fileName||'ई-बुक'} (${formatBytes(b.fileSize||0)})`:'अभी कोई ई-बुक फ़ाइल जुड़ी नहीं है।';
 $('removeEditFileBtn').hidden=!b.fileId;$('editModal').hidden=false;
 const fel=$(focusField);if(fel) setTimeout(()=>{fel.focus();if(typeof fel.select==='function'&&focusField==='editCurrent')fel.select();},40);
}
$('uploadCoverBtn').onclick=()=>$('editCoverFile').click();
$('editCoverFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(!f)return;if(!f.type.startsWith('image/')){showToast('कृपया केवल इमेज फ़ाइल चुनें।');return;}editPendingCover=f;editRemoveCustomCover=false;$('editCoverInfo').textContent=`नया कवर चुना गया: ${f.name}`;$('removeCoverBtn').hidden=false;};
$('removeCoverBtn').onclick=()=>{editPendingCover=null;editRemoveCustomCover=true;$('editCoverInfo').textContent='सेव करने पर कस्टम कवर हट जाएगा।';$('removeCoverBtn').hidden=true;};
$('attachEditFileBtn').onclick=()=>$('editBookFile').click();
$('editBookFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(!f)return;if(detectFileType(f)==='other'){showToast('कृपया PDF, EPUB, TXT या MD फ़ाइल चुनें।');return;}editPendingFile=f;editRemoveFile=false;$('editFileInfo').textContent=`नई फ़ाइल चुनी गई: ${f.name} (${formatBytes(f.size)})`;$('removeEditFileBtn').hidden=false;};
$('removeEditFileBtn').onclick=()=>{editPendingFile=null;editRemoveFile=true;$('editFileInfo').textContent='सेव करने पर जुड़ी हुई ई-बुक फ़ाइल हट जाएगी।';$('removeEditFileBtn').hidden=true;};

$('editForm').addEventListener('submit',async e=>{
 e.preventDefault();const err=$('editFormErr');err.hidden=true;const b=books.find(x=>x.id===$('editId').value);if(!b)return;
 const title=$('editTitle').value.trim(),pages=Math.max(0,Number($('editPages').value)||0),current=Math.max(0,Number($('editCurrent').value)||0);
 if(!title){err.textContent='कृपया किताब का नाम लिखें।';err.hidden=false;return;}
 if(pages>0&&current>pages){err.textContent='पढ़े गए पेज कुल पेज से अधिक नहीं हो सकते।';err.hidden=false;return;}
 const prevT=b.title,prevA=b.author,nextA=$('editAuthor').value.trim(),cov=$('editCover').value.trim();
 b.title=title;b.author=nextA;b.category=$('editCategory').value;b.status=$('editStatus').value;b.pages=pages;b.current=current;b.notes=$('editNotes').value.trim();b.cover=cov||null;
 if((title!==prevT||nextA!==prevA)&&!b.cover&&!b.customCoverId){b.coverLookupDone=false;coverFailedSession.delete(b.id);}
 if(editRemoveCustomCover&&b.customCoverId){await LibraryDB.del('covers',b.customCoverId).catch(()=>{});revokeCustomCover(b.customCoverId);delete b.customCoverId;delete b.driveCoverId;}
 if(editPendingCover){
  try{
   if(b.customCoverId){await LibraryDB.del('covers',b.customCoverId).catch(()=>{});revokeCustomCover(b.customCoverId);}
   const cid='cov-'+uid();await LibraryDB.put('covers',{id:cid,bookId:b.id,mimeType:editPendingCover.type||'image/jpeg',size:editPendingCover.size,blob:editPendingCover,updatedAt:new Date().toISOString()});
   b.customCoverId=cid;delete b.driveCoverId;
  }catch(ex){showToast('कस्टम कवर सेव नहीं हो सका।');}
 }
 if(editRemoveFile&&b.fileId){await LibraryDB.del('files',b.fileId).catch(()=>{});delete b.fileId;delete b.fileName;delete b.fileType;delete b.fileSize;delete b.driveFileId;delete b.readerPos;delete b.pdfBookmarks;}
 if(editPendingFile){
  try{
   if(b.fileId) await LibraryDB.del('files',b.fileId).catch(()=>{});
   const fid='file-'+uid(),ft=detectFileType(editPendingFile);
   await LibraryDB.put('files',{id:fid,bookId:b.id,name:editPendingFile.name,mimeType:editPendingFile.type||'application/octet-stream',ext:ft,size:editPendingFile.size,blob:editPendingFile,addedAt:new Date().toISOString()});
   b.fileId=fid;b.fileName=editPendingFile.name;b.fileType=ft;b.fileSize=editPendingFile.size;delete b.driveFileId;delete b.readerPos;delete b.pdfBookmarks;
  }catch(ex){showToast('ई-बुक फ़ाइल सेव नहीं हो सकी।');}
 }
 touchBook(b);closeModal('editModal');saveBooks();showToast('किताब अपडेट हो गई।');
});
$('retryCoverBtn').onclick=async()=>{
 const b=books.find(x=>x.id===$('editId').value);if(!b)return;
 b.title=$('editTitle').value.trim()||b.title;b.author=$('editAuthor').value.trim();b.cover=null;b.coverLookupDone=false;coverFailedSession.delete(b.id);
 $('retryCoverBtn').disabled=true;await fetchCoverForBook(b);$('retryCoverBtn').disabled=false;$('editCover').value=b.cover||'';renderBooksOnly();showToast(b.cover?'नया कवर मिल गया!':'इस किताब के लिए कवर नहीं मिला।');
};

/* Highlights */
function openHighlightsModal(bookId,prefillPage=null){const b=books.find(x=>x.id===bookId);if(!b)return;$('highlightBookId').value=b.id;$('highlightsTitle').textContent=`✨ हाइलाइट्स — ${b.title}`;$('highlightPage').value=prefillPage>0?prefillPage:'';renderHighlightsList(b);$('highlightsModal').hidden=false;}
function renderHighlightsList(book){
 const items=Array.isArray(book.highlights)?book.highlights:[];
 $('highlightsList').innerHTML=items.length?items.slice().reverse().map(h=>`<div class="highlight-card"><div class="booktop"><div class="meta">${esc(h.date||'')}${h.page?` · पेज ${esc(h.page)}`:''}</div><button type="button" class="light btn-xs" data-hl-delete="${esc(h.id)}">हटाएँ</button></div><p>${esc(h.text)}</p></div>`).join(''):'<div class="empty">अभी कोई हाइलाइट या सीख सेव नहीं है।</div>';
}
$('highlightForm').addEventListener('submit',e=>{
 e.preventDefault();const b=books.find(x=>x.id===$('highlightBookId').value);if(!b)return;const text=$('highlightText').value.trim();if(!text)return;
 const page=Math.max(0,Number($('highlightPage').value)||0);if(!Array.isArray(b.highlights))b.highlights=[];
 b.highlights.push({id:uid(),text,page:page||null,date:getLocalDate()});touchBook(b);e.target.reset();$('highlightBookId').value=b.id;saveBooks();renderHighlightsList(b);showToast('हाइलाइट सेव हो गया।');
});
$('highlightsList').onclick=e=>{const btn=e.target.closest('[data-hl-delete]');if(!btn)return;const b=books.find(x=>x.id===$('highlightBookId').value);if(!b||!Array.isArray(b.highlights))return;b.highlights=b.highlights.filter(h=>h.id!==btn.getAttribute('data-hl-delete'));touchBook(b);saveBooks();renderHighlightsList(b);showToast('हाइलाइट हटा दिया गया।');};

/* Safe Markdown Renderer */
function renderSafeMarkdown(md){
 const lines=String(md||'').replace(/\r\n/g,'\n').split('\n'),out=[];let inList=false;
 const fmtInline=s=>esc(s).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>');
 for(const line of lines){
  const t=line.trim();
  if(/^[-*]\s+/.test(t)){if(!inList){out.push('<ul>');inList=true;}out.push(`<li>${fmtInline(t.replace(/^[-*]\s+/,''))}</li>`);continue;}
  if(inList){out.push('</ul>');inList=false;}
  if(/^###\s+/.test(t)) out.push(`<h3>${fmtInline(t.replace(/^###\s+/,''))}</h3>`);
  else if(/^##\s+/.test(t)) out.push(`<h2>${fmtInline(t.replace(/^##\s+/,''))}</h2>`);
  else if(/^#\s+/.test(t)) out.push(`<h1>${fmtInline(t.replace(/^#\s+/,''))}</h1>`);
  else if(t==='---'||t==='***') out.push('<hr>');
  else if(t==='') out.push('<br>');
  else out.push(`<p style="margin:0 0 .8em">${fmtInline(line)}</p>`);
 }
 if(inList) out.push('</ul>');
 return out.join('');
}

/* ZIP & EPUB Parser */
function u16(b,p){return b[p]|(b[p+1]<<8);}
function u32(b,p){return (b[p]|(b[p+1]<<8)|(b[p+2]<<16)|(b[p+3]<<24))>>>0;}
async function parseZipEntries(blob){
 const bytes=new Uint8Array(await blob.arrayBuffer()),minS=Math.max(0,bytes.length-65557);let eocd=-1;
 for(let i=bytes.length-22;i>=minS;i--){if(bytes[i]===0x50&&bytes[i+1]===0x4b&&bytes[i+2]===0x05&&bytes[i+3]===0x06){eocd=i;break;}}
 if(eocd<0) throw new Error('INVALID_ZIP');
 const total=u16(bytes,eocd+10),dec=new TextDecoder('utf-8'),entries=new Map();let p=u32(bytes,eocd+16);
 for(let i=0;i<total&&p+46<=bytes.length;i++){
  if(u32(bytes,p)!==0x02014b50) break;const nl=u16(bytes,p+28),el=u16(bytes,p+30),cl=u16(bytes,p+32);
  entries.set(dec.decode(bytes.subarray(p+46,p+46+nl)),{compression:u16(bytes,p+10),compSize:u32(bytes,p+20),localOffset:u32(bytes,p+42)});p+=46+nl+el+cl;
 }
 async function readEntryBytes(name){
  const entry=entries.get(name);if(!entry)return null;const lh=entry.localOffset;if(u32(bytes,lh)!==0x04034b50)throw new Error('INVALID_LH');
  const start=lh+30+u16(bytes,lh+26)+u16(bytes,lh+28),slice=bytes.subarray(start,start+entry.compSize);
  if(entry.compression===0)return slice;
  if(entry.compression===8){if(typeof DecompressionStream==='undefined')throw new Error('NO_DEFLATE');return new Uint8Array(await new Response(new Blob([slice]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());}
  throw new Error('UNSUPPORTED_COMPRESSION');
 }
 async function readEntryText(name){const b=await readEntryBytes(name);return b?dec.decode(b):null;}
 return {entries,readEntryBytes,readEntryText};
}
function resolveRel(base,href){const parts=[];for(const seg of ((base?base+'/':'')+href.split('#')[0]).split('/')){if(!seg||seg==='.')continue;if(seg==='..')parts.pop();else parts.push(seg);}return parts.join('/');}
function sanitizeHtml(raw){const doc=new DOMParser().parseFromString(raw,'text/html');doc.querySelectorAll('script,style,iframe,object,embed,link,meta,noscript').forEach(el=>el.remove());doc.querySelectorAll('*').forEach(el=>{for(const a of Array.from(el.attributes)){const n=a.name.toLowerCase(),v=a.value.trim().toLowerCase();if(n.startsWith('on')||((n==='href'||n==='src')&&v.startsWith('javascript:')))el.removeAttribute(a.name);}});return doc.body?doc.body.innerHTML:'';}
async function parseEpubBook(blob){
 const zip=await parseZipEntries(blob),cXml=await zip.readEntryText('META-INF/container.xml');if(!cXml)throw new Error('NO_CONTAINER');
 const rf=new DOMParser().parseFromString(cXml,'application/xml').getElementsByTagName('rootfile')[0],opfPath=rf?rf.getAttribute('full-path'):null;if(!opfPath)throw new Error('NO_OPF');
 const opfXml=await zip.readEntryText(opfPath);if(!opfXml)throw new Error('MISSING_OPF');
 const opfDoc=new DOMParser().parseFromString(opfXml,'application/xml'),opfDir=opfPath.includes('/')?opfPath.slice(0,opfPath.lastIndexOf('/')):'',manifest=new Map(),chapters=[];
 Array.from(opfDoc.getElementsByTagName('*')).forEach(el=>{if(el.localName==='item'){const id=el.getAttribute('id'),hr=el.getAttribute('href');if(id&&hr)manifest.set(id,resolveRel(opfDir,decodeURIComponent(hr)));}});
 Array.from(opfDoc.getElementsByTagName('*')).forEach(el=>{if(el.localName==='itemref'){const r=el.getAttribute('idref');if(r&&manifest.has(r))chapters.push(manifest.get(r));}});
 if(!chapters.length)throw new Error('NO_CHAPTERS');return {zip,chapters};
}

/* PDF.js Loader & Reader */
let pdfJsLoadPromise=null,pdfWorkerBlobUrl=null;
function loadScriptTag(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.async=true;s.crossOrigin='anonymous';s.referrerPolicy='no-referrer';s.onload=()=>res();s.onerror=()=>rej(new Error('SCRIPT_LOAD_FAILED'));document.head.appendChild(s);});}
async function ensurePdfJs(){
 if(window.pdfjsLib)return window.pdfjsLib;if(pdfJsLoadPromise)return pdfJsLoadPromise;
 pdfJsLoadPromise=(async()=>{
  let loaded=null;for(const src of PDFJS_SOURCES){try{await loadScriptTag(src.js);if(window.pdfjsLib){loaded=src;break;}}catch(e){}}
  if(!window.pdfjsLib||!loaded)throw new Error('PDFJS_UNAVAILABLE');
  if(!pdfWorkerBlobUrl){try{const r=await fetch(loaded.worker);if(r.ok)pdfWorkerBlobUrl=URL.createObjectURL(await r.blob());}catch(e){}}
  window.pdfjsLib.GlobalWorkerOptions.workerSrc=pdfWorkerBlobUrl||loaded.worker;return window.pdfjsLib;
 })().catch(err=>{pdfJsLoadPromise=null;throw err;});
 return pdfJsLoadPromise;
}

let readerPrefs=safeLoad(READER_PREF_KEY,{fontSize:17,theme:'light'});if(!readerPrefs||typeof readerPrefs!=='object')readerPrefs={fontSize:17,theme:'light'};
let activeReaderBookId=null,activeReaderBlobUrl=null,activeReaderRecord=null,activeReaderType=null,activeEpub=null,activeChapterIdx=0;
let activePdfDoc=null,activePdfPage=1,activePdfZoomMode='fit',activePdfScale=1,activePdfRenderTask=null,activePdfTextTask=null;
let pdfPageTextCache=new Map(),pdfSearchQuery='',pdfSearchResults=[],pdfSearchIndex=-1,pdfSearchToken=0;

function applyReaderPrefs(){const b=$('readerBody');b.classList.remove('theme-sepia','theme-dark');if(readerPrefs.theme==='sepia')b.classList.add('theme-sepia');if(readerPrefs.theme==='dark')b.classList.add('theme-dark');b.style.fontSize=(Number(readerPrefs.fontSize)||17)+'px';$('readerTheme').value=readerPrefs.theme||'light';safeSave(READER_PREF_KEY,readerPrefs);}
function saveReaderPosition(){
 if(!activeReaderBookId)return;const b=books.find(x=>x.id===activeReaderBookId);if(!b)return;
 if(activeReaderType==='pdf'&&activePdfDoc){b.readerPos={...(b.readerPos||{}),page:activePdfPage,totalPages:activePdfDoc.numPages,zoom:activePdfZoomMode==='fit'?'fit':Number(activePdfScale.toFixed(2)),updatedAt:new Date().toISOString()};touchBook(b);safeSave(BOOKS_KEY,books);return;}
 const body=$('readerBody'),maxS=Math.max(1,body.scrollHeight-body.clientHeight);
 b.readerPos={...(b.readerPos||{}),chapter:activeChapterIdx,scrollRatio:body.scrollHeight>body.clientHeight?Math.min(1,Math.max(0,body.scrollTop/maxS)):0,updatedAt:new Date().toISOString()};
 touchBook(b);safeSave(BOOKS_KEY,books);
}
function cancelPdfTasks(){if(activePdfRenderTask){try{activePdfRenderTask.cancel();}catch(e){}activePdfRenderTask=null;}if(activePdfTextTask){try{activePdfTextTask.cancel();}catch(e){}activePdfTextTask=null;}}
function closeReaderModal(){
 saveReaderPosition();pdfSearchToken++;cancelPdfTasks();
 if(activePdfDoc){try{activePdfDoc.destroy();}catch(e){}activePdfDoc=null;}
 pdfPageTextCache.clear();pdfSearchQuery='';pdfSearchResults=[];pdfSearchIndex=-1;
 $('pdfSearchInput').value='';$('pdfSearchInfo').textContent='';$('pdfSearchBar').hidden=true;$('pdfBookmarksModal').hidden=true;$('readerModal').hidden=true;
 $('readerBody').innerHTML='';$('readerBody').classList.remove('pdf-mode');$('readerBody').style.padding='';
 activeReaderBookId=null;activeReaderRecord=null;activeReaderType=null;activeEpub=null;
 if(activeReaderBlobUrl){URL.revokeObjectURL(activeReaderBlobUrl);activeReaderBlobUrl=null;}
 renderBooksOnly();renderDashboard();scheduleAutoSync();
}
async function renderEpubChapter(idx,ratio=0){
 if(!activeEpub)return;activeChapterIdx=Math.max(0,Math.min(idx,activeEpub.chapters.length-1));
 $('chapterSelect').value=String(activeChapterIdx);$('prevChapterBtn').disabled=activeChapterIdx<=0;$('nextChapterBtn').disabled=activeChapterIdx>=activeEpub.chapters.length-1;
 const raw=await activeEpub.zip.readEntryText(activeEpub.chapters[activeChapterIdx]);
 $('readerBody').innerHTML=`<div class="reader-html">${raw?sanitizeHtml(raw):'<p>अध्याय लोड नहीं हो सका।</p>'}</div>`;
 $('readerStatusText').textContent=`अध्याय ${activeChapterIdx+1} / ${activeEpub.chapters.length}`;
 requestAnimationFrame(()=>{const body=$('readerBody');body.scrollTop=Math.round(Math.max(0,body.scrollHeight-body.clientHeight)*(ratio||0));});
}
function updatePdfBookmarkBtnState(){
 const b=books.find(x=>x.id===activeReaderBookId),btn=$('pdfBookmarkBtn');
 const saved=Boolean(b&&Array.isArray(b.pdfBookmarks)&&b.pdfBookmarks.some(bm=>bm.page===activePdfPage));
 btn.classList.toggle('bookmark-active',saved);btn.textContent=saved?'🔖 बुकमार्क्ड':'🔖 बुकमार्क';
}
function updatePdfControlsUI(){
 if(!activePdfDoc)return;$('pdfPageInput').value=String(activePdfPage);$('pdfPageInput').max=String(activePdfDoc.numPages);$('pdfTotalPages').textContent=`/ ${activePdfDoc.numPages}`;
 $('pdfPrevBtn').disabled=activePdfPage<=1;$('pdfNextBtn').disabled=activePdfPage>=activePdfDoc.numPages;
 $('pdfZoomLabel').textContent=activePdfZoomMode==='fit'?`फ़िट (${Math.round(activePdfScale*100)}%)`:`${Math.round(activePdfScale*100)}%`;
 $('pdfZoomOutBtn').disabled=activePdfScale<=0.45;$('pdfZoomInBtn').disabled=activePdfScale>=3.0;
 $('readerStatusText').textContent=`PDF पेज ${activePdfPage} / ${activePdfDoc.numPages} · ${formatBytes(activeReaderRecord?.size||0)}`;
 updatePdfBookmarkBtnState();
}
function highlightMatchesInTextDivs(textDivs,query,isActive){
 if(!query||!Array.isArray(textDivs))return;const lq=query.toLowerCase();let firstEl=null;
 for(const div of textDivs){
  const t=div.textContent;if(!t)continue;const lt=t.toLowerCase();if(!lt.includes(lq))continue;
  const frag=document.createDocumentFragment();let s=0,pos=lt.indexOf(lq,s);
  while(pos!==-1){if(pos>s)frag.appendChild(document.createTextNode(t.slice(s,pos)));const m=document.createElement('mark');m.className='pdf-match'+(!firstEl&&isActive?' active':'');m.textContent=t.slice(pos,pos+query.length);if(!firstEl)firstEl=m;frag.appendChild(m);s=pos+query.length;pos=lt.indexOf(lq,s);}
  if(s<t.length)frag.appendChild(document.createTextNode(t.slice(s)));div.textContent='';div.appendChild(frag);
 }
 if(firstEl&&isActive)firstEl.scrollIntoView({block:'center',inline:'nearest'});
}
async function renderPdfPage(pageNum,{scrollToTop=true}={}){
 if(!activePdfDoc)return;const targetPage=Math.max(1,Math.min(Number(pageNum)||1,activePdfDoc.numPages));activePdfPage=targetPage;
 cancelPdfTasks();updatePdfControlsUI();const body=$('readerBody'),stage=$('pdfStage');if(!stage)return;
 try{
  const page=await activePdfDoc.getPage(targetPage);if(!activePdfDoc||activePdfPage!==targetPage)return;
  const baseVp=page.getViewport({scale:1});if(activePdfZoomMode==='fit')activePdfScale=Math.max(0.4,Math.min(2.2,(Math.max(240,(body.clientWidth||360)-28))/baseVp.width));
  const vp=page.getViewport({scale:activePdfScale});updatePdfControlsUI();
  let os=Math.min(window.devicePixelRatio||1,2.25);if(vp.width*vp.height*os*os>16777216)os=Math.max(1,Math.sqrt(16777216/(vp.width*vp.height)));
  const wrap=document.createElement('div');wrap.className='pdf-page-wrap';wrap.style.width=Math.floor(vp.width)+'px';wrap.style.height=Math.floor(vp.height)+'px';
  const canvas=document.createElement('canvas');canvas.width=Math.floor(vp.width*os);canvas.height=Math.floor(vp.height*os);canvas.style.width=Math.floor(vp.width)+'px';canvas.style.height=Math.floor(vp.height)+'px';
  const tl=document.createElement('div');tl.className='textLayer';tl.style.setProperty('--scale-factor',String(vp.scale));tl.style.width=Math.floor(vp.width)+'px';tl.style.height=Math.floor(vp.height)+'px';
  wrap.appendChild(canvas);wrap.appendChild(tl);stage.innerHTML='';stage.appendChild(wrap);if(scrollToTop)body.scrollTop=0;
  activePdfRenderTask=page.render({canvasContext:canvas.getContext('2d',{alpha:false}),transform:os!==1?[os,0,0,os,0,0]:null,viewport:vp});
  await activePdfRenderTask.promise;activePdfRenderTask=null;
  const tc=await page.getTextContent();if(!pdfPageTextCache.has(targetPage))pdfPageTextCache.set(targetPage,tc.items.map(i=>i.str).join(' '));
  const textDivs=[];activePdfTextTask=window.pdfjsLib.renderTextLayer({textContentSource:tc,container:tl,viewport:vp,textDivs});
  await activePdfTextTask.promise;activePdfTextTask=null;
  if(pdfSearchQuery){const hit=pdfSearchResults[pdfSearchIndex];highlightMatchesInTextDivs(textDivs,pdfSearchQuery,Boolean(hit&&hit.page===targetPage));}
  saveReaderPosition();
 }catch(err){if(err&&(err.name==='RenderingCancelledException'||err.name==='AbortException'))return;stage.innerHTML=`<div class="empty" style="margin:auto">पेज ${targetPage} रेंडर नहीं हो सका (${esc(err.message||'Error')})।</div>`;}
}
async function runPdfSearch(){
 if(!activePdfDoc)return;const query=$('pdfSearchInput').value.trim();pdfSearchQuery=query;pdfSearchResults=[];pdfSearchIndex=-1;$('pdfSearchPrevBtn').disabled=true;$('pdfSearchNextBtn').disabled=true;
 if(!query){$('pdfSearchInfo').textContent='';renderPdfPage(activePdfPage,{scrollToTop:false});return;}
 const token=++pdfSearchToken,lq=query.toLowerCase(),total=activePdfDoc.numPages;let occ=0;$('pdfSearchInfo').textContent=`खोज रहे हैं… 0/${total}`;
 for(let p=1;p<=total;p++){
  if(token!==pdfSearchToken||!activePdfDoc)return;let pt=pdfPageTextCache.get(p);
  if(pt===undefined){try{const page=await activePdfDoc.getPage(p),tc=await page.getTextContent();pt=tc.items.map(i=>i.str).join(' ');pdfPageTextCache.set(p,pt);}catch(e){pt='';}}
  const lt=pt.toLowerCase();if(lt.includes(lq)){let c=0,idx=lt.indexOf(lq);while(idx!==-1){c++;idx=lt.indexOf(lq,idx+lq.length);}occ+=c;pdfSearchResults.push({page:p,count:c});}
  if(p%12===0||p===total){$('pdfSearchInfo').textContent=`खोज रहे हैं… ${p}/${total}`;await new Promise(r=>setTimeout(r,0));}
 }
 if(token!==pdfSearchToken||!activePdfDoc)return;
 if(!pdfSearchResults.length){$('pdfSearchInfo').textContent='कोई परिणाम नहीं मिला';renderPdfPage(activePdfPage,{scrollToTop:false});return;}
 const idx=pdfSearchResults.findIndex(r=>r.page>=activePdfPage);pdfSearchIndex=idx>=0?idx:0;
 $('pdfSearchPrevBtn').disabled=pdfSearchResults.length<=1;$('pdfSearchNextBtn').disabled=pdfSearchResults.length<=1;
 updatePdfSearchInfo(occ);await renderPdfPage(pdfSearchResults[pdfSearchIndex].page);
}
function updatePdfSearchInfo(occ){if(!pdfSearchResults.length){$('pdfSearchInfo').textContent='0 परिणाम';return;}const cur=pdfSearchResults[pdfSearchIndex];$('pdfSearchInfo').textContent=`${pdfSearchIndex+1}/${pdfSearchResults.length} पेज (पेज ${cur.page})${typeof occ==='number'?` (${occ} बार)`:''}`;}

async function openReader(bookId){
 const b=books.find(x=>x.id===bookId);if(!b||(!b.fileId&&!b.driveFileId))return;
 let rec=b.fileId?await LibraryDB.get('files',b.fileId).catch(()=>null):null;
 if((!rec||!rec.blob)&&b.driveFileId){
  if(hasValidToken()&&navigator.onLine!==false){
   try{showToast('Google Drive से ई-बुक डाउनलोड हो रही है…');rec=await downloadBookFileFromDrive(b);}
   catch(err){showToast('Drive से फ़ाइल डाउनलोड नहीं हो सकी: '+(err.message||'त्रुटि'));return;}
  }else{showToast('यह ई-बुक फ़ाइल इस डिवाइस पर डाउनलोड नहीं है। कृपया Google कनेक्ट करके Sync करें।');return;}
 }
 if(!rec||!rec.blob){showToast('यह ई-बुक फ़ाइल इस डिवाइस पर मौजूद नहीं है।');return;}
 if(activeReaderBlobUrl){URL.revokeObjectURL(activeReaderBlobUrl);activeReaderBlobUrl=null;}
 activeReaderBookId=b.id;activeReaderRecord=rec;activeEpub=null;activePdfDoc=null;pdfPageTextCache.clear();pdfSearchQuery='';pdfSearchResults=[];pdfSearchIndex=-1;
 activeChapterIdx=b.readerPos?.chapter||0;activeReaderBlobUrl=URL.createObjectURL(rec.blob);
 const ft=b.fileType||rec.ext||detectFileType(rec);activeReaderType=ft;
 $('readerTitle').textContent=`📖 ${b.title}`;$('chapterSelect').hidden=true;$('prevChapterBtn').hidden=true;$('nextChapterBtn').hidden=true;
 $('pdfNavGroup').hidden=true;$('pdfZoomGroup').hidden=true;$('pdfExtraGroup').hidden=true;$('pdfSearchBar').hidden=true;$('fontDownBtn').hidden=false;$('fontUpBtn').hidden=false;$('readerTheme').hidden=false;
 const body=$('readerBody');body.classList.remove('pdf-mode');body.style.padding='22px';applyReaderPrefs();
 body.innerHTML='<p style="text-align:center;padding:24px">लोड हो रहा है…</p>';$('readerModal').hidden=false;
 try{
  if(ft==='txt'||ft==='md'){
   const text=await rec.blob.text();
   body.innerHTML=ft==='md'?`<div class="reader-html">${renderSafeMarkdown(text)}</div>`:`<div class="reader-text">${esc(text)}</div>`;
   $('readerStatusText').textContent=`${b.fileName||ft.toUpperCase()} · ${formatBytes(rec.size||text.length)}`;
   requestAnimationFrame(()=>{body.scrollTop=Math.round(Math.max(0,body.scrollHeight-body.clientHeight)*(b.readerPos?.scrollRatio||0));});
  }else if(ft==='pdf'){
   $('fontDownBtn').hidden=true;$('fontUpBtn').hidden=true;body.classList.add('pdf-mode');body.style.padding='0';
   try{
    const pdfjs=await ensurePdfJs();activePdfDoc=await pdfjs.getDocument({url:activeReaderBlobUrl}).promise;
    $('pdfNavGroup').hidden=false;$('pdfZoomGroup').hidden=false;$('pdfExtraGroup').hidden=false;
    const sz=b.readerPos?.zoom;if(typeof sz==='number'&&sz>=0.4&&sz<=3.0){activePdfZoomMode='custom';activePdfScale=sz;}else{activePdfZoomMode='fit';activePdfScale=1;}
    activePdfPage=Math.max(1,Math.min(Number(b.readerPos?.page)||1,activePdfDoc.numPages));
    body.innerHTML='<div class="pdf-stage" id="pdfStage"></div>';await renderPdfPage(activePdfPage);
   }catch(pdfErr){
    activePdfDoc=null;body.classList.remove('pdf-mode');body.style.padding='14px';
    body.innerHTML=`<div style="display:flex;flex-direction:column;gap:10px;height:100%"><div class="empty"><p style="margin-bottom:8px">${pdfErr?.name==='PasswordException'?'यह PDF पासवर्ड से सुरक्षित है।':'PDF.js रीडर लोड नहीं हो सका ('+esc(pdfErr.message||'Error')+')।'}</p><p class="muted-note">ऊपर <strong>"नए टैब में खोलें"</strong> या <strong>"डाउनलोड"</strong> आज़माएँ।</p></div><iframe class="reader-pdf" src="${esc(activeReaderBlobUrl)}" title="${esc(b.title)}"></iframe></div>`;
    $('readerStatusText').textContent=`PDF · ${formatBytes(rec.size||0)}`;
   }
  }else if(ft==='epub'){
   activeEpub=await parseEpubBook(rec.blob);const sel=$('chapterSelect');sel.innerHTML=activeEpub.chapters.map((_,i)=>`<option value="${i}">अध्याय ${i+1}</option>`).join('');
   sel.hidden=false;$('prevChapterBtn').hidden=false;$('nextChapterBtn').hidden=false;await renderEpubChapter(activeChapterIdx,b.readerPos?.scrollRatio||0);
  }else throw new Error('UNSUPPORTED_READER');
 }catch(err){
  body.classList.remove('pdf-mode');body.style.padding='18px';
  body.innerHTML=`<div class="empty"><p style="margin-bottom:10px">इन-ऐप रीडर उपलब्ध नहीं हो पाया (${esc(err.message||'Error')})।</p><p class="muted-note">ऊपर <strong>"नए टैब में खोलें"</strong> या <strong>"डाउनलोड"</strong> से खोलें।</p></div>`;
  $('readerStatusText').textContent=b.fileName||'ई-बुक';
 }
}

$('pdfPrevBtn').onclick=()=>{if(activePdfDoc&&activePdfPage>1)renderPdfPage(activePdfPage-1);};
$('pdfNextBtn').onclick=()=>{if(activePdfDoc&&activePdfPage<activePdfDoc.numPages)renderPdfPage(activePdfPage+1);};
function jumpToPdfInputPage(){if(!activePdfDoc)return;const v=Number($('pdfPageInput').value);if(!Number.isInteger(v)||v<1||v>activePdfDoc.numPages){showToast(`कृपया 1 से ${activePdfDoc.numPages} के बीच पेज डालें।`);$('pdfPageInput').value=String(activePdfPage);return;}renderPdfPage(v);}
$('pdfPageInput').addEventListener('change',jumpToPdfInputPage);
$('pdfPageInput').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();jumpToPdfInputPage();}});
$('pdfZoomOutBtn').onclick=()=>{if(!activePdfDoc)return;activePdfZoomMode='custom';activePdfScale=Math.max(0.4,Number((activePdfScale-0.2).toFixed(2)));renderPdfPage(activePdfPage,{scrollToTop:false});};
$('pdfZoomInBtn').onclick=()=>{if(!activePdfDoc)return;activePdfZoomMode='custom';activePdfScale=Math.min(3.0,Number((activePdfScale+0.2).toFixed(2)));renderPdfPage(activePdfPage,{scrollToTop:false});};
$('pdfZoomFitBtn').onclick=()=>{if(!activePdfDoc)return;activePdfZoomMode='fit';renderPdfPage(activePdfPage,{scrollToTop:false});};
let resizePdfTimer=null;window.addEventListener('resize',()=>{if($('readerModal').hidden||!activePdfDoc||activePdfZoomMode!=='fit')return;clearTimeout(resizePdfTimer);resizePdfTimer=setTimeout(()=>renderPdfPage(activePdfPage,{scrollToTop:false}),200);});
$('pdfSearchToggleBtn').onclick=()=>{const bar=$('pdfSearchBar');bar.hidden=!bar.hidden;if(!bar.hidden)$('pdfSearchInput').focus();};
$('pdfSearchCloseBtn').onclick=()=>{$('pdfSearchBar').hidden=true;if(pdfSearchQuery){pdfSearchQuery='';pdfSearchResults=[];pdfSearchIndex=-1;$('pdfSearchInfo').textContent='';renderPdfPage(activePdfPage,{scrollToTop:false});}};
$('pdfSearchGoBtn').onclick=runPdfSearch;$('pdfSearchInput').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();runPdfSearch();}});
$('pdfSearchPrevBtn').onclick=()=>{if(!pdfSearchResults.length)return;pdfSearchIndex=(pdfSearchIndex-1+pdfSearchResults.length)%pdfSearchResults.length;updatePdfSearchInfo();renderPdfPage(pdfSearchResults[pdfSearchIndex].page);};
$('pdfSearchNextBtn').onclick=()=>{if(!pdfSearchResults.length)return;pdfSearchIndex=(pdfSearchIndex+1)%pdfSearchResults.length;updatePdfSearchInfo();renderPdfPage(pdfSearchResults[pdfSearchIndex].page);};

function toggleCurrentPdfBookmark(){
 if(!activeReaderBookId||!activePdfDoc)return;const b=books.find(x=>x.id===activeReaderBookId);if(!b)return;if(!Array.isArray(b.pdfBookmarks))b.pdfBookmarks=[];
 const idx=b.pdfBookmarks.findIndex(bm=>bm.page===activePdfPage);
 if(idx>=0){b.pdfBookmarks.splice(idx,1);touchBook(b);saveBooks();updatePdfBookmarkBtnState();showToast(`पेज ${activePdfPage} का बुकमार्क हट गया।`);}
 else{b.pdfBookmarks.push({id:uid(),page:activePdfPage,label:`पेज ${activePdfPage}`,date:getLocalDate()});touchBook(b);saveBooks();updatePdfBookmarkBtnState();showToast(`पेज ${activePdfPage} बुकमार्क हो गया।`);}
}
function renderPdfBookmarksModal(){
 const b=books.find(x=>x.id===activeReaderBookId);if(!b)return;const list=(Array.isArray(b.pdfBookmarks)?b.pdfBookmarks:[]).slice().sort((a,c)=>a.page-c.page);
 $('pdfBookmarksList').innerHTML=list.length?list.map(bm=>`<div class="highlight-card"><div class="booktop" style="align-items:center"><div><strong>पेज ${bm.page}</strong>${bm.label&&bm.label!==`पेज ${bm.page}`?` — ${esc(bm.label)}`:''}<div class="meta" style="margin:2px 0 0">${esc(bm.date||'')}</div></div><div class="btn-cluster"><button type="button" class="primary-soft btn-compact" data-bm-open="${bm.page}">खोलें</button><button type="button" class="light btn-compact" data-bm-del="${esc(bm.id)}">हटाएँ</button></div></div></div>`).join(''):'<div class="empty">अभी कोई PDF बुकमार्क सेव नहीं है।</div>';
}
$('pdfBookmarkBtn').onclick=toggleCurrentPdfBookmark;
$('pdfBookmarksBtn').onclick=()=>{if(!activeReaderBookId||!activePdfDoc)return;$('pdfBookmarkLabelInput').value='';renderPdfBookmarksModal();$('pdfBookmarksModal').hidden=false;};
$('pdfBookmarkForm').addEventListener('submit',e=>{
 e.preventDefault();const b=books.find(x=>x.id===activeReaderBookId);if(!b||!activePdfDoc)return;if(!Array.isArray(b.pdfBookmarks))b.pdfBookmarks=[];
 const label=$('pdfBookmarkLabelInput').value.trim()||`पेज ${activePdfPage}`,ex=b.pdfBookmarks.find(bm=>bm.page===activePdfPage);
 if(ex){ex.label=label;ex.date=getLocalDate();}else b.pdfBookmarks.push({id:uid(),page:activePdfPage,label,date:getLocalDate()});
 $('pdfBookmarkLabelInput').value='';touchBook(b);saveBooks();updatePdfBookmarkBtnState();renderPdfBookmarksModal();showToast(`पेज ${activePdfPage} बुकमार्क सेव हो गया।`);
});
$('pdfBookmarksList').onclick=e=>{
 const o=e.target.closest('[data-bm-open]');if(o){closeModal('pdfBookmarksModal');renderPdfPage(Number(o.getAttribute('data-bm-open')));return;}
 const d=e.target.closest('[data-bm-del]');if(d){const b=books.find(x=>x.id===activeReaderBookId);if(!b||!Array.isArray(b.pdfBookmarks))return;b.pdfBookmarks=b.pdfBookmarks.filter(bm=>bm.id!==d.getAttribute('data-bm-del'));touchBook(b);saveBooks();updatePdfBookmarkBtnState();renderPdfBookmarksModal();showToast('बुकमार्क हटा दिया गया।');}
};

$('closeReaderBtn').onclick=closeReaderModal;
$('fontDownBtn').onclick=()=>{readerPrefs.fontSize=Math.max(13,(Number(readerPrefs.fontSize)||17)-2);applyReaderPrefs();};
$('fontUpBtn').onclick=()=>{readerPrefs.fontSize=Math.min(28,(Number(readerPrefs.fontSize)||17)+2);applyReaderPrefs();};
$('readerTheme').onchange=e=>{readerPrefs.theme=e.target.value;applyReaderPrefs();};
$('chapterSelect').onchange=e=>renderEpubChapter(Number(e.target.value)||0,0);
$('prevChapterBtn').onclick=()=>renderEpubChapter(activeChapterIdx-1,0);
$('nextChapterBtn').onclick=()=>renderEpubChapter(activeChapterIdx+1,0);
$('readerBody').addEventListener('scroll',()=>{if(!activeReaderBookId||activeEpub||activeReaderType==='pdf')return;const body=$('readerBody'),m=Math.max(1,body.scrollHeight-body.clientHeight);$('readerStatusText').textContent=`पढ़ने की प्रगति: ${Math.min(100,Math.round(body.scrollTop/m*100))}%`;});
$('readerOpenExternalBtn').onclick=()=>{if(activeReaderBlobUrl)window.open(activeReaderBlobUrl,'_blank','noopener');};
$('readerDownloadBtn').onclick=()=>{if(!activeReaderBlobUrl||!activeReaderRecord)return;const a=document.createElement('a');a.href=activeReaderBlobUrl;a.download=activeReaderRecord.name||'ebook';a.click();};
$('readerAddHighlightBtn').onclick=()=>{if(activeReaderBookId)openHighlightsModal(activeReaderBookId,activePdfDoc?activePdfPage:null);};
$('readerUpdatePagesBtn').onclick=()=>{if(!activeReaderBookId)return;openEditModal(activeReaderBookId,'editCurrent');if(activePdfDoc){const b=books.find(x=>x.id===activeReaderBookId);if(b&&!b.pages)$('editPages').value=activePdfDoc.numPages;$('editCurrent').value=activePdfPage;}};

/* Book List Events */
$('books').addEventListener('click',e=>{
 const btn=e.target.closest('button[data-action]');if(!btn)return;
 const id=btn.getAttribute('data-id'),action=btn.getAttribute('data-action'),b=books.find(x=>x.id===id);if(!b)return;
 if(action==='read') openReader(id);
 else if(action==='status'){b.status=STATUS_OPTS[(STATUS_OPTS.indexOf(b.status)+1)%STATUS_OPTS.length];touchBook(b);saveBooks();}
 else if(action==='pages') openEditModal(id,'editCurrent');
 else if(action==='highlights') openHighlightsModal(id);
 else if(action==='edit') openEditModal(id,'editTitle');
 else if(action==='delete'){
  openConfirm({title:'किताब हटाएँ?',message:`क्या आप "${b.title}" और उसकी जुड़ी हुई फ़ाइलें इस डिवाइस से हटाना चाहते हैं?`,onConfirm:async()=>{
   if(b.fileId) await LibraryDB.del('files',b.fileId).catch(()=>{});
   if(b.customCoverId){await LibraryDB.del('covers',b.customCoverId).catch(()=>{});revokeCustomCover(b.customCoverId);}
   books=books.filter(x=>x.id!==id);saveBooks();showToast('किताब हटा दी गई।');
  }});
 }
});
$('books').addEventListener('error',e=>{if(e.target&&e.target.matches('img.cover')){const d=document.createElement('div');d.className='coverfallback';d.textContent='📚';e.target.replaceWith(d);}},true);
$('search').addEventListener('input',renderBooksOnly);
$('filter').addEventListener('change',renderBooksOnly);
$('typeFilter').addEventListener('change',renderBooksOnly);
$('sessionFilterBook').addEventListener('change',renderSessionsOnly);

/* Daily Reading Tracker */
$('sessionDate').value=getLocalDate();
$('sessionForm').addEventListener('submit',e=>{
 e.preventDefault();
 const bookId=$('sessionBook').value,book=books.find(b=>b.id===bookId),sp=Math.max(0,Math.round(Number($('sessionPages').value)||0)),mins=Math.round(Number($('sessionMinutes').value)),date=$('sessionDate').value||getLocalDate();
 if(!bookId||!parseLocalDate(date)||!Number.isFinite(mins)||mins<=0){showToast('कृपया सही किताब, तारीख और समय डालें।');return;}
 sessions.push({id:uid(),bookId,bookTitle:book?book.title:'',date,minutes:mins,pages:sp,note:$('sessionNote').value.trim()});
 let msg='Reading Session सेव हो गया।';
 if(book&&$('syncBookPages').checked&&sp>0){
  let np=(Number(book.current)||0)+sp;if(book.pages>0&&np>book.pages)np=book.pages;
  book.current=np;if(book.status==='पढ़ना बाकी'&&np>0)book.status='पढ़ रहे हैं';
  touchBook(book);safeSave(BOOKS_KEY,books);
  msg=book.pages>0?`Session सेव और पेज अपडेट (${book.current}/${book.pages})।`:`Session सेव और पेज अपडेट (${book.current})।`;
 }
 e.target.reset();$('sessionDate').value=getLocalDate();$('sessionPages').value=0;$('syncBookPages').checked=true;saveSessions();showToast(msg);
});
$('sessions').addEventListener('click',e=>{
 const btn=e.target.closest('button[data-action="delete-session"]');if(!btn)return;
 const id=btn.getAttribute('data-id');
 openConfirm({title:'Reading Session हटाएँ?',message:'क्या यह Reading Session हटाना है?',onConfirm:()=>{sessions=sessions.filter(s=>s.id!==id);saveSessions();showToast('Reading Session हटा दिया गया।');}});
});

/* Pure JS CRC-32 Stored ZIP Builder */
const CRC_TABLE=(()=>{
 const t=new Uint32Array(256);
 for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);t[i]=c>>>0;}
 return t;
})();
function crc32(bytes){let c=0xffffffff;for(let i=0;i<bytes.length;i++)c=CRC_TABLE[(c^bytes[i])&0xff]^(c>>>8);return (c^0xffffffff)>>>0;}
function buildZipBlob(entries){
 const enc=new TextEncoder(),parts=[],cdParts=[];let offset=0;
 for(const entry of entries){
  const nb=enc.encode(entry.name),db=entry.bytes,crc=crc32(db);
  const lh=new Uint8Array(30+nb.length),lv=new DataView(lh.buffer);
  lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0x0800,true);lv.setUint16(8,0,true);
  lv.setUint16(10,0,true);lv.setUint16(12,0x5421,true);lv.setUint32(14,crc,true);lv.setUint32(18,db.length,true);
  lv.setUint32(22,db.length,true);lv.setUint16(26,nb.length,true);lv.setUint16(28,0,true);lh.set(nb,30);
  parts.push(lh,db);
  const cd=new Uint8Array(46+nb.length),cv=new DataView(cd.buffer);
  cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x0800,true);
  cv.setUint16(10,0,true);cv.setUint16(12,0,true);cv.setUint16(14,0x5421,true);cv.setUint32(16,crc,true);
  cv.setUint32(20,db.length,true);cv.setUint32(24,db.length,true);cv.setUint16(28,nb.length,true);
  cv.setUint16(30,0,true);cv.setUint16(32,0,true);cv.setUint16(34,0,true);cv.setUint16(36,0,true);
  cv.setUint32(38,0,true);cv.setUint32(42,offset,true);cd.set(nb,46);
  cdParts.push(cd);offset+=lh.length+db.length;
 }
 const cdSize=cdParts.reduce((a,b)=>a+b.length,0);
 const eocd=new Uint8Array(22),ev=new DataView(eocd.buffer);
 ev.setUint32(0,0x06054b50,true);ev.setUint16(4,0,true);ev.setUint16(6,0,true);
 ev.setUint16(8,entries.length,true);ev.setUint16(10,entries.length,true);
 ev.setUint32(12,cdSize,true);ev.setUint32(16,offset,true);ev.setUint16(20,0,true);
 return new Blob([...parts,...cdParts,eocd],{type:'application/zip'});
}

/* Local JSON & ZIP Backup / Restore */
$('file').setAttribute('accept','.json,.zip,application/json,application/zip');
$('importBtn').textContent='JSON / ZIP बैकअप वापस लाएँ';

$('export').onclick=()=>{
 const blob=new Blob([JSON.stringify({version:4,exportedAt:new Date().toISOString(),books,sessions,goals},null,2)],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='my-reading-library-backup.json';a.click();URL.revokeObjectURL(a.href);
 showToast('JSON बैकअप डाउनलोड शुरू हो गया।');
};

$('exportZipBtn').onclick=async()=>{
 $('exportZipBtn').disabled=true;
 try{
  showToast('ZIP आर्काइव तैयार हो रहा है…');
  const enc=new TextEncoder();
  const entries=[{name:'library-backup.json',bytes:enc.encode(JSON.stringify({version:4,exportedAt:new Date().toISOString(),books,sessions,goals},null,2))}];
  const files=await LibraryDB.getAll('files').catch(()=>[]);
  for(const f of files){
   if(!f.blob) continue;
   const safeName=String(f.name||f.id).replace(/[\\/:*?"<>|]/g,'_');
   entries.push({name:`ebooks/${f.id}-${safeName}`,bytes:new Uint8Array(await f.blob.arrayBuffer())});
  }
  const covers=await LibraryDB.getAll('covers').catch(()=>[]);
  for(const c of covers){
   if(!c.blob) continue;
   const ext=(c.mimeType||'image/jpeg').split('/')[1]||'jpg';
   entries.push({name:`covers/${c.id}.${ext}`,bytes:new Uint8Array(await c.blob.arrayBuffer())});
  }
  const zipBlob=buildZipBlob(entries);
  const a=document.createElement('a');a.href=URL.createObjectURL(zipBlob);a.download=`my-reading-library-backup-${getLocalDate()}.zip`;a.click();URL.revokeObjectURL(a.href);
  showToast(`ZIP डाउनलोड शुरू हुआ (${entries.length} फ़ाइलें)।`);
 }catch(err){
  showToast('ZIP बनाने में समस्या आई: '+(err.message||'त्रुटि'));
 }finally{
  $('exportZipBtn').disabled=false;
 }
};

let pendingImport=null;
$('importBtn').onclick=()=>$('file').click();
$('file').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{
  let data=null,zipFiles=new Map(),zipCovers=new Map();
  const isZip=file.name.toLowerCase().endsWith('.zip')||file.type==='application/zip'||file.type==='application/x-zip-compressed';
  if(isZip){
   const zip=await parseZipEntries(file);
   const jsonKey=zip.entries.has('library-backup.json')?'library-backup.json':Array.from(zip.entries.keys()).find(k=>k.toLowerCase().endsWith('.json'));
   if(!jsonKey) throw new Error('ZIP में बैकअप JSON नहीं मिला');
   data=JSON.parse(await zip.readEntryText(jsonKey));
   const rawBooks=Array.isArray(data)?data:data.books;
   if(!Array.isArray(rawBooks)) throw new Error();
   const entryKeys=Array.from(zip.entries.keys());
   for(const rb of rawBooks){
    if(rb?.fileId){
     const prefix=`ebooks/${rb.fileId}-`;
     const matchKey=entryKeys.find(k=>k.startsWith(prefix));
     if(matchKey){
      const bytes=await zip.readEntryBytes(matchKey);
      if(bytes){
       const origName=rb.fileName||matchKey.slice(prefix.length);
       zipFiles.set(String(rb.fileId),{id:String(rb.fileId),bookId:String(rb.id||''),name:origName,mimeType:guessMimeFromExt(origName),ext:rb.fileType||detectFileType({name:origName,type:''}),size:bytes.byteLength,blob:new Blob([bytes],{type:guessMimeFromExt(origName)}),addedAt:new Date().toISOString()});
      }
     }
    }
    if(rb?.customCoverId){
     const cPrefix=`covers/${rb.customCoverId}.`;
     const cKey=entryKeys.find(k=>k.startsWith(cPrefix));
     if(cKey){
      const bytes=await zip.readEntryBytes(cKey);
      if(bytes){
       const mime=guessMimeFromExt(cKey);
       zipCovers.set(String(rb.customCoverId),{id:String(rb.customCoverId),bookId:String(rb.id||''),mimeType:mime,size:bytes.byteLength,blob:new Blob([bytes],{type:mime}),updatedAt:new Date().toISOString()});
      }
     }
    }
   }
  }else{
   data=JSON.parse(await file.text());
  }

  const rawB=Array.isArray(data)?data:data.books;if(!Array.isArray(rawB))throw new Error();
  const ib=rawB.map(normalizeBook).filter(Boolean),hasS=Boolean(!Array.isArray(data)&&Array.isArray(data.sessions)),is=hasS?deduplicateSessions(data.sessions):[];
  const ig=(!Array.isArray(data)&&data.goals&&typeof data.goals==='object')?normalizeGoals(data.goals):null;
  pendingImport={books:ib,sessions:is,hasSessions:hasS,goals:ig,zipFiles,zipCovers};
  const extraCount=zipFiles.size+zipCovers.size;
  $('importSummary').textContent=`फ़ाइल में ${ib.length} किताबें${hasS?`, ${is.length} Reading Sessions`:''}${extraCount?`, और ${zipFiles.size} ई-बुक / ${zipCovers.size} कवर फ़ाइलें`:''} मिले। आप इन्हें कैसे जोड़ना चाहते हैं?`;
  $('importModal').hidden=false;
 }catch(err){showToast('यह सही JSON या ZIP Reading Library बैकअप फ़ाइल नहीं है।');}
};

async function restorePendingBinaryAssets(targetBooks){
 if(!pendingImport) return;
 for(const b of targetBooks){
  if(b.fileId && pendingImport.zipFiles?.has(b.fileId)) await LibraryDB.put('files',pendingImport.zipFiles.get(b.fileId)).catch(()=>{});
  if(b.customCoverId && pendingImport.zipCovers?.has(b.customCoverId)){
   await LibraryDB.put('covers',pendingImport.zipCovers.get(b.customCoverId)).catch(()=>{});
   revokeCustomCover(b.customCoverId);
  }
 }
}

$('importMergeBtn').onclick=async()=>{
 if(!pendingImport)return;
 const exB=new Set(books.map(b=>b.id)),addedList=[];
 for(const b of pendingImport.books){if(!exB.has(b.id)){books.push(b);exB.add(b.id);addedList.push(b);}}
 await restorePendingBinaryAssets(addedList);
 let as=0;if(pendingImport.hasSessions){const exS=new Set(sessions.map(s=>s.id));for(const s of pendingImport.sessions){if(!exS.has(s.id)){sessions.push(s);exS.add(s.id);as++;}}}
 sessions=deduplicateSessions(sessions);pendingImport=null;closeModal('importModal');safeSave(BOOKS_KEY,books);safeSave(SESSIONS_KEY,sessions);render();scheduleAutoSync();
 showToast(`${addedList.length} नई किताबें${as?` और ${as} sessions`:''} जोड़े गए।`);
};
$('importReplaceBtn').onclick=async()=>{
 if(!pendingImport)return;books=pendingImport.books;
 await restorePendingBinaryAssets(books);
 if(pendingImport.hasSessions){sessions=deduplicateSessions(pendingImport.sessions);safeSave(SESSIONS_KEY,sessions);}
 if(pendingImport.goals){goals=pendingImport.goals;safeSave(GOALS_KEY,goals);}
 pendingImport=null;closeModal('importModal');saveBooks();showToast('बैकअप से डेटा वापस आ गया।');
};

/* ============================================================
   GOOGLE DRIVE OAUTH 2.0 & CLOUD SYNC (API v3)
   ============================================================ */
let driveToken=null,driveTokenExpiresAt=0,gisLoadPromise=null,driveSyncRunning=false,autoSyncTimer=null;

function getEffectiveClientId(){const c=String(driveMeta.clientId||'').trim();return c||DEFAULT_GOOGLE_CLIENT_ID;}
function isValidClientId(cid){return Boolean(cid && cid.includes('.apps.googleusercontent.com') && !cid.startsWith('YOUR_GOOGLE_'));}
function hasValidToken(){return Boolean(driveToken && Date.now()<driveTokenExpiresAt-30000);}
function setDriveLog(msg,isErr=false){
 const log=$('driveProgressLog'),err=$('driveErrorText');
 if(isErr){err.textContent=msg;err.hidden=!msg;}
 else{err.hidden=true;if(msg){log.textContent=msg;log.hidden=false;}else{log.hidden=true;}}
}
function renderDriveUI(){
 const cid=getEffectiveClientId();
 if($('driveClientIdInput') && document.activeElement!==$('driveClientIdInput')){
  $('driveClientIdInput').value=driveMeta.clientId||(isValidClientId(DEFAULT_GOOGLE_CLIENT_ID)?DEFAULT_GOOGLE_CLIENT_ID:'');
 }
 const isFileProto=location.protocol==='file:';
 $('driveOriginWarn').hidden=!isFileProto;
 if(isFileProto) $('driveOriginWarn').textContent='⚠️ आप फ़ाइल को file:// से खोल रहे हैं। Google Sign-In केवल HTTPS (जैसे GitHub Pages / Netlify) या http://localhost पर काम करता है।';

 const connected=Boolean(hasValidToken()||driveMeta.userEmail),activeSession=hasValidToken(),badge=$('driveConnBadge');
 if(activeSession){badge.textContent='कनेक्टेड';badge.className='tag status-badge accent';}
 else if(driveMeta.userEmail){badge.textContent='टोकन समाप्त (पुनः साइन-इन)';badge.className='tag status-badge warn';}
 else{badge.textContent='कनेक्ट नहीं';badge.className='tag status-badge';}

 $('driveAccountInfo').textContent=driveMeta.userEmail?`खाता: ${driveMeta.userName?driveMeta.userName+' · ':''}${driveMeta.userEmail}`:'Google खाता कनेक्ट नहीं है।';
 $('driveConnectBtn').textContent=driveMeta.userEmail&&!activeSession?'पुनः कनेक्ट करें':'Sign in with Google';
 $('driveConnectBtn').hidden=activeSession;$('driveDisconnectBtn').hidden=!connected;
 $('driveLastSyncText').textContent='अंतिम सफल Sync: '+formatDateTime(driveMeta.lastSyncedAt);
 $('driveAutoSyncCheck').checked=Boolean(driveMeta.autoSync);

 const canAct=Boolean(isValidClientId(cid)&&(activeSession||driveMeta.userEmail)&&!driveSyncRunning);
 $('driveSyncBtn').disabled=!canAct;$('driveUploadBtn').disabled=!canAct;$('driveRestoreBtn').disabled=!canAct;
 $('driveRecoverSnapBtn').hidden=!localStorage.getItem(PRE_SYNC_SNAP_KEY);
}

function loadGisScript(){
 if(window.google?.accounts?.oauth2) return Promise.resolve(window.google.accounts.oauth2);
 if(gisLoadPromise) return gisLoadPromise;
 gisLoadPromise=new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.defer=true;
  s.onload=()=>{if(window.google?.accounts?.oauth2)resolve(window.google.accounts.oauth2);else reject(new Error('Google Identity Services लोड नहीं हो सका।'));};
  s.onerror=()=>reject(new Error('Google Sign-In स्क्रिप्ट लोड नहीं हो सकी (इंटरनेट जाँचें)।'));
  document.head.appendChild(s);
 }).catch(err=>{gisLoadPromise=null;throw err;});
 return gisLoadPromise;
}

async function requestDriveToken(promptMode='consent'){
 if(location.protocol==='file:') throw new Error('Google Sign-In के लिए HTTPS या http://localhost आवश्यक है।');
 if(navigator.onLine===false) throw new Error('इंटरनेट कनेक्शन उपलब्ध नहीं है।');
 const cid=getEffectiveClientId();if(!isValidClientId(cid)) throw new Error('कृपया पहले मान्य Google OAuth Client ID डालकर सेव करें।');
 const oauth2=await loadGisScript();
 return new Promise((resolve,reject)=>{
  const tc=oauth2.initTokenClient({
   client_id:cid,scope:DRIVE_SCOPE,
   callback:resp=>{
    if(resp.error){reject(new Error(resp.error_description||resp.error||'OAuth अनुमति अस्वीकार हुई।'));return;}
    driveToken=resp.access_token;driveTokenExpiresAt=Date.now()+((Number(resp.expires_in)||3600)*1000);resolve(driveToken);
   },
   error_callback:err=>{reject(new Error(err?.message||'Google Sign-In पॉपअप बंद हो गया या ब्लॉक हुआ।'));}
  });
  tc.requestAccessToken({prompt:promptMode});
 });
}

async function ensureDriveAuth({interactive=true}={}){
 if(hasValidToken()) return driveToken;if(!interactive) throw new Error('TOKEN_EXPIRED');
 await requestDriveToken(driveMeta.userEmail?'':'consent');await fetchDriveUserInfo();renderDriveUI();return driveToken;
}

async function driveFetch(url,options={},retryAuth=true){
 const token=await ensureDriveAuth({interactive:retryAuth});
 const headers=new Headers(options.headers||{});headers.set('Authorization','Bearer '+token);
 const res=await fetch(url,{...options,headers});
 if(res.status===401&&retryAuth){
  driveToken=null;driveTokenExpiresAt=0;await ensureDriveAuth({interactive:true});
  const h2=new Headers(options.headers||{});h2.set('Authorization','Bearer '+driveToken);return fetch(url,{...options,headers:h2});
 }
 return res;
}
async function parseDriveError(res,fallback){try{const j=await res.json();return j?.error?.message||fallback;}catch(e){return fallback+` (HTTP ${res.status})`;}}
async function fetchDriveUserInfo(){
 const res=await driveFetch('https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress)');
 if(!res.ok) throw new Error(await parseDriveError(res,'Google खाता जानकारी नहीं मिली'));
 const data=await res.json();driveMeta.userName=data.user?.displayName||'';driveMeta.userEmail=data.user?.emailAddress||'';safeSave(DRIVE_META_KEY,driveMeta);
}
async function driveFindOne(q){
 const res=await driveFetch('https://www.googleapis.com/drive/v3/files?'+new URLSearchParams({q,fields:'files(id,name,mimeType,modifiedTime,size,appProperties)',spaces:'drive',pageSize:'5'}));
 if(!res.ok) throw new Error(await parseDriveError(res,'Drive खोज विफल रही'));
 const d=await res.json();return (d.files&&d.files[0])||null;
}
async function ensureDriveFolder(name,parentId=null,role='folder'){
 const safeName=name.replace(/'/g,"\\'");
 let q=`name='${safeName}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;if(parentId) q+=` and '${parentId}' in parents`;
 const existing=await driveFindOne(q);if(existing) return existing.id;
 const meta={name,mimeType:'application/vnd.google-apps.folder',appProperties:{app:'my-reading-library',role}};if(parentId) meta.parents=[parentId];
 const res=await driveFetch('https://www.googleapis.com/drive/v3/files?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(meta)});
 if(!res.ok) throw new Error(await parseDriveError(res,`${name} फ़ोल्डर नहीं बन सका`));
 return (await res.json()).id;
}
async function ensureDriveWorkspace(){
 if(!driveMeta.rootFolderId) driveMeta.rootFolderId=await ensureDriveFolder(DRIVE_ROOT_FOLDER,null,'root');
 else{const c=await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveMeta.rootFolderId)}?fields=id,trashed`);if(!c.ok||(await c.json()).trashed)driveMeta.rootFolderId=await ensureDriveFolder(DRIVE_ROOT_FOLDER,null,'root');}
 if(!driveMeta.ebooksFolderId) driveMeta.ebooksFolderId=await ensureDriveFolder('ebooks',driveMeta.rootFolderId,'ebooks');
 if(!driveMeta.coversFolderId) driveMeta.coversFolderId=await ensureDriveFolder('covers',driveMeta.rootFolderId,'covers');
 safeSave(DRIVE_META_KEY,driveMeta);
}
async function driveUploadJson(folderId,existingId,name,obj){
 const meta={name,mimeType:'application/json',appProperties:{app:'my-reading-library',role:'metadata'}};if(!existingId) meta.parents=[folderId];
 const boundary='mrl-'+uid(),body=`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(obj)}\r\n--${boundary}--`;
 const url=existingId?`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingId)}?uploadType=multipart&fields=id,modifiedTime`:'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime';
 const res=await driveFetch(url,{method:existingId?'PATCH':'POST',headers:{'Content-Type':`multipart/related; boundary=${boundary}`},body});
 if(!res.ok) throw new Error(await parseDriveError(res,'लाइब्रेरी मेटाडेटा अपलोड विफल'));
 return await res.json();
}
async function driveUploadBinary(folderId,name,mimeType,blob,appProperties){
 const meta={name,parents:[folderId],appProperties};
 const initRes=await driveFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size',{method:'POST',headers:{'Content-Type':'application/json; charset=UTF-8','X-Upload-Content-Type':mimeType||'application/octet-stream','X-Upload-Content-Length':String(blob.size)},body:JSON.stringify(meta)});
 if(!initRes.ok) throw new Error(await parseDriveError(initRes,'फ़ाइल अपलोड प्रारंभ नहीं हो सका'));
 const uploadUrl=initRes.headers.get('Location');if(!uploadUrl) throw new Error('Drive Resumable Upload URL नहीं मिला।');
 const putRes=await fetch(uploadUrl,{method:'PUT',headers:{'Content-Type':mimeType||'application/octet-stream'},body:blob});
 if(!putRes.ok) throw new Error(await parseDriveError(putRes,'फ़ाइल अपलोड विफल रहा'));
 return await putRes.json();
}
async function driveDownloadBlob(fileId){
 const res=await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`);
 if(!res.ok) throw new Error(await parseDriveError(res,'Drive फ़ाइल डाउनलोड विफल'));return await res.blob();
}
async function uploadBookFileToDrive(b){
 if(!b.fileId||b.driveFileId)return;const rec=await LibraryDB.get('files',b.fileId);if(!rec||!rec.blob)return;
 const safeFid=String(b.fileId).replace(/[^a-zA-Z0-9_-]/g,'');
 const existing=await driveFindOne(`'${driveMeta.ebooksFolderId}' in parents and trashed=false and appProperties has { key='fileId' and value='${safeFid}' }`);
 if(existing){b.driveFileId=existing.id;return;}
 b.driveFileId=(await driveUploadBinary(driveMeta.ebooksFolderId,rec.name||(b.title+'.'+(b.fileType||'bin')),rec.mimeType||'application/octet-stream',rec.blob,{app:'my-reading-library',role:'ebook',fileId:safeFid,bookId:b.id})).id;
}
async function downloadBookFileFromDrive(b){
 if(!b.driveFileId)return null;const blob=await driveDownloadBlob(b.driveFileId),fid=b.fileId||('file-'+uid());
 const rec={id:fid,bookId:b.id,name:b.fileName||(b.title+'.'+(b.fileType||'pdf')),mimeType:blob.type||'application/octet-stream',ext:b.fileType||'pdf',size:blob.size,blob,addedAt:new Date().toISOString()};
 await LibraryDB.put('files',rec);b.fileId=fid;b.fileSize=blob.size;safeSave(BOOKS_KEY,books);return rec;
}
async function uploadCustomCoverToDrive(b){
 if(!b.customCoverId||b.driveCoverId)return;const rec=await LibraryDB.get('covers',b.customCoverId);if(!rec||!rec.blob)return;
 const safeCid=String(b.customCoverId).replace(/[^a-zA-Z0-9_-]/g,'');
 const existing=await driveFindOne(`'${driveMeta.coversFolderId}' in parents and trashed=false and appProperties has { key='coverId' and value='${safeCid}' }`);
 if(existing){b.driveCoverId=existing.id;return;}
 b.driveCoverId=(await driveUploadBinary(driveMeta.coversFolderId,`${b.id}-cover`,rec.mimeType||'image/jpeg',rec.blob,{app:'my-reading-library',role:'cover',coverId:safeCid,bookId:b.id})).id;
}
async function downloadCustomCoverFromDrive(b){
 if(!b.driveCoverId)return;const existing=b.customCoverId?await LibraryDB.get('covers',b.customCoverId).catch(()=>null):null;if(existing&&existing.blob)return;
 const blob=await driveDownloadBlob(b.driveCoverId),cid=b.customCoverId||('cov-'+uid());
 await LibraryDB.put('covers',{id:cid,bookId:b.id,mimeType:blob.type||'image/jpeg',size:blob.size,blob,updatedAt:new Date().toISOString()});b.customCoverId=cid;
}
function savePreSyncSnapshot(){try{localStorage.setItem(PRE_SYNC_SNAP_KEY,JSON.stringify({savedAt:new Date().toISOString(),books,sessions,goals}));}catch(e){}}
function bookSignature(b){return JSON.stringify({t:b.title,a:b.author,c:b.category,s:b.status,p:b.pages,cur:b.current,n:b.notes,cov:b.cover,fid:b.fileId,df:b.driveFileId,hl:b.highlights||[],bm:b.pdfBookmarks||[],rp:b.readerPos||null});}
function mergeBookLinks(w,o){const out={...w};if(!out.driveFileId&&o.driveFileId)out.driveFileId=o.driveFileId;if(!out.fileId&&o.fileId){out.fileId=o.fileId;out.fileName=o.fileName;out.fileType=o.fileType;out.fileSize=o.fileSize;}if(!out.driveCoverId&&o.driveCoverId)out.driveCoverId=o.driveCoverId;if(!out.customCoverId&&o.customCoverId)out.customCoverId=o.customCoverId;return out;}

function resolveConflictsModal(conflicts){
 return new Promise(resolve=>{
  $('conflictList').innerHTML=conflicts.map((c,i)=>`<div class="conflict-item" data-cidx="${i}"><strong>${esc(c.local.title)}</strong><div class="conflict-cols"><div class="conflict-col"><strong>📱 यह डिवाइस</strong><br>स्थिति: ${esc(c.local.status)}<br>पेज: ${c.local.current}/${c.local.pages}<br>अपडेट: ${esc(formatDateTime(c.local.updatedAt))}</div><div class="conflict-col"><strong>☁️ Google Drive</strong><br>स्थिति: ${esc(c.remote.status)}<br>पेज: ${c.remote.current}/${c.remote.pages}<br>अपडेट: ${esc(formatDateTime(c.remote.updatedAt))}</div></div><select class="conflict-choice" data-cidx="${i}"><option value="local">इस डिवाइस का संस्करण रखें</option><option value="remote">Google Drive का संस्करण रखें</option><option value="both">दोनों अलग किताब के रूप में रखें</option></select></div>`).join('');
  $('conflictModal').hidden=false;
  const cleanup=()=>{$('conflictApplyBtn').onclick=null;$('conflictCancelBtn').onclick=null;$('conflictCancelX').onclick=null;$('conflictModal').hidden=true;};
  $('conflictCancelBtn').onclick=$('conflictCancelX').onclick=()=>{cleanup();resolve(null);};
  $('conflictApplyBtn').onclick=()=>{const ch=Array.from(document.querySelectorAll('.conflict-choice')).map(s=>s.value);cleanup();resolve(ch);};
 });
}

async function runDriveSync({mode='sync',interactive=true}={}){
 if(driveSyncRunning)return;driveSyncRunning=true;setDriveLog('Google Drive से कनेक्ट हो रहा है…',false);setDriveLog('',true);renderDriveUI();
 try{
  await ensureDriveAuth({interactive});await ensureDriveWorkspace();
  setDriveLog('Drive पर मौजूदा बैकअप जाँचा जा रहा है…');
  let metaFile=null;
  if(driveMeta.metaFileId){const c=await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveMeta.metaFileId)}?fields=id,trashed`);if(c.ok){const j=await c.json();if(!j.trashed)metaFile=j;}}
  if(!metaFile){metaFile=await driveFindOne(`name='${DRIVE_META_FILENAME}' and '${driveMeta.rootFolderId}' in parents and trashed=false`);if(metaFile){driveMeta.metaFileId=metaFile.id;safeSave(DRIVE_META_KEY,driveMeta);}}
  let remoteData=null;
  if(metaFile){const dl=await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(metaFile.id)}?alt=media`);if(!dl.ok)throw new Error(await parseDriveError(dl,'Drive बैकअप पढ़ा नहीं जा सका'));remoteData=await dl.json();}
  savePreSyncSnapshot();

  if(mode==='restore'){
   if(!remoteData||!Array.isArray(remoteData.books))throw new Error('Google Drive में कोई बैकअप फ़ाइल नहीं मिली।');
   books=remoteData.books.map(normalizeBook).filter(Boolean);
   if(Array.isArray(remoteData.sessions))sessions=deduplicateSessions(remoteData.sessions);
   if(remoteData.goals)goals=normalizeGoals(remoteData.goals);
  }else if(mode==='sync'&&remoteData&&Array.isArray(remoteData.books)){
   const remoteBooks=remoteData.books.map(normalizeBook).filter(Boolean),lMap=new Map(books.map(b=>[b.id,b])),rMap=new Map(remoteBooks.map(b=>[b.id,b]));
   const allIds=new Set([...lMap.keys(),...rMap.keys()]),lastSync=driveMeta.lastSyncedAt||'',merged=[],conflicts=[];
   for(const id of allIds){
    const lb=lMap.get(id),rb=rMap.get(id);
    if(lb&&!rb)merged.push(lb);else if(!lb&&rb)merged.push(rb);
    else if(lb&&rb){
     if(bookSignature(lb)===bookSignature(rb))merged.push(mergeBookLinks(lb.updatedAt>=rb.updatedAt?lb:rb,lb.updatedAt>=rb.updatedAt?rb:lb));
     else{
      const lCh=!lastSync||(lb.updatedAt&&lb.updatedAt>lastSync),rCh=!lastSync||(rb.updatedAt&&rb.updatedAt>lastSync);
      if(lCh&&rCh)conflicts.push({local:lb,remote:rb});else if(rCh)merged.push(mergeBookLinks(rb,lb));else merged.push(mergeBookLinks(lb,rb));
     }
    }
   }
   if(conflicts.length){
    setDriveLog('विवाद समाधान की प्रतीक्षा…');const choices=await resolveConflictsModal(conflicts);
    if(!choices){setDriveLog('Sync उपयोगकर्ता द्वारा रद्द किया गया।');driveSyncRunning=false;renderDriveUI();return;}
    conflicts.forEach((c,i)=>{if(choices[i]==='local')merged.push(mergeBookLinks(c.local,c.remote));else if(choices[i]==='remote')merged.push(mergeBookLinks(c.remote,c.local));else{merged.push(c.local);merged.push({...c.remote,id:uid(),title:c.remote.title+' (Drive कॉपी)',updatedAt:new Date().toISOString()});}});
   }
   books=merged;
   if(Array.isArray(remoteData.sessions))sessions=deduplicateSessions([...sessions,...remoteData.sessions]);
   if(remoteData.goals&&(!goals.updatedAt||(remoteData.goals.updatedAt&&remoteData.goals.updatedAt>goals.updatedAt)))goals=normalizeGoals(remoteData.goals);
  }

  const toUpload=books.filter(b=>b.fileId&&!b.driveFileId);
  for(let i=0;i<toUpload.length;i++){setDriveLog(`ई-बुक अपलोड हो रही है (${i+1}/${toUpload.length}): ${toUpload[i].fileName||toUpload[i].title}…`);await uploadBookFileToDrive(toUpload[i]);}
  for(const b of books.filter(x=>x.driveFileId)){
   const lr=b.fileId?await LibraryDB.get('files',b.fileId).catch(()=>null):null;
   if(!lr||!lr.blob){setDriveLog(`ई-बुक डाउनलोड हो रही है: ${b.fileName||b.title}…`);await downloadBookFileFromDrive(b);}
  }
  for(const b of books){
   if(b.customCoverId&&!b.driveCoverId){setDriveLog(`कस्टम कवर अपलोड हो रहा है: ${b.title}…`);await uploadCustomCoverToDrive(b);}
   else if(b.driveCoverId) await downloadCustomCoverFromDrive(b).catch(()=>{});
  }
  if(mode!=='restore'){
   setDriveLog('Drive मेटाडेटा अपडेट हो रहा है…');
   const savedMeta=await driveUploadJson(driveMeta.rootFolderId,driveMeta.metaFileId,DRIVE_META_FILENAME,{schemaVersion:1,updatedAt:new Date().toISOString(),deviceId:driveMeta.deviceId,books,sessions,goals});
   driveMeta.metaFileId=savedMeta.id;
  }
  driveMeta.lastSyncedAt=new Date().toISOString();
  safeSave(DRIVE_META_KEY,driveMeta);safeSave(BOOKS_KEY,books);safeSave(SESSIONS_KEY,sessions);safeSave(GOALS_KEY,goals);
  render();setDriveLog(`✅ Sync सफलतापूर्वक पूरा हुआ (${formatDateTime(driveMeta.lastSyncedAt)})`);showToast('Google Drive Sync सफलतापूर्वक पूरा हुआ!');
 }catch(err){
  if(err.message!=='TOKEN_EXPIRED'){setDriveLog(err.message||'Google Drive Sync विफल रहा।',true);showToast(err.message||'Sync त्रुटि');}
 }finally{driveSyncRunning=false;renderDriveUI();}
}

function scheduleAutoSync(){if(!driveMeta.autoSync||!hasValidToken()||navigator.onLine===false||driveSyncRunning)return;clearTimeout(autoSyncTimer);autoSyncTimer=setTimeout(()=>runDriveSync({mode:'sync',interactive:false}),3000);}
window.addEventListener('online',()=>{if(driveMeta.autoSync&&hasValidToken())runDriveSync({mode:'sync',interactive:false});});

function saveClientIdFromInput(){
 const v=$('driveClientIdInput').value.trim();
 if(!isValidClientId(v)){showToast('कृपया मान्य .apps.googleusercontent.com Client ID डालें।');return;}
 driveMeta.clientId=v;safeSave(DRIVE_META_KEY,driveMeta);renderDriveUI();showToast('Google Client ID सेव हो गया।');
}
$('driveSaveClientBtn').onclick=saveClientIdFromInput;
$('driveClientIdInput').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();saveClientIdFromInput();}});
$('driveConnectBtn').onclick=async()=>{setDriveLog('',true);try{await requestDriveToken('consent');setDriveLog('Google खाता जानकारी प्राप्त हो रही है…');await fetchDriveUserInfo();setDriveLog(`✅ कनेक्टेड: ${driveMeta.userEmail}`);renderDriveUI();showToast('Google खाता सफलतापूर्वक कनेक्ट हुआ!');}catch(err){setDriveLog(err.message||'Sign in विफल रहा।',true);}};
$('driveDisconnectBtn').onclick=()=>{
 openConfirm({title:'Google खाता डिस्कनेक्ट करें?',message:'इससे केवल Google Drive कनेक्शन हटेगा; आपकी स्थानीय किताबें, फ़ाइलें और इतिहास सुरक्षित रहेंगे।',confirmText:'डिस्कनेक्ट करें',danger:false,onConfirm:()=>{
  if(driveToken&&window.google?.accounts?.oauth2?.revoke){try{window.google.accounts.oauth2.revoke(driveToken,()=>{});}catch(e){}}
  driveToken=null;driveTokenExpiresAt=0;driveMeta.userEmail='';driveMeta.userName='';driveMeta.rootFolderId='';driveMeta.ebooksFolderId='';driveMeta.coversFolderId='';driveMeta.metaFileId='';driveMeta.autoSync=false;
  safeSave(DRIVE_META_KEY,driveMeta);setDriveLog('');setDriveLog('',true);renderDriveUI();showToast('Google खाता डिस्कनेक्ट हो गया।');
 }});
};
$('driveAutoSyncCheck').onchange=e=>{driveMeta.autoSync=e.target.checked;safeSave(DRIVE_META_KEY,driveMeta);};
$('driveSyncBtn').onclick=()=>runDriveSync({mode:'sync',interactive:true});
$('driveUploadBtn').onclick=()=>openConfirm({title:'Drive में बैकअप अपलोड करें?',message:'यह आपके वर्तमान डिवाइस की किताबें, सेशन्स, लक्ष्य और ई-बुक फ़ाइलें Google Drive पर अपलोड/अपडेट करेगा।',confirmText:'हाँ, अपलोड करें',danger:false,onConfirm:()=>runDriveSync({mode:'upload',interactive:true})});
$('driveRestoreBtn').onclick=()=>openConfirm({title:'Google Drive से डेटा वापस लाएँ?',message:'चेतावनी: यह इस डिवाइस की किताबों और सेशन्स को Google Drive बैकअप से बदल देगा। (प्री-सिंक रिकवरी स्नैपशॉट सेव रहेगा।)',confirmText:'हाँ, Restore करें',danger:true,onConfirm:()=>runDriveSync({mode:'restore',interactive:true})});
$('driveRecoverSnapBtn').onclick=()=>{
 const raw=safeLoad(PRE_SYNC_SNAP_KEY,null);if(!raw||!Array.isArray(raw.books)){showToast('कोई प्री-सिंक बैकअप उपलब्ध नहीं है।');return;}
 openConfirm({title:'प्री-सिंक स्थिति वापस लाएँ?',message:`${formatDateTime(raw.savedAt)} के प्री-सिंक बैकअप से स्थानीय डेटा वापस लाना है?`,confirmText:'हाँ, वापस लाएँ',danger:false,onConfirm:()=>{
  books=raw.books.map(normalizeBook).filter(Boolean);if(Array.isArray(raw.sessions))sessions=deduplicateSessions(raw.sessions);if(raw.goals)goals=normalizeGoals(raw.goals);
  saveBooks({triggerSync:false});saveSessions({triggerSync:false});safeSave(GOALS_KEY,goals);showToast('प्री-सिंक डेटा वापस आ गया।');
 }});
};

render();