/* دوري كتاب السيدة فاطمة — public pages + protected Supabase administration */
const cfg=window.TOURNAMENT_SUPABASE_CONFIG||{};
// ضع هنا رابط CSV المنشور من Google Sheets (لا تضع رابط التعديل العادي).
const GOOGLE_SHEET_CSV_URL = "";
let sheetPlayers=[], sheetLoaded=false;
const supabaseReady=!!(window.supabase&&cfg.url&&cfg.anonKey&&!cfg.url.includes('PASTE_')&&!cfg.anonKey.includes('PASTE_'));
const sb=supabaseReady?window.supabase.createClient(cfg.url,cfg.anonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null;
let data={groups:[],teams:[],players:[],matches:[],events:[],lineups:[],qualifiers:[],adjustments:[]},currentUser=null,currentRole=null,cloudMode=false,activeFilter='all';
let matchDisplayLimit=8,teamHistoryLimit=8;
function playQualificationCelebration(el){
 try{
  const raw=localStorage.getItem('kotab-qualification-celebration');
  if(!raw)return;
  const marker=JSON.parse(raw);
  if(marker&&Date.now()-Number(marker.at)<2*60*1000){
   const ids=new Set((marker.team_ids||[]).map(String));
   el.querySelectorAll('.qualified-standing-row').forEach((row,i)=>{
    if(!ids.has(String(row.dataset.teamId)))return;
    row.classList.add('qualification-celebrate');
    row.querySelectorAll('td').forEach(cell=>cell.style.animationDelay=(i*90)+'ms');
   });
  }
  localStorage.removeItem('kotab-qualification-celebration');
 }catch(animationError){console.warn('تعذر تشغيل حركة إبراز التأهل:',animationError);}
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const setText=(id,v)=>{const e=document.getElementById(id);if(e)e.textContent=v};
function toast(msg){const e=document.getElementById('toast');if(!e){alert(msg);return}e.textContent=msg;e.classList.add('show');clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>e.classList.remove('show'),3500)}
const team=id=>data.teams.find(t=>String(t.id)===String(id))||{id:'',name:'فريق غير معروف',group_id:'',logo_url:'',short_name:'؟'};
const player=id=>data.players.find(p=>String(p.id)===String(id));
function parseCSV(text){const rows=[];let row=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(c==='"'&&quoted&&n==='"'){cell+='"';i++;}else if(c==='"'){quoted=!quoted;}else if(c===','&&!quoted){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&n==='\n')i++;row.push(cell);if(row.some(v=>String(v).trim()))rows.push(row);row=[];cell='';}else cell+=c;}if(cell.length||row.length){row.push(cell);rows.push(row);}return rows;}
function normalizeHeader(s){return String(s||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[أإآٱ]/g,'ا').replace(/[\s_\-.,:؛،?!؟📸]/g,'');}
function publicPhotoURL(value){const u=String(value||'').trim();if(!u)return '';let m=u.match(/drive\.google\.com\/(?:file\/d\/|drive\/u\/\d+\/folders\/|open\?[^#]*?id=|uc\?[^#]*?id=|thumbnail\?[^#]*?id=)([A-Za-z0-9_-]+)/);if(!m){try{const parsed=new URL(u);if(parsed.hostname.endsWith('drive.google.com'))m=[null,parsed.searchParams.get('id')||''];}catch(_){}}if(m&&m[1])return 'https://drive.google.com/uc?export=view&id='+m[1];return u;}
async function loadSheetPlayers(){if(!GOOGLE_SHEET_CSV_URL||GOOGLE_SHEET_CSV_URL.includes('PASTE_CSV_LINK_HERE'))return;try{const res=await fetch(GOOGLE_SHEET_CSV_URL,{cache:'no-store'});if(!res.ok)throw new Error('CSV HTTP '+res.status);const rows=parseCSV((await res.text()).replace(/^\uFEFF/,''));if(rows.length<2)return;const headers=rows[0].map(normalizeHeader);const nameIndex=headers.findIndex(h=>h.includes(normalizeHeader('الإسم الكامل'))||h.includes(normalizeHeader('الاسم الكامل')));const photoIndex=headers.findIndex(h=>h.includes(normalizeHeader('حمّل صورة شخصية واضحة لك'))||h.includes(normalizeHeader('صورة شخصية')));if(nameIndex<0||photoIndex<0)throw new Error('تعذر العثور على عمودي الاسم الكامل والصورة في CSV');const imported=[];for(let i=1;i<rows.length;i++){const full_name=String(rows[i][nameIndex]||'').trim(),photo_url=publicPhotoURL(rows[i][photoIndex]);if(!full_name)continue;imported.push({id:'sheet-'+i+'-'+full_name.toLowerCase().replace(/\s+/g,'-'),team_id:null,full_name,shirt_number:null,photo_url,active:true,sheet_imported:true});}sheetPlayers=imported;sheetLoaded=true;data.players=data.players.filter(p=>!p.sheet_imported).concat(sheetPlayers);console.info('تم تحميل لاعبي Google Sheets:',sheetPlayers.length);}catch(err){
 // Google Sheets may redirect or block browser fetch with CORS, especially when the site is opened via file://.
 // Treat sheet import as optional: keep Supabase data and the rest of the admin usable.
 sheetLoaded=true; // Avoid repeating a failing request every time loadCloud/init runs.
 console.warn('تعذر تحميل لاعبي Google Sheets (لن يتوقف الموقع بسبب ذلك):',err);
 const notice=document.getElementById('sheetNotice');
 if(notice)notice.textContent='تعذر جلب التسجيلات من Google Sheets. بيانات الموقع الأساسية باقية خدامة؛ تأكد أن الورقة منشورة للويب وأن رابط CSV صحيح، وافتح الموقع عبر Live Server أو الاستضافة بدل file://.';
 }}

const match=id=>data.matches.find(m=>String(m.id)===String(id));
function teamLogo(t,large=false){return t.logo_url?`<img class="team-logo ${large?'large':''}" src="${esc(t.logo_url)}" alt="لوغو ${esc(t.name)}" loading="lazy" onerror="this.onerror=null;this.outerHTML='<span class=\'team-logo no-image ${large?'large':''}\'>${esc((t.short_name||t.name||'ف').slice(0,2))}</span>'">`:`<span class="team-logo no-image ${large?'large':''}">${esc((t.short_name||t.name||'ف').slice(0,2))}</span>`}
function teamLink(t){return `<a class="team-link" href="team.html?id=${encodeURIComponent(t.id)}">${teamLogo(t)}<span>${esc(t.name)}</span></a>`}
function playerLink(p){return p?`<a class="player-link" href="player.html?id=${encodeURIComponent(p.id)}">${playerPhoto(p)}<span>${esc(p.full_name)}</span></a>`:'لاعب غير محدد'}
function scheduledReached(m){return !!m.scheduled_at && Date.now()>=new Date(m.scheduled_at).getTime()}
function phaseOf(m){return m?.phase||m?.match_phase||'upcoming'}
function penaltyScoreMarkup(m){const h=m?.penalty_home_score,a=m?.penalty_away_score;return h!==null&&h!==undefined&&a!==null&&a!==undefined?`<small class="penalty-score">(${Number(h)} : ${Number(a)})</small>`:''}
function mainScoreMarkup(m){return `${Number(m.home_score)||0} : ${Number(m.away_score)||0}${penaltyScoreMarkup(m)}`}
function tiedMatch(m){return !!m&&Number(m.home_score||0)===Number(m.away_score||0)}
function liveElapsedSeconds(m){if(!m)return 0;const phase=phaseOf(m);const anchor=m.phase_started_at?new Date(m.phase_started_at).getTime():0;const running=m.status==='live'&&['first_half','second_half','extra_time'].includes(phase)&&anchor>0?Math.max(0,Math.floor((Date.now()-anchor)/1000)):0;const stored=Number(m.phase_elapsed_seconds)||0;return Math.max(0,stored+running)}
function liveMinute(m){if(!m)return 0;const phase=phaseOf(m);const elapsed=liveElapsedSeconds(m);if(phase==='first_half')return Math.min(20,Math.floor(elapsed/60));if(phase==='half_time')return 20;if(phase==='second_half')return Math.min(45,20+Math.floor(elapsed/60));if(phase==='extra_time')return Math.min(90,45+Math.floor(elapsed/60));if(phase==='penalties')return 45;return Math.min(45,Number(m.current_minute??m.minute)||0)}
function displayMinute(m){const n=liveMinute(m);if(phaseOf(m)==='extra_time'&&n>45)return `45+${n-45}`;return String(n)}
function displayTimer(m){const phase=phaseOf(m);if(!m||m.status!=='live'||!['first_half','second_half','extra_time'].includes(phase))return '';const base=phase==='second_half'?1200:phase==='extra_time'?2700:0;const cap=phase==='first_half'?1200:phase==='second_half'?2700:5400;const seconds=Math.min(base+liveElapsedSeconds(m),cap);const mm=String(Math.floor(seconds/60)).padStart(2,'0'),ss=String(seconds%60).padStart(2,'0');return `${mm}:${ss}`}
function displayEventMinute(m){const n=liveMinute(m);const phase=phaseOf(m);if(phase==='first_half'&&n>=20)return '20+';if(phase==='second_half'&&n>=45)return '45+';if(phase==='extra_time'&&n>45)return `45+${n-45}`;return String(n)}
function playerPhoto(p){return p.photo_url?`<img class="player-photo" src="${esc(p.photo_url)}" alt="${esc(p.full_name)}" loading="lazy" onerror="this.onerror=null;this.classList.add('no-image');this.replaceWith(Object.assign(document.createElement('span'),{className:'player-photo no-image',textContent:'ل'}));">`:`<div class="player-photo no-image">${esc((p.full_name||'ل').slice(0,1))}</div>`}
function formatDate(value){if(!value)return'التاريخ يحدد لاحقاً';const d=new Date(value);return Number.isNaN(d.getTime())?esc(value):new Intl.DateTimeFormat('ar-MA',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(d)}
function statusLabel(m){const ph=phaseOf(m);if(m.status==='live'&&ph&&ph!=='upcoming')return ({first_half:'الشوط الأول',half_time:'استراحة بين الشوطين',second_half:'الشوط الثاني',extra_time:'الأشواط الإضافية',penalties:'ركلات الترجيح'})[ph]||'مباشرة';return m.status==='live'?'مباشرة':m.status==='finished'?'انتهت':m.status==='postponed'?'تأجلت':m.status==='cancelled'?'ألغيت':'قادمة'}
function stageLabel(m){return ({quarterfinal:'ربع النهائي',semifinal:'نصف النهائي',final:'النهائي'})[m.stage]||`المجموعة ${m.group_id||''}`}
function eventLabel(e){return ({goal:`هدف${e.goal_method==='penalty'?' من ضربة جزاء':e.goal_method==='free_kick'?' من ركلة حرة':''}`,own_goal:'هدف عكسي',yellow:'بطاقة صفراء',red:'بطاقة حمراء',second_yellow:'بطاقة صفراء ثانية وطرد',injury:'إصابة'})[e.type||e.event_type]||'حدث'}
function goalEvents(){return data.events.filter(e=>(e.type||e.event_type)==='goal')}
function renderStats(){const teams=data.teams.length,matches=data.matches.length,players=data.players.filter(p=>p.active!==false).length,goals=goalEvents().length+data.events.filter(e=>(e.type||e.event_type)==='own_goal').length;setText('teamCount',teams);setText('matchCount',matches);setText('playerCount',players);setText('goalCount',goals);setText('heroTeamCount',teams);setText('heroMatchCount',matches);setText('heroGoalCount',goals)}
function renderMatches(){
 const el=document.getElementById('matchList');if(!el)return;
 let rows=data.matches.filter(m=>activeFilter==='all'||m.status===activeFilter).sort((a,b)=>(Number(b.status==='live')-Number(a.status==='live'))||(new Date(b.scheduled_at||0)-new Date(a.scheduled_at||0)));
 const visible=rows.slice(0,matchDisplayLimit);
 if(!rows.length){el.innerHTML='<div class="empty">لم يتم الإعلان عن المباريات بعد.</div>';return}
 const cards=visible.map(m=>{const h=team(m.home_team_id),a=team(m.away_team_id),upcoming=m.status==='upcoming'||m.status==='postponed'||!m.status,score=upcoming?'VS':mainScoreMarkup(m),time=m.scheduled_at?formatDate(m.scheduled_at):'سيُعلن عن الموعد لاحقاً';return `<a class="match-card match-card-link" data-live-match="${esc(m.id)}" href="match.html?id=${encodeURIComponent(m.id)}"><div class="match-meta"><span>${esc(stageLabel(m))}</span><span class="status ${esc(m.status||'upcoming')}">${statusLabel(m)}</span></div><div class="match-teams"><div class="match-team"><span class="team-link">${teamLogo(h)}<span>${esc(h.name)}</span></span></div><div class="score">${score}</div><div class="match-team"><span class="team-link">${teamLogo(a)}<span>${esc(a.name)}</span></span></div></div><div class="match-date">${esc(time)}</div>${m.status==='live'?`<div class="live-timer">● ${esc(displayTimer(m))} <small>${esc(displayMinute(m))}′</small></div>`:''}<div class="match-open-label">عرض تفاصيل المباراة ←</div></a>`}).join('');
 el.innerHTML=cards+(rows.length>visible.length?`<div class="match-more-wrap"><button type="button" class="btn btn-secondary" id="showMoreMatches">إظهار المزيد (${Math.min(8,rows.length-visible.length)} مباريات أخرى)</button></div>`:'');
 document.getElementById('showMoreMatches')?.addEventListener('click',()=>{matchDisplayLimit+=8;renderMatches()});
}
function teamDeductions(teamId){return data.adjustments.filter(x=>String(x.team_id)===String(teamId)).reduce((a,x)=>({goals:a.goals+Number(x.goals_deduction||0),points:a.points+Number(x.points_deduction||0)}),{goals:0,points:0})}
function computeStandings(groupId){const rows=data.teams.filter(t=>String(t.group_id)===String(groupId)).map(t=>({team:t,played:0,w:0,d:0,l:0,gf:0,ga:0,pts:0})),byId=new Map(rows.map(r=>[String(r.team.id),r]));data.matches.filter(m=>(m.stage||'groups')==='groups'&&String(m.group_id)===String(groupId)&&m.status==='finished').forEach(m=>{const h=byId.get(String(m.home_team_id)),a=byId.get(String(m.away_team_id));if(!h||!a)return;const hs=Number(m.home_score)||0,as=Number(m.away_score)||0;h.played++;a.played++;h.gf+=hs;h.ga+=as;a.gf+=as;a.ga+=hs;if(hs>as){h.w++;h.pts+=3;a.l++}else if(hs<as){a.w++;a.pts+=3;h.l++}else{h.d++;a.d++;h.pts++;a.pts++}});rows.forEach(r=>{const d=teamDeductions(r.team.id);r.gf-=d.goals;r.pts-=d.points;r.goalDeduction=d.goals;r.pointDeduction=d.points});return rows.sort((a,b)=>(String(a.team.name).trim()==='الرعد'?-1:String(b.team.name).trim()==='الرعد'?1:0)||b.pts-a.pts||b.gf-a.gf||(b.gf-b.ga)-(a.gf-a.ga)||a.team.name.localeCompare(b.team.name,'ar'))}
function renderStandings(){
 const el=document.getElementById('standingsList');if(!el)return;
 const isStandingsPage=!!document.querySelector('.page-hero');
 const selectedTab=el.querySelector('[data-standings-tab].active')?.dataset.standingsTab||'groups';
 const groupView=data.groups.map(g=>{const rows=computeStandings(g.id);return `<article class="standings-card"><h3>${esc(g.name)} <span class="group-tag">${rows.length} فرق</span></h3><div class="table-wrap"><table><thead><tr><th>#</th><th>الفريق</th><th>لعب</th><th>له</th><th>عليه</th><th>الفارق</th><th>النقاط</th></tr></thead><tbody>${rows.map((r,i)=>{const saved=data.qualifiers.find(q=>String(q.group_id)===String(g.id));const position=saved&&String(saved.first_team_id)===String(r.team.id)?1:saved&&String(saved.second_team_id)===String(r.team.id)?2:0;return `<tr class="${position?'qualified-standing-row':''}" data-group-id="${esc(g.id)}" data-team-id="${esc(r.team.id)}"><td class="rank">${i+1}</td><td class="team-name-cell">${teamLink(r.team)}${position?`<small class="qualification-tag" title="${position===1?'المتأهل الأول':'المتأهل الثاني'}">متأهل ✓</small>`:''}</td><td>${r.played}</td><td>${r.gf}</td><td>${r.ga}</td><td>${r.gf-r.ga}</td><td><strong>${r.pts}</strong></td></tr>`}).join('')||'<tr><td colspan="7">لا توجد فرق مسجلة في هذه المجموعة.</td></tr>'}</tbody></table></div></article>`}).join('')||'<div class="empty">لم تتم إضافة المجموعات بعد.</div>';
 if(!isStandingsPage){el.innerHTML=groupView;playQualificationCelebration(el);return;}
 const groups=[...data.groups].sort((a,b)=>String(a.name).localeCompare(String(b.name),'en'));
 const ranked=groups.map(g=>({g,rows:computeStandings(g.id)}));
 const get=(letter,pos)=>{const x=ranked.find(x=>String(x.g.id).toLowerCase()===letter);const saved=data.qualifiers.find(q=>String(q.group_id)===String(x?.g.id));const selected=pos===0?saved?.first_team_id:saved?.second_team_id;return data.teams.find(t=>String(t.id)===String(selected)&&String(t.group_id)===String(x?.g.id))||null};
 const seeded=[get('a',0),get('b',1),get('b',0),get('a',1),get('c',0),get('d',1),get('d',0),get('c',1)];
 const stageMatches=stage=>data.matches.filter(m=>m.stage===stage).sort((a,b)=>new Date(a.scheduled_at||0)-new Date(b.scheduled_at||0));
 const findMatch=(stage,a,b)=>stageMatches(stage).find(m=>[String(m.home_team_id),String(m.away_team_id)].sort().join('|')===[String(a?.id||''),String(b?.id||'')].sort().join('|'));
 const scoreText=m=>!m?'':(m.status==='upcoming'||m.status==='postponed'?'VS':`${Number(m.home_score)||0} - ${Number(m.away_score)||0}`);
 const winner=m=>{if(!m||m.status!=='finished')return null;const hs=Number(m.home_score)||0,as=Number(m.away_score)||0;if(hs===as){const ph=m.penalty_home_score,pa=m.penalty_away_score;if(ph==null||pa==null||Number(ph)===Number(pa))return null;return Number(ph)>Number(pa)?team(m.home_team_id):team(m.away_team_id)}return hs>as?team(m.home_team_id):team(m.away_team_id)};
 const matchCard=(title,a,b,stage,idx)=>{const m=a&&b?findMatch(stage,a,b):stageMatches(stage)[idx];const h=m?team(m.home_team_id):a,away=m?team(m.away_team_id):b;const w=winner(m);return `<article class="bracket-match ${w?'match-decided':''}"><div class="bracket-match-title">${title}${m&&m.status==='live'?'<span class="bracket-live">مباشر</span>':''}</div><div class="bracket-side ${w&&String(w.id)===String(h.id)?'bracket-winner':''}"><span>${h?.id?teamLogo(h):''}<span>${h?.id?esc(h.name):'لم يُحدد بعد'}</span></span><b>${m?(m.status==='upcoming'||m.status==='postponed'?'—':(String(h.id)===String(m.home_team_id)?Number(m.home_score)||0:Number(m.away_score)||0)):'—'}</b></div><div class="bracket-side ${w&&String(w.id)===String(away.id)?'bracket-winner':''}"><span>${away?.id?teamLogo(away):''}<span>${away?.id?esc(away.name):'لم يُحدد بعد'}</span></span><b>${m?(m.status==='upcoming'||m.status==='postponed'?'—':(String(away.id)===String(m.home_team_id)?Number(m.home_score)||0:Number(m.away_score)||0)):'—'}</b></div>${m?`<a class="bracket-details" href="match.html?id=${encodeURIComponent(m.id)}">تفاصيل المباراة ←</a>`:''}</article>`};
 const qfPairs=[[seeded[0],seeded[1]],[seeded[2],seeded[3]],[seeded[4],seeded[5]],[seeded[6],seeded[7]]];
 const qfMatches=qfPairs.map((p,i)=>p[0]&&p[1]?(findMatch('quarterfinal',p[0],p[1])||null):(stageMatches('quarterfinal')[i]||null));
 const qfCards=qfPairs.map((p,i)=>{const m=qfMatches[i];return matchCard(`ربع النهائي · ${i+1}`,m?team(m.home_team_id):p[0],m?team(m.away_team_id):p[1],'quarterfinal',i)}).join('');
 const semiWinners=[winner(qfMatches[0]),winner(qfMatches[1]),winner(qfMatches[2]),winner(qfMatches[3])];
 const semiMatches=stageMatches('semifinal');
 const semiCards=[matchCard('نصف النهائي · 1',semiWinners[0],semiWinners[1],'semifinal',0),matchCard('نصف النهائي · 2',semiWinners[2],semiWinners[3],'semifinal',1)].join('');
 const finalWinners=[winner(semiMatches[0]),winner(semiMatches[1])];
 const finalCard=matchCard('النهائي',finalWinners[0],finalWinners[1],'final',0);
 const qfTop=qfPairs.slice(0,2).map((p,i)=>matchCard(`ربع النهائي · ${i+1}`,qfMatches[i]?team(qfMatches[i].home_team_id):p[0],qfMatches[i]?team(qfMatches[i].away_team_id):p[1],'quarterfinal',i)).join('');
 const qfBottom=qfPairs.slice(2,4).map((p,i)=>matchCard(`ربع النهائي · ${i+3}`,qfMatches[i+2]?team(qfMatches[i+2].home_team_id):p[0],qfMatches[i+2]?team(qfMatches[i+2].away_team_id):p[1],'quarterfinal',i+2)).join('');
 const qualifierShowcase=`<section class="qualified-showcase"><div class="qualified-showcase-head"><span class="eyebrow green">الطريق إلى اللقب</span><h3>الفرق المتأهلة رسمياً</h3><p>الاختيارات المعتمدة من إدارة البطولة</p></div><div class="qualified-group-grid">${ranked.map(({g})=>{const saved=data.qualifiers.find(q=>String(q.group_id)===String(g.id));const a=saved?team(saved.first_team_id):null,b=saved?team(saved.second_team_id):null;return `<article class="qualified-group-card"><h4>${esc(g.name)}</h4><div class="qualified-team ${a?.id?'is-qualified':''}"><span class="qualified-place first">1</span>${a?.id?teamLogo(a):'<span class="qualified-placeholder">؟</span>'}<strong>${a?.id?esc(a.name):'لم يُحدد بعد'}</strong><small>المتأهل الأول</small></div><div class="qualified-team ${b?.id?'is-qualified':''}"><span class="qualified-place second">2</span>${b?.id?teamLogo(b):'<span class="qualified-placeholder">؟</span>'}<strong>${b?.id?esc(b.name):'لم يُحدد بعد'}</strong><small>المتأهل الثاني</small></div></article>`}).join('')}</div></section>`;
 const knockout=`<section class="bracket-shell">${qualifierShowcase}<div class="bracket-heading"><div><span class="eyebrow green">الطريق إلى اللقب</span><h2>رسم الأدوار الإقصائية</h2><p>تُحدد الفرق المتأهلة يدوياً من الإدارة. المواجهات ثابتة حسب ترتيب الاختيار، والتعادل يُحسم بضربات الترجيح.</p></div><span class="bracket-format">8 فرق · 7 مباريات</span></div><div class="knockout-bracket bracket-desktop"><div class="bracket-round bracket-quarter"><h3>ربع النهائي <small>8 فرق</small></h3>${qfCards}</div><div class="bracket-round bracket-semi"><h3>نصف النهائي <small>4 فرق</small></h3>${semiCards}</div><div class="bracket-round bracket-final"><h3>النهائي <small>مباراة اللقب</small></h3>${finalCard}<div class="champion-placeholder">🏆<span>بطل الدوري</span></div></div></div><div class="bracket-mobile"><div class="mobile-bracket-half mobile-bracket-top"><h3>المسار العلوي</h3><div class="mobile-qf-pair">${qfTop}</div><div class="mobile-connector">↓</div><div class="mobile-semi">${matchCard('نصف النهائي · 1',semiWinners[0],semiWinners[1],'semifinal',0)}</div></div><div class="mobile-final-center"><div class="mobile-connector">↓</div><h3>النهائي</h3>${finalCard}<div class="champion-placeholder">🏆<span>بطل الدوري</span></div><div class="mobile-connector">↑</div></div><div class="mobile-bracket-half mobile-bracket-bottom"><div class="mobile-semi">${matchCard('نصف النهائي · 2',semiWinners[2],semiWinners[3],'semifinal',1)}</div><div class="mobile-connector">↑</div><div class="mobile-qf-pair">${qfBottom}</div><h3>المسار السفلي</h3></div></div><p class="bracket-note">ربع النهائي: الأول من المجموعة A ضد الثاني من B، والأول من B ضد الثاني من A؛ والأول من C ضد الثاني من D، والأول من D ضد الثاني من C. الفائزون يتقدمون تلقائياً في الرسم حسب النتائج المسجلة، والتعادل يُحسم بضربات الترجيح.</p></section>`;
 el.innerHTML=`<div class="standings-tabs" role="tablist" aria-label="التبديل بين الترتيب والأدوار الإقصائية"><button type="button" class="standings-tab ${selectedTab==='groups'?'active':''}" data-standings-tab="groups" aria-selected="${selectedTab==='groups'}">المجموعات</button><button type="button" class="standings-tab ${selectedTab==='knockout'?'active':''}" data-standings-tab="knockout" aria-selected="${selectedTab==='knockout'}">الأدوار الإقصائية</button></div><div class="standings-panel" data-standings-panel="groups" ${selectedTab==='groups'?'':'hidden'}>${groupView}</div><div class="standings-panel" data-standings-panel="knockout" ${selectedTab==='knockout'?'':'hidden'}>${knockout}</div>`;
 el.querySelectorAll('[data-standings-tab]').forEach(btn=>btn.addEventListener('click',()=>{const target=btn.dataset.standingsTab;el.querySelectorAll('[data-standings-tab]').forEach(b=>{const active=b===btn;b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active))});el.querySelectorAll('[data-standings-panel]').forEach(panel=>panel.hidden=panel.dataset.standingsPanel!==target)}));
  playQualificationCelebration(el);
}
function renderTeams(){const el=document.getElementById('teamList');if(el){el.innerHTML=data.teams.map(t=>`<a class="team-card" href="team.html?id=${encodeURIComponent(t.id)}">${teamLogo(t,true)}<div><strong>${esc(t.name)}</strong><small>${esc(data.groups.find(g=>String(g.id)===String(t.group_id))?.name||'المجموعة غير محددة')}</small></div></a>`).join('')||'<div class="empty">لم يتم تسجيل الفرق بعد.</div>'}setText('teamCount',data.teams.length);const reg=document.getElementById('registeredTeams');if(reg)reg.innerHTML=data.teams.map(t=>`<a class="team-card" href="team.html?id=${encodeURIComponent(t.id)}">${teamLogo(t,true)}<div><strong>${esc(t.name)}</strong><small>${esc(data.groups.find(g=>String(g.id)===String(t.group_id))?.name||'المجموعة غير محددة')} · ${data.players.filter(p=>String(p.team_id)===String(t.id)).length} لاعب</small></div></a>`).join('')||'<div class="empty">لا توجد تسجيلات بعد.</div>'}
function playerGoalCount(p){return goalEvents().filter(e=>String(e.player_id||'')===String(p.id)||(!e.player_id&&e.player_name===p.full_name&&String(e.team_id)===String(p.team_id))).length}

function renderTeamMatchHistory(t){
 const rows=data.matches.filter(m=>String(m.home_team_id)===String(t.id)||String(m.away_team_id)===String(t.id));
 const rank={live:0,finished:1,upcoming:2,postponed:3,cancelled:4};
 rows.sort((a,b)=>{const ra=rank[a.status]??2,rb=rank[b.status]??2;if(ra!==rb)return ra-rb;const ta=new Date(a.scheduled_at||0).getTime(),tb=new Date(b.scheduled_at||0).getTime();return a.status==='upcoming'||a.status==='postponed'?ta-tb:tb-ta;});
 if(!rows.length)return '<div class="empty">لا توجد مباريات مسجلة لهذا الفريق بعد.</div>';
 const visible=rows.slice(0,teamHistoryLimit);
 const cards=visible.map(m=>{const h=team(m.home_team_id),a=team(m.away_team_id),waiting=['upcoming','postponed'].includes(m.status)||!m.status,score=m.status==='cancelled'?'—':waiting?'VS':mainScoreMarkup(m);return `<a class="match-card team-history-card" href="match.html?id=${encodeURIComponent(m.id)}"><div class="match-meta"><span>${esc(stageLabel(m))}</span><span class="status ${esc(m.status||'upcoming')}">${statusLabel(m)}</span></div><div class="match-teams"><span>${teamLogo(h)}<b>${esc(h.name)}</b></span><strong>${score}</strong><span>${teamLogo(a)}<b>${esc(a.name)}</b></span></div><small class="match-date">${esc(formatDate(m.scheduled_at))}</small></a>`}).join('');
 return cards+(rows.length>visible.length?`<div class="match-more-wrap"><button type="button" class="btn btn-secondary" id="showMoreTeamMatches">إظهار المزيد (${Math.min(8,rows.length-visible.length)} مباريات أخرى)</button></div>`:'');
}

function renderTeamDetail(){const el=document.getElementById('teamDetail');if(!el)return;const id=new URLSearchParams(location.search).get('id'),t=data.teams.find(x=>String(x.id)===String(id));if(!t){el.innerHTML='<div class="empty">الفريق غير موجود أو لم يتم تسجيله.</div>';return}const players=data.players.filter(p=>String(p.team_id)===String(t.id)&&p.active!==false).sort((a,b)=>Number(Boolean(b.is_captain))-Number(Boolean(a.is_captain))||String(a.full_name||'').localeCompare(String(b.full_name||''),'ar'));el.innerHTML=`<section class="team-detail-head">${teamLogo(t,true)}<div><h1>${esc(t.name)}</h1><p>${esc(data.groups.find(g=>String(g.id)===String(t.group_id))?.name||'المجموعة غير محددة')} · ${players.length} لاعب مسجل</p></div></section><section class="section-block team-lineup-section"><div class="section-heading"><div><h2>تشكيلة الفريق</h2><p>الخطة الأساسية · خمسة لاعبين ميدانيين</p></div></div>${(()=>{const rows=data.lineups.filter(x=>String(x.team_id)===String(t.id)).sort((a,b)=>Number(a.slot)-Number(b.slot));const formation=rows[0]?.formation||'2-2-1';const parts=formation.split('-').map(Number);let pos=0;const groups=parts.map(n=>{const current=rows.slice(pos,pos+n);pos+=n;return {n,players:current}}).reverse();return `<div class="team-lineup-pitch"><div class="pitch-markings" aria-hidden="true"><span class="pitch-half-line"></span><span class="pitch-center-circle"></span><span class="pitch-box pitch-box-top"></span><span class="pitch-box pitch-box-bottom"></span></div><div class="lineup-formation-label">الخطة ${esc(formation)}</div><div class="team-lineup-rows">${groups.map(({n,players:current})=>`<div class="team-lineup-row" style="--lineup-count:${n}">${current.map(x=>{const pl=player(x.player_id);return pl?`<a class="team-lineup-player" href="player.html?id=${encodeURIComponent(pl.id)}">${playerPhoto(pl)}<span>${esc(pl.full_name)}</span></a>`:''}).join('')||'<span class="lineup-empty">—</span>'}</div>`).join('')}</div>${rows.length?'':'<span class="lineup-empty">لم تحدد التشكيلة بعد</span>'}</div>`})()}</section><section class="player-stats-grid"><article><strong>${data.matches.filter(m=>m.status==='finished'&&(String(m.home_team_id)===String(t.id)||String(m.away_team_id)===String(t.id))).length}</strong><span>المباريات</span></article><article><strong>${data.events.filter(e=>String(e.team_id)===String(t.id)&&(e.type==='goal'||e.type==='own_goal')).length}</strong><span>الأهداف من الأحداث</span></article><article><strong>${data.events.filter(e=>String(e.team_id)===String(t.id)&&e.type==='yellow').length}</strong><span>البطاقات الصفراء</span></article></section><section class="section-block"><div class="section-heading"><div><h2>لاعبو الفريق</h2><p>الأسماء والصور والأهداف المسجلة.</p></div></div><div class="player-grid">${players.map(p=>`<a href="player.html?id=${encodeURIComponent(p.id)}" class="player-card player-card-link ${p.is_captain?'captain-player':''}"><div class="player-card-identity">${playerPhoto(p)}<div class="player-name-wrap"><strong>${esc(p.full_name)}</strong><small>${p.is_captain?'★ قائد الفريق':'لاعب'}</small></div></div><div class="player-stats"><span>${playerGoalCount(p)} هدف</span><span>${data.events.filter(e=>String(e.assist_player_id||'')===String(p.id)).length} أسيست</span></div></a>`).join('')||'<div class="empty">لم يتم تسجيل لاعبي هذا الفريق بعد.</div>'}</div></section><section class="section-block"><h2>سجل المباريات</h2><div class="match-list team-match-history">${renderTeamMatchHistory(t)}</div></section>`}
function statRows(kind){let counts={};if(kind==='goals'){goalEvents().filter(e=>String(e.player_name||'').trim()!=='اللاعب المعار').forEach(e=>{const p=player(e.player_id),name=p?.full_name||e.player_name;if(!name)return;const key=p?.id||`${name}|${e.team_id}`;if(!counts[key])counts[key]={name,team:team(e.team_id),count:0};counts[key].count++})}else if(kind==='assists'){data.events.filter(e=>e.assist_player_id||e.assist_player_name).forEach(e=>{const p=player(e.assist_player_id),name=p?.full_name||e.assist_player_name;if(!name)return;const key=p?.id||`${name}|${e.team_id}`;if(!counts[key])counts[key]={name,team:team(p?.team_id||e.team_id),count:0};counts[key].count++})}return Object.values(counts).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'ar')).slice(0,5)}
function fillStatTable(id,rows,label,empty){const el=document.getElementById(id);if(!el)return;el.innerHTML=rows.map((r,i)=>`<tr><td class="rank">${i+1}</td><td>${esc(r.name)}</td><td>${teamLink(r.team)}</td><td><strong>${r.count}${label}</strong></td></tr>`).join('')||`<tr><td colspan="4">${empty}</td></tr>`}
function renderPlayerDetail(){const el=document.getElementById('playerDetail');if(!el)return;const id=new URLSearchParams(location.search).get('id'),p=player(id);if(!p){el.innerHTML='<div class="empty">اللاعب غير موجود.</div>';return}const ev=data.events.filter(e=>String(e.player_id)===String(p.id)),goals=ev.filter(e=>['goal','own_goal'].includes(e.type||e.event_type)).length,cards=ev.filter(e=>['yellow','red','second_yellow'].includes(e.type||e.event_type)).length,assists=data.events.filter(e=>String(e.assist_player_id||'')===String(p.id)).length;el.innerHTML=`<section class="player-profile">${playerPhoto(p)}<div><h1>${esc(p.full_name)}</h1><p>${teamLink(team(p.team_id))}</p><small>${p.shirt_number?'رقم القميص '+esc(p.shirt_number):'لاعب'}</small></div></section><section class="player-stats-grid"><article><strong>${goals}</strong><span>الأهداف</span></article><article><strong>${assists}</strong><span>الأسيست</span></article><article><strong>${cards}</strong><span>البطاقات</span></article></section><section class="section-block"><h2>أحداث اللاعب</h2>${ev.map(e=>`<div class="event-item"><span>${esc(e.minute??'—')}′</span><span>${esc(eventLabel(e))}</span><a href="match.html?id=${encodeURIComponent(e.match_id)}">${esc(team(e.team_id).name)}</a></div>`).join('')||'<p>لا توجد أحداث مسجلة لهذا اللاعب بعد.</p>'}</section>`}
function renderScorers(){fillStatTable('scorersList',statRows('goals'),'','ستظهر الإحصائيات بعد تسجيل الأهداف.');const cards=data.events.filter(e=>['yellow','red','second_yellow'].includes(e.type||e.event_type));const rows=data.players.filter(p=>p.team_id).map(p=>({name:p.full_name,team:team(p.team_id),count:cards.filter(e=>String(e.player_id||'')===String(p.id)).length})).filter(r=>r.count===0).sort((a,b)=>a.name.localeCompare(b.name,'ar')).slice(0,5);const el=document.getElementById('fairPlayList');if(el)el.innerHTML=rows.map((r,i)=>`<tr><td class="rank">${i+1}</td><td>${esc(r.name)}</td><td>${teamLink(r.team)}</td><td><strong>0</strong></td></tr>`).join('')||'<tr><td colspan="4">لا توجد بيانات كافية بعد لتحديد قائمة اللعب النظيف.</td></tr>'}
function fillSelect(id,rows,valueFn,labelFn,first){const el=document.getElementById(id);if(!el)return;const current=el.value;el.innerHTML=(first?`<option value="">${esc(first)}</option>`:'')+rows.map(r=>`<option value="${esc(valueFn(r))}">${esc(labelFn(r))}</option>`).join('');if(rows.some(r=>String(valueFn(r))===String(current)))el.value=current}
function fillAdminSelects(){fillSelect('newTeamGroup',data.groups,g=>g.id,g=>g.name,'اختار المجموعة');fillSelect('newPlayerTeam',data.teams,t=>t.id,t=>t.name,'اختار الفريق');fillSelect('matchHome',data.teams,t=>t.id,t=>t.name,'اختار الفريق الأول');fillSelect('matchAway',data.teams,t=>t.id,t=>t.name,'اختار الفريق الثاني');fillSelect('eventMatch',data.matches,m=>m.id,m=>`${team(m.home_team_id).name} — ${team(m.away_team_id).name} (${formatDate(m.scheduled_at)})`,'اختار المباراة');fillEventTeam();fillEventPlayers()}
function fillQualificationForm(){
 fillSelect('qualifierGroup',data.groups,g=>g.id,g=>g.name,'اختار المجموعة');
 const groupId=document.getElementById('qualifierGroup')?.value;
 const groupTeams=data.teams.filter(t=>String(t.group_id)===String(groupId));
 const saved=data.qualifiers.find(q=>String(q.group_id)===String(groupId));
 fillSelect('qualifierFirst',groupTeams,t=>t.id,t=>t.name,'اختار الفريق الأول');
 fillSelect('qualifierSecond',groupTeams,t=>t.id,t=>t.name,'اختار الفريق الثاني');
 if(saved){const a=document.getElementById('qualifierFirst'),b=document.getElementById('qualifierSecond');if(a)a.value=saved.first_team_id;if(b)b.value=saved.second_team_id;}
 const list=document.getElementById('qualifierCurrentList');
 if(list)list.innerHTML=data.qualifiers.map(q=>{const g=data.groups.find(x=>String(x.id)===String(q.group_id)),a=team(q.first_team_id),b=team(q.second_team_id);return `<article class="qualifier-admin-row"><div class="qualifier-admin-group">${esc(g?.name||'مجموعة')}</div><div class="qualifier-admin-teams"><span>🥇 ${esc(a.name)}</span><span>🥈 ${esc(b.name)}</span></div><button type="button" class="btn btn-danger qualifier-remove-btn" data-remove-qualifier="${esc(q.group_id)}">حذف المتأهلين</button></article>`}).join('')||'<p class="field-hint">لا توجد اختيارات محفوظة بعد.</p>';
}
function fillAdjustmentTeam(){fillSelect('adjustmentTeam',data.teams,t=>t.id,t=>t.name,'اختار الفريق');}

function fillEventTeam(){const m=match(document.getElementById('eventMatch')?.value);const teams=m?[team(m.home_team_id),team(m.away_team_id)]:data.teams;fillSelect('eventTeam',teams,t=>t.id,t=>t.name,'اختار الفريق');fillEventPlayers()}
function fillEventPlayers(){const tid=document.getElementById('eventTeam')?.value;const ps=data.players.filter(p=>String(p.team_id)===String(tid)&&p.active!==false);fillSelect('eventPlayer',ps,p=>p.id,p=>p.full_name,'اختار اللاعب');const eventPlayer=document.getElementById('eventPlayer');if(eventPlayer&&!Array.from(eventPlayer.options).some(o=>o.value==='borrowed'))eventPlayer.insertAdjacentHTML('beforeend','<option value="borrowed">اللاعب المعار</option>');const assist=document.getElementById('eventAssist');if(assist){const current=assist.value;assist.innerHTML='<option value="">بدون أسيست</option>'+ps.map(p=>`<option value="${esc(p.id)}">${esc(p.full_name)}</option>`).join('');if(ps.some(p=>String(p.id)===String(current)))assist.value=current}}
const lineupPositions={
 '2-2-1':['المدافع الأيمن','المدافع الأيسر','وسط أيمن','وسط أيسر','مهاجم'],
 '2-1-2':['المدافع الأيمن','المدافع الأيسر','وسط','مهاجم أيمن','مهاجم أيسر'],
 '1-2-2':['مدافع','وسط أيمن','وسط أيسر','مهاجم أيمن','مهاجم أيسر'],
 '1-3-1':['مدافع','وسط أيمن','وسط','وسط أيسر','مهاجم'],
 '3-1-1':['المدافع الأيمن','مدافع أوسط','المدافع الأيسر','وسط','مهاجم'],
 '3-2':['المدافع الأيمن','مدافع أوسط','المدافع الأيسر','مهاجم أيمن','مهاجم أيسر'],
 '2-3':['المدافع الأيمن','المدافع الأيسر','مهاجم أيمن','مهاجم أوسط','مهاجم أيسر'],
 '1-4':['مدافع','وسط أيمن','وسط أيمن متقدم','وسط أيسر متقدم','وسط أيسر'],
 '4-1':['المدافع الأيمن','مدافع أيمن أوسط','مدافع أيسر أوسط','المدافع الأيسر','مهاجم']
};
function renderLineupPositionFields(){const box=document.getElementById('lineupPositionFields');if(!box)return;const formation=document.getElementById('lineupFormation')?.value||'2-2-1';box.innerHTML=(lineupPositions[formation]||lineupPositions['2-2-1']).map((label,i)=>`<label>${label}<select id="lineupPlayer${i}" required><option value="">اختار اللاعب</option></select></label>`).join('');fillLineupPlayers();}
function fillLineupPlayers(){const tid=document.getElementById('lineupTeam')?.value;const ps=data.players.filter(p=>String(p.team_id)===String(tid)&&p.active!==false&&p.id&&!String(p.id).startsWith('sheet-'));for(let i=0;i<5;i++){const el=document.getElementById('lineupPlayer'+i);if(!el)continue;const old=el.value;el.innerHTML='<option value="">اختار اللاعب</option>'+ps.map(p=>`<option value="${esc(p.id)}">${esc(p.full_name)}</option>`).join('');if(ps.some(p=>String(p.id)===String(old)))el.value=old;}}
function fillLineupForm(){fillSelect('lineupTeam',data.teams,t=>t.id,t=>t.name,'اختار الفريق');renderLineupPositionFields();}
function renderEvents(){const el=document.getElementById('eventLog');if(!el)return;el.innerHTML=data.events.slice().sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0)).slice(0,20).map(e=>`<div class="event-item"><span class="event-minute">${esc(e.minute??'—')}${e.added_time?`+${esc(e.added_time)}`:''}′</span><span class="event-pill">${esc(eventLabel(e))}</span><span>${player(e.player_id)?playerLink(player(e.player_id)):`<strong>${esc(e.player_name||'غير محدد')}</strong>`} · ${esc(team(e.team_id).name)}${e.assist_player_name||player(e.assist_player_id)?` · أسيست: ${esc(player(e.assist_player_id)?.full_name||e.assist_player_name)}`:''}</span></div>`).join('')||'<p class="muted small">لم يتم تسجيل أي أحداث حتى الآن.</p>'}
function renderUnassignedPlayers(){const el=document.getElementById('unassignedPlayers');if(!el)return;const ps=data.players.filter(p=>p.active!==false).slice().sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0));setText('unassignedPlayerCount',ps.length);el.innerHTML=ps.map(p=>`<article class="player-card">${playerPhoto(p)}<strong>${esc(p.full_name)}</strong><small>${p.is_captain?'قائد الفريق': 'لاعب'} · ${p.team_id?esc(team(p.team_id).name):'لم يُوزّع على فريق بعد'}</small></article>`).join('')||'<div class="empty">ما كايناش تسجيلات جديدة حالياً.</div>';const notice=document.getElementById('sheetNotice');if(notice)notice.textContent=sheetLoaded?'تظهر هنا التسجيلات القادمة من الاستمارة ولاعبو قاعدة البيانات. رقم الهاتف لا يُعرض.':'تظهر هنا جميع التسجيلات الموجودة في قاعدة البيانات.'}function fillPhaseMatchSelect(){const el=document.getElementById('phaseMatch');if(!el)return;const old=el.value;el.innerHTML='<option value="">اختار المباراة للتحكم فالحالة</option>'+data.matches.map(m=>`<option value="${esc(m.id)}">${esc(team(m.home_team_id).name)} — ${esc(team(m.away_team_id).name)}</option>`).join('');if(data.matches.some(m=>String(m.id)===String(old)))el.value=old;const box=document.getElementById('phaseControls');if(box)box.hidden=!el.value}
function renderMatchDetail(){
 const el=document.getElementById('matchDetail');if(!el)return;
 const id=new URLSearchParams(location.search).get('id'),m=match(id);
 if(!m){el.innerHTML='<div class="empty">المباراة غير موجودة.</div>';return}
 const h=team(m.home_team_id),a=team(m.away_team_id);
 const events=data.events.filter(e=>String(e.match_id)===String(m.id)).sort((x,y)=>(Number(x.minute)||0)-(Number(y.minute)||0)||(Number(x.added_time)||0)-(Number(y.added_time)||0));
 const seasonStats=t=>{
  const played=data.matches.filter(x=>x.status==='finished'&&(String(x.home_team_id)===String(t.id)||String(x.away_team_id)===String(t.id)));
  let wins=0,draws=0,losses=0,goalsFor=0,goalsAgainst=0;
  for(const x of played){const isHome=String(x.home_team_id)===String(t.id),gf=Number(isHome?x.home_score:x.away_score)||0,ga=Number(isHome?x.away_score:x.home_score)||0;goalsFor+=gf;goalsAgainst+=ga;if(gf>ga)wins++;else if(gf<ga)losses++;else draws++;}
  const teamEvents=data.events.filter(e=>String(e.team_id)===String(t.id));
  return {played:played.length,wins,draws,losses,goalsFor,goalsAgainst,yellow:teamEvents.filter(e=>(e.type||e.event_type)==='yellow').length,red:teamEvents.filter(e=>['red','second_yellow'].includes(e.type||e.event_type)).length};
 };
 const hs=seasonStats(h),as=seasonStats(a);
 const singleStat=(label,value)=>`<div class="match-stat-single-line"><span>${esc(value)}</span><small>${esc(label)}</small></div>`;
 const card=(t,st)=>`<article class="match-stat-card"><h3>${esc(t.name)}</h3>${singleStat('المباريات',st.played)}${singleStat('الانتصارات',st.wins)}${singleStat('التعادلات',st.draws)}${singleStat('الخسارات',st.losses)}${singleStat('الأهداف المسجلة',st.goalsFor)}${singleStat('الأهداف المستقبلة',st.goalsAgainst)}${singleStat('البطاقات الصفراء',st.yellow)}${singleStat('البطاقات الحمراء',st.red)}</article>`;
 const matchCards=teamId=>({yellow:events.filter(e=>String(e.team_id)===String(teamId)&&(e.type||e.event_type)==='yellow').length,red:events.filter(e=>String(e.team_id)===String(teamId)&&['red','second_yellow'].includes(e.type||e.event_type)).length});
 const hc=matchCards(h.id),ac=matchCards(a.id);
 el.innerHTML=`<section class="match-detail-hero" data-live-match="${esc(m.id)}"><a href="matches.html" class="back-link">← جميع المباريات</a><div class="match-meta"><span>${esc(stageLabel(m))}</span><span class="status ${esc(m.status||'upcoming')}">${statusLabel(m)}</span></div><div class="match-detail-score"><div><a class="match-team-detail-link" href="team.html?id=${encodeURIComponent(h.id)}">${teamLogo(h,true)}<strong>${esc(h.name)}</strong></a></div><div class="detail-score">${m.status==='upcoming'||m.status==='postponed'?'VS':`${mainScoreMarkup(m)}`}<small>${esc(m.scheduled_at?formatDate(m.scheduled_at):'سيُعلن عن الموعد لاحقاً')}${m.status==='live'?`<b class="live-timer">● ${esc(displayTimer(m))} <small>${esc(displayMinute(m))}′</small></b>`:''}</small></div><div><a class="match-team-detail-link" href="team.html?id=${encodeURIComponent(a.id)}">${teamLogo(a,true)}<strong>${esc(a.name)}</strong></a></div></div></section><section class="section-block"><div class="section-heading"><div><h2>أحداث المباراة</h2><p>الأهداف والبطاقات حسب الدقيقة.</p></div></div><div class="match-timeline">${events.map(e=>`<div class="event-item"><span class="event-minute">${e.minute==null?'—':esc(e.minute)}${e.added_time?`+${esc(e.added_time)}`:''}′</span><span class="event-pill">${esc(eventLabel(e))}</span><span>${player(e.player_id)?playerLink(player(e.player_id)):`<strong>${esc(e.player_name||'لاعب')}</strong>`} · ${esc(team(e.team_id).name)}${e.assist_player_name||player(e.assist_player_id)?` · أسيست: ${esc(player(e.assist_player_id)?.full_name||e.assist_player_name)}`:''}</span></div>`).join('')||'<div class="empty">لا توجد أحداث مسجلة حتى الآن.</div>'}</div></section><section class="section-block"><div class="section-heading"><div><h2>إحصائيات المباراة والفريقين</h2><p>الحصيلة العامة من المباريات المنتهية، وبطاقات هذه المواجهة.</p></div></div><div class="match-stats-grid">${card(h,hs)}${card(a,as)}</div><div class="match-stat-card current-match-stats"><h3>إحصائيات هذه المباراة</h3>${statLine('الأهداف',Number(m.home_score)||0,Number(m.away_score)||0)}${statLine('البطاقات الصفراء',hc.yellow,ac.yellow)}${statLine('البطاقات الحمراء',hc.red,ac.red)}</div></section>`;
}
function statLine(label,left,right){return `<div class="match-stat-line"><span>${left}</span><small>${label}</small><span>${right}</span></div>`}
function renderAll(){renderStats();renderMatches();renderStandings();renderTeams();renderUnassignedPlayers();renderTeamDetail();renderPlayerDetail();renderScorers();fillAdminSelects();fillLineupForm();renderEvents();renderMatchDetail();fillPhaseMatchSelect();fillDeleteTargets();fillQualificationForm();fillAdjustmentTeam();fillAdminEditTargets()}
async function loadCloud(){
 if(!sb){cloudMode=false;return false;}
 try{
  // Load core tables independently from match_events: a broken event schema must not disable team/player administration.
  const [g,t,p,m]=await Promise.all([
   sb.from('groups').select('*').order('id'),
   sb.from('teams').select('*').order('name'),
   sb.from('players').select('*').order('full_name'),
   sb.from('matches').select('*').order('scheduled_at',{ascending:false})
  ]);
  for(const r of [g,t,p,m])if(r.error)throw r.error;
  data.groups=(g.data||[]).map(x=>({id:x.id,name:x.name}));
  data.teams=(t.data||[]).map(x=>({id:x.id,name:x.name,group_id:x.group_id,short_name:x.short_name||x.name.slice(0,1),logo_url:x.logo_url}));
  data.players=(p.data||[]).map(x=>({id:x.id,team_id:x.team_id,full_name:x.full_name,shirt_number:x.shirt_number,photo_url:x.photo_url,active:x.active,is_captain:!!x.is_captain,created_at:x.created_at}));
  data.matches=(m.data||[]).map(x=>({id:x.id,home_team_id:x.home_team_id,away_team_id:x.away_team_id,group_id:x.group_id,stage:x.stage,scheduled_at:x.scheduled_at,status:x.status,home_score:x.home_score,away_score:x.away_score,minute:x.current_minute,phase:x.match_phase||'upcoming',phase_started_at:x.phase_started_at||null,phase_elapsed_seconds:Number(x.phase_elapsed_seconds)||0,penalty_home_score:x.penalty_home_score??null,penalty_away_score:x.penalty_away_score??null}));
  if(sheetLoaded)data.players=data.players.concat(sheetPlayers);else await loadSheetPlayers();
  const ev=await sb.from('match_events').select('*').order('created_at',{ascending:false});
  if(ev.error){
   console.warn('تعذر تحميل أحداث المباريات؛ بقيت إدارة الفرق واللاعبين متاحة:',ev.error);
   data.events=[];
   setText('connectionNotice','الاتصال الأساسي خدام، لكن جدول أحداث المباريات يحتاج تحديثاً. شغّل ملف supabase_admin_repair.sql من SQL Editor.');
  }else{
   data.events=(ev.data||[]).map(x=>({id:x.id,match_id:x.match_id,team_id:x.team_id,player_id:x.player_id,player_name:x.player_name,type:x.event_type,minute:x.minute,added_time:x.added_time,description:x.description,goal_method:x.goal_method,assist_player_id:x.assist_player_id,assist_player_name:x.assist_player_name}));
   setText('connectionNotice',isStaff()?`تم الاتصال بقاعدة البيانات بصلاحية ${currentRole}.`:'تم الاتصال بقاعدة البيانات.');
  }
  const lr=await sb.from('team_lineups').select('*').order('created_at');
  if(lr.error){console.warn('جدول التشكيلات غير جاهز بعد:',lr.error.message);data.lineups=[];}else{data.lineups=lr.data||[];}
  const [qr,ar]=await Promise.all([sb.from('tournament_group_qualifiers').select('*'),sb.from('team_standing_adjustments').select('*').order('created_at',{ascending:false})]);
  if(qr.error){console.warn('جدول التأهل اليدوي غير جاهز بعد:',qr.error.message);data.qualifiers=[];}else data.qualifiers=qr.data||[];
  if(ar.error){console.warn('جدول خصومات الترتيب غير جاهز بعد:',ar.error.message);data.adjustments=[];}else data.adjustments=ar.data||[];
  cloudMode=true;
  return true;
 }catch(err){
  console.error('فشل تحميل بيانات الإدارة الأساسية:',err);
  cloudMode=false;
  setText('connectionNotice','تعذر الاتصال بالجداول الأساسية: '+(err.message||'راجع إعدادات Supabase.'));
  return false;
 }
}
async function getRole(user){currentRole=null;if(!user||!sb)return;const {data:p,error}=await sb.from('profiles').select('role').eq('id',user.id).maybeSingle();if(error){console.error(error);return}currentRole=p?.role||'viewer'}
async function refreshAuth(){if(!sb)return;const {data:{session}}=await sb.auth.getSession();currentUser=session?.user||null;await getRole(currentUser)}
function isStaff(){return !!currentUser&&['admin','editor'].includes(currentRole)}
function protectAdmin(){const page=location.pathname.split('/').pop();if(!page.startsWith('admin'))return;const notice=document.getElementById('connectionNotice');const loginForm=document.getElementById('loginForm');const links=document.getElementById('adminLinks');const welcome=document.getElementById('adminWelcome');const reg=document.getElementById('registrationForms');const events=document.getElementById('eventAdminForms');const authPanel=document.getElementById('authPanel');const logout=document.getElementById('logoutBtn');if(!supabaseReady){if(notice)notice.textContent='Supabase غير مهيأ. راجع supabase.env.example.js.';if(loginForm)loginForm.hidden=true;return}if(logout)logout.hidden=!currentUser;if(isStaff()){if(loginForm)loginForm.hidden=true;if(logout)logout.hidden=false;if(links)links.hidden=false;if(welcome)welcome.hidden=false;if(reg)reg.hidden=false;if(events)events.hidden=false;if(notice)notice.textContent=`تم تسجيل الدخول بصلاحية ${currentRole}. البيانات متصلة بقاعدة Supabase.`;if(authPanel){const msg=document.getElementById('authMessage');if(msg)msg.textContent=`مرحباً ${currentUser.email}`}if(location.hash==='#deleteAdminSection')setTimeout(()=>document.getElementById('deleteAdminSection')?.scrollIntoView({behavior:'smooth',block:'start'}),180)}else{if(links)links.hidden=true;if(welcome)welcome.hidden=true;if(reg)reg.hidden=true;if(events)events.hidden=true;if(notice)notice.textContent=currentUser?'هذا الحساب لا يملك صلاحية الإدارة.':'سجل الدخول بحساب اللجنة المنظمة للوصول إلى أدوات الإدارة.';if(authPanel&&loginForm)loginForm.hidden=false;if(page!=='admin.html')setTimeout(()=>{location.href='admin.html'},500)}}
async function insertOrUpdateMatch(m){const patch={home_score:m.home_score,away_score:m.away_score,status:m.status,current_minute:m.minute};if(m.phase)patch.match_phase=m.phase;let result=await sb.from('matches').update(patch).eq('id',m.id);if(result.error&&/match_phase.*(schema cache|column)|column.*match_phase/i.test(result.error.message||'')){const fallback={...patch};delete fallback.match_phase;result=await sb.from('matches').update(fallback).eq('id',m.id);console.warn('تم تحديث النتيجة بدون match_phase؛ شغّل migration لإتاحة أزرار مراحل المباراة.')}if(result.error)throw result.error}
async function uploadTournamentImage(file, folder){
 if(!file) return null;
 if(!file.type || !file.type.startsWith('image/')) throw new Error('اختار ملف صورة صالح.');
 if(file.size > 5 * 1024 * 1024) throw new Error('حجم الصورة خاصو ما يفوتش 5MB.');
 if(!sb) throw new Error('قاعدة البيانات غير متصلة.');
 const safeName=(file.name||'image').normalize('NFKD').replace(/[^a-zA-Z0-9._-]/g,'-').replace(/-+/g,'-').slice(-80)||'image';
 const path=`${folder}/${Date.now()}-${Math.random().toString(36).slice(2,9)}-${safeName}`;
 const {data:uploaded,error}=await sb.storage.from('tournament-images').upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type});
 if(error) throw new Error('فشل رفع الصورة. تأكد من إعداد Storage: '+error.message);
 const {data:publicData}=sb.storage.from('tournament-images').getPublicUrl(uploaded.path);
 if(!publicData?.publicUrl) throw new Error('ترفع الملف ولكن تعذر إنشاء رابط الصورة.');
 return publicData.publicUrl;
}
function setupImagePreview(inputId, previewId){
 const input=document.getElementById(inputId), preview=document.getElementById(previewId);
 if(!input||!preview)return;
 input.addEventListener('change',()=>{
  const file=input.files?.[0];
  if(!file){preview.hidden=true;preview.removeAttribute('src');return;}
  if(!file.type.startsWith('image/')){toast('اختار ملف صورة صالح.');input.value='';preview.hidden=true;return;}
  if(file.size>5*1024*1024){toast('حجم الصورة خاصو ما يفوتش 5MB.');input.value='';preview.hidden=true;return;}
  preview.src=URL.createObjectURL(file);preview.hidden=false;
 });
}
setupImagePreview('newTeamLogo','newTeamLogoPreview');
setupImagePreview('newPlayerPhoto','newPlayerPhotoPreview');
const addTeamForm=document.getElementById('addTeamForm');if(addTeamForm)addTeamForm.addEventListener('submit',async e=>{e.preventDefault();if(!isStaff()||!cloudMode){toast('سجل الدخول بحساب إداري وتأكد من اتصال قاعدة البيانات.');return}const name=document.getElementById('newTeamName').value.trim(),group_id=document.getElementById('newTeamGroup').value,logoFile=document.getElementById('newTeamLogo').files?.[0]||null,short_name=document.getElementById('newTeamShort').value.trim()||name.slice(0,2);if(!group_id){toast('اختار المجموعة.');return}try{const submit=e.target.querySelector('button[type=submit]');if(submit){submit.disabled=true;submit.textContent='جاري حفظ الفريق...'}const logo_url=await uploadTournamentImage(logoFile,'teams');const {data:r,error}=await sb.from('teams').insert({name,group_id,logo_url,short_name}).select('*').single();if(error)throw error;data.teams.push({id:r.id,name:r.name,group_id:r.group_id,logo_url:r.logo_url,short_name:r.short_name});renderAll();e.target.reset();document.getElementById('newTeamLogoPreview').hidden=true;toast('تم تسجيل الفريق بنجاح.')}catch(err){console.error(err);toast('تعذر تسجيل الفريق: '+err.message)}finally{const submit=e.target.querySelector('button[type=submit]');if(submit){submit.disabled=false;submit.textContent='حفظ الفريق'}}});
const addPlayerForm=document.getElementById('addPlayerForm');if(addPlayerForm)addPlayerForm.addEventListener('submit',async e=>{e.preventDefault();if(!isStaff()||!cloudMode){toast('سجل الدخول بحساب إداري وتأكد من اتصال قاعدة البيانات.');return}const full_name=document.getElementById('newPlayerName').value.trim(),team_id=document.getElementById('newPlayerTeam').value,is_captain=document.getElementById('newPlayerRole').value==='captain',photoFile=document.getElementById('newPlayerPhoto').files?.[0]||null;if(!team_id){toast('اختار الفريق.');return}try{const submit=e.target.querySelector('button[type=submit]');if(submit){submit.disabled=true;submit.textContent='جاري حفظ اللاعب...'}const photo_url=await uploadTournamentImage(photoFile,'players');let payload={full_name,team_id,shirt_number:null,photo_url,active:true,is_captain};let result=await sb.from('players').insert(payload).select('*').single();let captainColumnMissing=false;if(result.error&&/is_captain.*(column|schema cache)|column.*is_captain/i.test(result.error.message||'')){console.warn('قاعدة البيانات لا تحتوي is_captain؛ إعادة المحاولة بدون هذا الحقل.');const fallback={...payload};delete fallback.is_captain;result=await sb.from('players').insert(fallback).select('*').single();if(!result.error){payload=fallback;captainColumnMissing=true;}}if(result.error)throw result.error;data.players.push({id:result.data.id,...payload,is_captain:!!payload.is_captain});renderAll();e.target.reset();document.getElementById('newPlayerPhotoPreview').hidden=true;toast(captainColumnMissing?'تسجل اللاعب، لكن شغّل ملف supabase_admin_repair.sql لتفعيل صفة قائد الفريق.':'تم تسجيل اللاعب بنجاح.');}catch(err){console.error(err);toast('تعذر تسجيل اللاعب: '+err.message)}finally{const submit=e.target.querySelector('button[type=submit]');if(submit){submit.disabled=false;submit.textContent='حفظ اللاعب'}}});
const eventType=document.getElementById('eventType');if(eventType)eventType.addEventListener('change',()=>{const goals=['goal','own_goal'].includes(eventType.value);const box=document.getElementById('goalOptions');if(box)box.hidden=!goals});
const eventMatch=document.getElementById('eventMatch');if(eventMatch)eventMatch.addEventListener('change',fillEventTeam);const eventTeam=document.getElementById('eventTeam');if(eventTeam)eventTeam.addEventListener('change',fillEventPlayers);
const matchPhaseSelect=document.getElementById('phaseMatch');if(matchPhaseSelect)matchPhaseSelect.addEventListener('change',()=>{const mm=match(matchPhaseSelect.value);const box=document.getElementById('phaseControls');if(box)box.hidden=!mm;document.querySelectorAll('[data-match-phase]').forEach(b=>{if(b.dataset.matchPhase==='penalties'){b.disabled=!mm||mm.status!=='finished'||!tiedMatch(mm);b.title=b.disabled?'متاحة فقط بعد نهاية المباراة وعند التعادل':'تسجيل نتيجة ضربات الجزاء'}else if(b.dataset.matchPhase==='finished'){b.disabled=!!mm&&mm.status==='finished'&&phaseOf(mm)==='finished'} });});
document.querySelectorAll('[data-match-phase]').forEach(btn=>btn.addEventListener('click',async()=>{if(!isStaff()||!cloudMode){toast('خاصك تدخل بحساب إداري.');return}const mm=match(document.getElementById('phaseMatch')?.value);if(!mm){toast('اختار المباراة أولاً.');return}const phase=btn.dataset.matchPhase;if(phase==='extra_time'){toast('ماكايناش أشواط إضافية فهاد الدوري.');return}if(phase==='penalties'){if(mm.status!=='finished'){toast('سالي المباراة أولاً، ومن بعد تقدر تسجل ضربات الجزاء إلا كان التعادل.');return}if(!tiedMatch(mm)){toast('ضربات الجزاء متاحة فقط إذا كانت النتيجة متعادلة.');return}const homeRaw=prompt(`نتيجة ضربات الجزاء — ${team(mm.home_team_id).name}\nدخل عدد الأهداف:`,`0`);if(homeRaw===null)return;const awayRaw=prompt(`نتيجة ضربات الجزاء — ${team(mm.away_team_id).name}\nدخل عدد الأهداف:`,`0`);if(awayRaw===null)return;const ph=Number(homeRaw),pa=Number(awayRaw);if(!Number.isInteger(ph)||ph<0||!Number.isInteger(pa)||pa<0||ph===pa){toast('دخل نتيجتين صحيحتين ومختلفتين لضربات الجزاء.');return}const patch={penalty_home_score:ph,penalty_away_score:pa,status:'finished',match_phase:'penalties',current_minute:45,phase_started_at:null};const result=await sb.from('matches').update(patch).eq('id',mm.id);if(result.error){console.error(result.error);toast('تعذر حفظ نتيجة ضربات الجزاء. شغّل ملف supabase_migration_penalties.sql ثم أعد المحاولة.');return}Object.assign(mm,{penalty_home_score:ph,penalty_away_score:pa,status:'finished',phase:'penalties',minute:45,phase_started_at:null});await loadCloud();renderAll();toast('تحفظات نتيجة ضربات الجزاء وتعرضات تحت النتيجة.');return}if(['first_half','second_half'].includes(phase)&&!scheduledReached(mm)){toast('مايمكنش تبدا المباراة قبل الموعد المحدد.');return}if(phase==='second_half'&&phaseOf(mm)!=='half_time'){toast('خاصك تسجل نهاية الشوط الأول قبل بداية الشوط الثاني.');return}if(phase==='half_time'&&phaseOf(mm)!=='first_half'){toast('نهاية الشوط الأول متاحة أثناء الشوط الأول فقط.');return}if(phase==='finished'&&phaseOf(mm)==='upcoming'){toast('مايمكنش تنهي مباراة ما بداتش.');return}const status=phase==='finished'?'finished':phase==='upcoming'?'upcoming':'live';const minute=phase==='first_half'?0:phase==='half_time'?20:phase==='second_half'?20:phase==='extra_time'||phase==='penalties'||phase==='finished'?45:(mm.minute||0);const elapsed=phase==='second_half'?0:phase==='extra_time'?0:0;const startedAt=['first_half','second_half','extra_time'].includes(phase)?new Date().toISOString():null;const patch={status,match_phase:phase,current_minute:minute,phase_started_at:startedAt};let result=await sb.from('matches').update(patch).eq('id',mm.id);if(result.error&&/phase_started_at|match_phase/i.test(result.error.message||'')){delete patch.phase_started_at;result=await sb.from('matches').update(patch).eq('id',mm.id)}if(result.error){console.error(result.error);toast('تعذر تحديث حالة المباراة: '+result.error.message);return}mm.status=status;mm.phase=phase;mm.minute=minute;mm.phase_started_at=startedAt;mm.phase_elapsed_seconds=elapsed;await loadCloud();renderAll();toast('تم تحديث حالة المباراة.') }));

function deleteOptionLabel(kind,row){
 if(kind==='events'){const mm=match(row.match_id);return `${eventLabel(row)} · ${row.player_name||player(row.player_id)?.full_name||'بدون اسم'} · ${team(row.team_id).name} · ${mm?team(mm.home_team_id).name+' ضد '+team(mm.away_team_id).name:'مباراة'}`;}
 if(kind==='players')return `${row.full_name} · ${team(row.team_id).name}`;
 if(kind==='matches')return `${team(row.home_team_id).name} ضد ${team(row.away_team_id).name} · ${formatDate(row.scheduled_at)}`;
 if(kind==='teams')return `${row.name} · ${data.groups.find(g=>String(g.id)===String(row.group_id))?.name||'بدون مجموعة'}`;
 if(kind==='lineups')return `${team(row.team_id).name} · ${player(row.player_id)?.full_name||'لاعب غير معروف'} · المركز ${Number(row.slot)+1}`;
 if(kind==='adjustments')return `${team(row.team_id).name} · خصم ${row.goals_deduction||0} هدف و${row.points_deduction||0} نقطة · ${row.reason}`;
 return String(row.id);
}
function fillDeleteTargets(){
 const kind=document.getElementById('deleteKind')?.value||'events';
 const options={events:data.events,players:data.players.filter(p=>!p.sheet_imported),matches:data.matches,teams:data.teams,lineups:data.lineups,adjustments:data.adjustments};
 const rows=options[kind]||[];
 fillSelect('deleteTarget',rows,row=>row.id,row=>deleteOptionLabel(kind,row),'اختار العنصر المراد حذفه');
 const count=document.getElementById('deleteCount');if(count)count.textContent=`${rows.length} عنصر`;
}
function storageObjectPath(url){const marker='/storage/v1/object/public/tournament-images/';const value=String(url||'');const at=value.indexOf(marker);if(at<0)return null;try{return decodeURIComponent(value.slice(at+marker.length).split('?')[0]);}catch(_){return value.slice(at+marker.length).split('?')[0];}}
async function cleanupTournamentImages(urls){const paths=[...new Set(urls.map(storageObjectPath).filter(Boolean))];if(!paths.length||!sb)return;const {error}=await sb.storage.from('tournament-images').remove(paths);if(error)console.warn('تعذر حذف بعض الصور من Storage:',error.message);}
async function recalculateMatchScore(matchId){
 const {data:rows,error}=await sb.from('match_events').select('team_id,event_type').eq('match_id',matchId);if(error)throw error;
 const mm=match(matchId);if(!mm)return;
 let home=0,away=0;
 (rows||[]).forEach(ev=>{const type=ev.event_type;if(type==='goal'){if(String(ev.team_id)===String(mm.home_team_id))home++;else if(String(ev.team_id)===String(mm.away_team_id))away++;}else if(type==='own_goal'){if(String(ev.team_id)===String(mm.home_team_id))away++;else if(String(ev.team_id)===String(mm.away_team_id))home++;}});
 const {error:updateError}=await sb.from('matches').update({home_score:home,away_score:away}).eq('id',matchId);if(updateError)throw updateError;
}
async function performAdminDelete(kind,id){
 if(kind==='events'){
  const ev=data.events.find(x=>String(x.id)===String(id));if(!ev)throw new Error('الحدث غير موجود في البيانات المحمّلة.');
  const {error}=await sb.from('match_events').delete().eq('id',id);if(error)throw error;
  if(['goal','own_goal'].includes(ev.type||ev.event_type))await recalculateMatchScore(ev.match_id);
  return;
 }
 if(kind==='players'){
  const pl=data.players.find(x=>String(x.id)===String(id));if(!pl||pl.sheet_imported)throw new Error('هذا اللاعب غير محفوظ في قاعدة بيانات الدوري.');
  const {error:lineupError}=await sb.from('team_lineups').delete().eq('player_id',id);if(lineupError)throw lineupError;
  const {error}=await sb.from('players').delete().eq('id',id);if(error)throw error;
  await cleanupTournamentImages([pl.photo_url]);return;
 }
 if(kind==='matches'){
  const {error:eventsError}=await sb.from('match_events').delete().eq('match_id',id);if(eventsError)throw eventsError;
  const {error}=await sb.from('matches').delete().eq('id',id);if(error)throw error;return;
 }
 if(kind==='lineups'){
  const {error}=await sb.from('team_lineups').delete().eq('id',id);if(error)throw error;return;
 }
 if(kind==='adjustments'){const {error}=await sb.from('team_standing_adjustments').delete().eq('id',id);if(error)throw error;return;}
 if(kind==='teams'){
  const tm=data.teams.find(x=>String(x.id)===String(id));if(!tm)throw new Error('الفريق غير موجود.');
  const players=data.players.filter(p=>String(p.team_id)===String(id));
  const matches=data.matches.filter(m=>String(m.home_team_id)===String(id)||String(m.away_team_id)===String(id));
  const {error:eventError}=await sb.from('match_events').delete().eq('team_id',id);if(eventError)throw eventError;
  for(const mm of matches){const {error:matchEventError}=await sb.from('match_events').delete().eq('match_id',mm.id);if(matchEventError)throw matchEventError;}
  for(const mm of matches){const {error:matchError}=await sb.from('matches').delete().eq('id',mm.id);if(matchError)throw matchError;}
  const {error:qualifierError}=await sb.from('tournament_group_qualifiers').delete().or(`first_team_id.eq.${id},second_team_id.eq.${id}`);if(qualifierError)throw qualifierError;
  const {error:lineupError}=await sb.from('team_lineups').delete().eq('team_id',id);if(lineupError)throw lineupError;
  const {error:playerError}=await sb.from('players').delete().eq('team_id',id);if(playerError)throw playerError;
  const {error:teamError}=await sb.from('teams').delete().eq('id',id);if(teamError)throw teamError;
  await cleanupTournamentImages([tm.logo_url,...players.map(p=>p.photo_url)]);return;
 }
 throw new Error('نوع الحذف غير معروف.');
}
const deleteKind=document.getElementById('deleteKind');if(deleteKind)deleteKind.addEventListener('change',fillDeleteTargets);
const deleteButton=document.getElementById('deleteSelectedBtn');if(deleteButton)deleteButton.addEventListener('click',async()=>{
 if(currentRole!=='admin'){toast('الحذف متاح لحساب admin فقط حسب صلاحيات قاعدة البيانات.');return;}
 if(!cloudMode||!sb){toast('تأكد من الاتصال بقاعدة البيانات أولاً.');return;}
 const kind=document.getElementById('deleteKind')?.value||'events',id=document.getElementById('deleteTarget')?.value;
 if(!id){toast('اختار العنصر المراد حذفه.');return;}
 const selected=(kind==='events'?data.events:kind==='players'?data.players:kind==='matches'?data.matches:kind==='teams'?data.teams:kind==='adjustments'?data.adjustments:data.lineups).find(x=>String(x.id)===String(id));
 const label=selected?deleteOptionLabel(kind,selected):'العنصر المحدد';
 if(!confirm(`واش متأكد من حذف: ${label}؟\nهذا الإجراء نهائي وقد يحذف بيانات مرتبطة به.`))return;
 deleteButton.disabled=true;const old=deleteButton.textContent;deleteButton.textContent='جاري الحذف…';
 try{await performAdminDelete(kind,id);await loadCloud();renderAll();toast('تم الحذف وتحديث البيانات.');}
 catch(err){console.error('Admin delete failed:',err);toast('تعذر الحذف: '+(err.message||'خطأ غير معروف'));}
 finally{deleteButton.disabled=false;deleteButton.textContent=old;}
});

document.getElementById('qualifierGroup')?.addEventListener('change',fillQualificationForm);
document.getElementById('qualifierCurrentList')?.addEventListener('click',async e=>{
 const btn=e.target.closest('[data-remove-qualifier]');if(!btn)return;
 if(currentRole!=='admin'){toast('حذف المتأهلين متاح لحساب admin فقط.');return;}
 if(!cloudMode||!sb){toast('تأكد من الاتصال بقاعدة البيانات أولاً.');return;}
 const groupId=btn.dataset.removeQualifier,g=data.groups.find(x=>String(x.id)===String(groupId));
 if(!confirm(`واش متأكد من حذف المتأهلين المسجلين من ${g?.name||'هذه المجموعة'}؟ غادي يتحيدو من الرسم الإقصائي فقط، والفرق والمباريات غادي يبقاو.`))return;
 btn.disabled=true;try{const {error}=await sb.from('tournament_group_qualifiers').delete().eq('group_id',groupId);if(error)throw error;data.qualifiers=data.qualifiers.filter(q=>String(q.group_id)!==String(groupId));renderStandings();fillQualificationForm();toast('تحيدو المتأهلين من المجموعة.');}catch(err){console.error(err);toast('تعذر حذف المتأهلين: '+(err.message||'خطأ غير معروف'));btn.disabled=false;}
});
const qualificationForm=document.getElementById('qualificationForm');if(qualificationForm)qualificationForm.addEventListener('submit',async e=>{
 e.preventDefault();if(!isStaff()||!cloudMode){toast('خاصك تدخل بحساب إداري.');return;}
 const group_id=document.getElementById('qualifierGroup').value,first_team_id=document.getElementById('qualifierFirst').value,second_team_id=document.getElementById('qualifierSecond').value;
 if(!group_id||!first_team_id||!second_team_id){toast('اختار المجموعة والفريقين المتأهلين.');return;}
 if(first_team_id===second_team_id){toast('مايمكنش تختار نفس الفريق للمركزين.');return;}
 const g=data.groups.find(x=>String(x.id)===String(group_id));if(!data.teams.some(t=>String(t.id)===String(first_team_id)&&String(t.group_id)===String(group_id))||!data.teams.some(t=>String(t.id)===String(second_team_id)&&String(t.group_id)===String(group_id))){toast('اختار جوج فرق من نفس المجموعة.');return;}
 const payload={group_id,first_team_id,second_team_id,updated_by:currentUser.id,updated_at:new Date().toISOString()};
 const result=await sb.from('tournament_group_qualifiers').upsert(payload,{onConflict:'group_id'}).select('*').single();if(result.error){toast('تعذر حفظ المتأهلين: '+result.error.message+' — تأكد من تشغيل migration.');return;}
 const idx=data.qualifiers.findIndex(x=>String(x.group_id)===String(group_id));if(idx>=0)data.qualifiers[idx]=result.data;else data.qualifiers.push(result.data);try{localStorage.setItem('kotab-qualification-celebration',JSON.stringify({at:Date.now(),group_id,team_ids:[first_team_id,second_team_id]}));}catch(storageError){console.warn('تعذر حفظ إشارة حركة التأهل:',storageError);}renderStandings();fillQualificationForm();toast(`تم حفظ المتأهلين من ${g?.name||'المجموعة'}.`);
});
const adjustmentForm=document.getElementById('adjustmentForm');if(adjustmentForm)adjustmentForm.addEventListener('submit',async e=>{
 e.preventDefault();if(!isStaff()||!cloudMode){toast('خاصك تدخل بحساب إداري.');return;}
 const team_id=document.getElementById('adjustmentTeam').value,goals_deduction=Number(document.getElementById('deductGoals').value||0),points_deduction=Number(document.getElementById('deductPoints').value||0),reason=document.getElementById('adjustmentReason').value.trim();
 if(!team_id||(!goals_deduction&&!points_deduction)||!reason){toast('اختار الفريق، وحدد خصماً واحداً على الأقل، واكتب السبب.');return;}
 if(!Number.isInteger(goals_deduction)||goals_deduction<0||!Number.isInteger(points_deduction)||points_deduction<0){toast('الخصومات خاصها تكون أعداداً صحيحة موجبة أو صفراً.');return;}
 const payload={team_id,goals_deduction,points_deduction,reason,created_by:currentUser.id};const result=await sb.from('team_standing_adjustments').insert(payload).select('*').single();if(result.error){toast('تعذر تسجيل الخصم: '+result.error.message+' — تأكد من تشغيل migration.');return;}
 data.adjustments.unshift(result.data);renderStandings();e.target.reset();fillAdjustmentTeam();toast('تسجل الخصم وتحدث ترتيب المجموعة.');
});
const eventForm=document.getElementById('eventForm');if(eventForm)eventForm.addEventListener('submit',async e=>{e.preventDefault();if(!isStaff()||!cloudMode){toast('سجل الدخول بحساب إداري وتأكد من اتصال قاعدة البيانات.');return}const m=match(document.getElementById('eventMatch').value),type=document.getElementById('eventType').value,team_id=document.getElementById('eventTeam').value,player_id=document.getElementById('eventPlayer').value,addedRaw=document.getElementById('eventAddedTime').value,goal_method=document.getElementById('goalMethod').value,assist_player_id=document.getElementById('eventAssist').value||null,description=document.getElementById('eventDescription').value.trim()||null;if(!m||!team_id||!player_id){toast('اختار المباراة والفريق واللاعب.');return}if(!scheduledReached(m)||m.status!=='live'){toast('الأحداث متاحة فقط بعد موعد المباراة وبعد الضغط على بداية المباراة.');return}if(![m.home_team_id,m.away_team_id].some(id=>String(id)===String(team_id))){toast('الفريق المختار غير مشارك في هذه المباراة.');return}const borrowed=player_id==='borrowed',minute=liveMinute(m),added_time=addedRaw?Number(addedRaw):null,p=borrowed?null:player(player_id),assist=player(assist_player_id);if(!Number.isInteger(minute)||minute<1||minute>45){toast('المؤقت مازال ما وصلش للدقيقة الأولى أو المباراة سالات؛ تحقق من حالة المباراة.');return}if(added_time!==null&&(!Number.isInteger(added_time)||added_time<0||added_time>15)){toast('الوقت بدل الضائع خاصو يكون بين 0 و15.');return}let scoreTeam=team_id;if(type==='own_goal')scoreTeam=String(team_id)===String(m.home_team_id)?m.away_team_id:m.home_team_id;const payload={match_id:m.id,team_id,player_id:borrowed?null:player_id,player_name:borrowed?'اللاعب المعار':(p?.full_name||null),event_type:type,minute,added_time,description,goal_method:['goal','own_goal'].includes(type)?goal_method:null,assist_player_id:type==='goal'&&!borrowed?assist_player_id:null,assist_player_name:type==='goal'&&!borrowed?(assist?.full_name||null):null,created_by:currentUser.id};try{let eventResult=await sb.from('match_events').insert(payload).select('*').single();if(eventResult.error&&/Could not find the '([^']+)' column of 'match_events' in the schema cache/i.test(eventResult.error.message||'')){const missing=eventResult.error.message.match(/Could not find the '([^']+)' column/);const fallback={...payload};['assist_player_id','assist_player_name','goal_method'].forEach(k=>delete fallback[k]);if(missing)delete fallback[missing[1]];console.warn('إعادة محاولة حفظ الحدث بدون أعمدة الاختيارات الإضافية؛ العمود الناقص:',missing?.[1]);eventResult=await sb.from('match_events').insert(fallback).select('*').single();}if(eventResult.error)throw eventResult.error;const r=eventResult.data;data.events.push({...r,type:r.event_type});if(['goal','own_goal'].includes(type)){if(String(scoreTeam)===String(m.home_team_id))m.home_score=Number(m.home_score||0)+1;else m.away_score=Number(m.away_score||0)+1;if(m.status==='upcoming')m.status='live';if(minute)m.minute=minute;await insertOrUpdateMatch(m)}await loadCloud();renderAll();e.target.reset();const box=document.getElementById('goalOptions');if(box)box.hidden=false;toast('تم تسجيل الحدث وتحديث النتيجة.')}catch(err){console.error(err);toast('تعذر تسجيل الحدث: '+err.message)}});
const loginForm=document.getElementById('loginForm');if(loginForm)loginForm.addEventListener('submit',async e=>{e.preventDefault();if(!sb){toast('راجع إعدادات Supabase أولاً.');return}const email=document.getElementById('loginEmail').value.trim(),password=document.getElementById('loginPassword').value;const {error}=await sb.auth.signInWithPassword({email,password});if(error){toast('فشل تسجيل الدخول: '+error.message);return}await refreshAuth();await loadCloud();protectAdmin();renderAll();if(isStaff()&&location.pathname.split('/').pop()==='admin.html'){location.href='admin-events.html';return}toast(isStaff()?'تم تسجيل الدخول بنجاح.':'الحساب لا يملك صلاحية الإدارة.')});
const logoutBtn=document.getElementById('logoutBtn');if(logoutBtn)logoutBtn.addEventListener('click',async()=>{if(sb)await sb.auth.signOut();currentUser=null;currentRole=null;protectAdmin();toast('تم تسجيل الخروج.')});
document.querySelectorAll('.filter').forEach(b=>b.addEventListener('click',()=>{activeFilter=b.dataset.filter;matchDisplayLimit=8;document.querySelectorAll('.filter').forEach(x=>x.classList.toggle('active',x===b));renderMatches()}));
document.addEventListener('click',e=>{if(e.target?.id==='showMoreTeamMatches'){teamHistoryLimit+=8;renderTeamDetail();}});
const menuBtn=document.getElementById('menuBtn'),mainNav=document.getElementById('mainNav');if(menuBtn&&mainNav){menuBtn.addEventListener('click',()=>{const open=mainNav.classList.toggle('open');menuBtn.setAttribute('aria-expanded',String(open))});mainNav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{mainNav.classList.remove('open');menuBtn.setAttribute('aria-expanded','false')}))}
document.getElementById('lineupTeam')?.addEventListener('change',fillLineupPlayers);document.getElementById('lineupFormation')?.addEventListener('change',renderLineupPositionFields);
const lineupForm=document.getElementById('lineupForm');if(lineupForm)lineupForm.addEventListener('submit',async e=>{e.preventDefault();if(!isStaff()||!cloudMode){toast('خاصك تدخل بحساب إداري.');return;}const tid=document.getElementById('lineupTeam').value,formation=document.getElementById('lineupFormation').value,ids=Array.from({length:5},(_,i)=>document.getElementById('lineupPlayer'+i)?.value||'');if(!tid||ids.some(x=>!x)){toast('اختار الفريق و5 لاعبين للمراكز.');return;}if(new Set(ids).size!==5){toast('مايمكنش تختار نفس اللاعب أكثر من مرة.');return;}if(ids.some(id=>!data.players.some(p=>String(p.id)===String(id)&&String(p.team_id)===String(tid)))){toast('تأكد أن اللاعبين تابعين للفريق المختار.');return;}try{const del=await sb.from('team_lineups').delete().eq('team_id',tid);if(del.error)throw del.error;const rows=ids.map((id,i)=>({team_id:tid,player_id:id,position:(lineupPositions[formation]||lineupPositions['2-2-1'])[i],slot:i,formation,created_by:currentUser.id}));const ins=await sb.from('team_lineups').insert(rows);if(ins.error)throw ins.error;await loadCloud();renderAll();toast('تحفظات تشكيلة الفريق.');}catch(err){console.error(err);toast('تعذر حفظ التشكيلة: '+err.message);}});
(async function init(){if(supabaseReady){await loadCloud();await loadSheetPlayers();await refreshAuth();protectAdmin();renderAll();if(isStaff()&&location.pathname.split('/').pop()==='admin.html'){location.replace('admin-events.html');return;}/* Automatic realtime refresh disabled; use the manual refresh buttons. */}else{await loadSheetPlayers();renderAll();if(location.pathname.split('/').pop().startsWith('admin'))protectAdmin()}})();

function setupAdminAccordion(){
 const grids=[document.getElementById('eventAdminForms'),document.getElementById('registrationForms')].filter(Boolean);
 const rank=['eventForm','matchPhaseAdmin','addMatchForm','qualificationForm','qualifierCurrentList','adjustmentForm','lineupForm','eventLog','deleteAdminSection','adminEditSection'];
 grids.forEach(grid=>{
  const nodes=Array.from(grid.children).filter(n=>n.nodeType===1);
  nodes.sort((a,b)=>{
   const key=n=>n.id==='qualifierCurrentList'?'qualifierCurrentList':n.id||n.querySelector('[id]')?.id||'';
   const title=n=>n.querySelector('h2')?.textContent?.trim()||'';
   const ka=key(a),kb=key(b);
   const ia=rank.indexOf(ka),ib=rank.indexOf(kb);
   if(ia>=0||ib>=0)return (ia<0?99:ia)-(ib<0?99:ib);
   return title(a).localeCompare(title(b),'ar');
  });
  nodes.forEach(node=>{
   if(node.matches('details.admin-accordion'))return;
   const heading=node.querySelector('h2');
   if(!heading)return;
   const details=document.createElement('details');details.className='admin-accordion';
   const summary=document.createElement('summary');summary.className='admin-accordion-summary';
   const icon=document.createElement('span');icon.className='admin-accordion-chevron';icon.textContent='⌄';
   const label=document.createElement('span');label.className='admin-accordion-title';label.textContent=heading.textContent.trim();
   const hint=document.createElement('small');hint.textContent='اضغط لعرض المحتوى';
   summary.append(label,hint,icon);details.appendChild(summary);
   node.parentNode.insertBefore(details,node);details.appendChild(node);
   details.addEventListener('toggle',()=>{hint.textContent=details.open?'اضغط لإخفاء المحتوى':'اضغط لعرض المحتوى';icon.textContent=details.open?'⌃':'⌄';});
  });
 });
}
function editRows(kind){
 if(kind==='teams')return data.teams;
 if(kind==='players')return data.players.filter(p=>!p.sheet_imported&&!String(p.id).startsWith('sheet-'));
 if(kind==='matches')return data.matches;
 if(kind==='events')return data.events;
 if(kind==='lineups')return data.teams.filter(t=>data.lineups.some(x=>String(x.team_id)===String(t.id)));
 if(kind==='adjustments')return data.adjustments;
 if(kind==='qualifiers')return data.qualifiers;
 return [];
}
function editLabel(kind,row){
 if(kind==='teams')return row.name;
 if(kind==='players')return row.full_name+' · '+team(row.team_id).name;
 if(kind==='matches')return team(row.home_team_id).name+' ضد '+team(row.away_team_id).name+' · '+formatDate(row.scheduled_at);
 if(kind==='events'){const mm=match(row.match_id);return eventLabel(row)+' · '+(row.player_name||player(row.player_id)?.full_name||'لاعب')+' · '+(mm?team(mm.home_team_id).name+' ضد '+team(mm.away_team_id).name:'مباراة');}
 if(kind==='lineups'){const rows=data.lineups.filter(x=>String(x.team_id)===String(row.id)).sort((a,b)=>Number(a.slot)-Number(b.slot));return row.name+' · '+(rows[0]?.formation||'تشكيلة محفوظة');}
 if(kind==='adjustments')return team(row.team_id).name+' · '+(row.reason||'خصم');
 if(kind==='qualifiers')return (data.groups.find(g=>String(g.id)===String(row.group_id))?.name||'مجموعة')+' · '+team(row.first_team_id).name+' / '+team(row.second_team_id).name;
 return String(row.id);
}
function editSelect(id,label,items,value,labelFn){
 return '<label>'+label+'<select id="'+id+'"><option value="">اختار</option>'+items.map(x=>'<option value="'+esc(x.id)+'" '+(String(x.id)===String(value)?'selected':'')+'>'+esc(labelFn(x))+'</option>').join('')+'</select></label>';
}
function editInput(id,label,value,type='text',attrs=''){
 return '<label>'+label+'<input id="'+id+'" type="'+type+'" value="'+esc(value??'')+'" '+attrs+'></label>';
}
function fillAdminEditTargets(){
 const type=document.getElementById('adminEditType')?.value||'teams',target=document.getElementById('adminEditTarget');
 if(!target)return;
 const old=target.value,rows=editRows(type);
 target.innerHTML='<option value="">اختار العنصر</option>'+rows.map((r,i)=>'<option value="'+esc(r.id??r.group_id)+'">'+esc(editLabel(type,r))+'</option>').join('');
 if(rows.some(r=>String(r.id??r.group_id)===String(old)))target.value=old;
 renderAdminEditFields();
}
function renderAdminEditFields(){
 const kind=document.getElementById('adminEditType')?.value,row=editRows(kind).find(r=>String(r.id??r.group_id)===String(document.getElementById('adminEditTarget')?.value));
 const box=document.getElementById('adminEditFields'),save=document.getElementById('adminEditSave');
 if(!box||!save)return;
 save.disabled=!row;
 if(!row){box.innerHTML='<p class="field-hint">اختار العنصر لعرض المعلومات القابلة للتعديل.</p>';return;}
 const teams=data.teams,players=data.players.filter(p=>!p.sheet_imported),matches=data.matches,groups=data.groups;
 let html='';
 if(kind==='teams')html=editInput('edName','اسم الفريق',row.name,'text','required maxlength="60"')+editSelect('edGroup','المجموعة',groups,row.group_id,x=>x.name)+editInput('edShort','اختصار الفريق',row.short_name||'','text','maxlength="4"')+'<label>تغيير لوغو الفريق<input id="edTeamLogo" type="file" accept="image/*"></label>'+(row.logo_url?'<img class="upload-preview" src="'+esc(row.logo_url)+'" alt="لوغو الفريق الحالي">':'');
 if(kind==='players')html=editInput('edName','اسم اللاعب',row.full_name,'text','required maxlength="80"')+editSelect('edTeam','الفريق',teams,row.team_id,x=>x.name)+'<label>صفة اللاعب<select id="edCaptain"><option value="false">لاعب</option><option value="true" '+(row.is_captain?'selected':'')+'>قائد الفريق</option></select></label><label>حالة اللاعب<select id="edActive"><option value="true" '+(row.active!==false?'selected':'')+'>نشط</option><option value="false" '+(row.active===false?'selected':'')+'>غير نشط</option></select></label><label>تغيير صورة اللاعب<input id="edPlayerPhoto" type="file" accept="image/*"></label>'+(row.photo_url?'<img class="upload-preview" src="'+esc(row.photo_url)+'" alt="صورة اللاعب الحالية">':'');
 if(kind==='matches')html=editSelect('edHome','الفريق الأول',teams,row.home_team_id,x=>x.name)+editSelect('edAway','الفريق الثاني',teams,row.away_team_id,x=>x.name)+'<label>مرحلة المنافسة<select id="edStage"><option value="groups" '+(row.stage==='groups'?'selected':'')+'>دور المجموعات</option><option value="quarterfinal" '+(row.stage==='quarterfinal'?'selected':'')+'>ربع النهائي</option><option value="semifinal" '+(row.stage==='semifinal'?'selected':'')+'>نصف النهائي</option><option value="final" '+(row.stage==='final'?'selected':'')+'>النهائي</option></select></label>'+editInput('edDate','موعد المباراة',row.scheduled_at?new Date(row.scheduled_at).toISOString().slice(0,16):'','datetime-local','required')+editInput('edHomeScore','أهداف الفريق الأول',row.home_score??0,'number','min="0" step="1"')+editInput('edAwayScore','أهداف الفريق الثاني',row.away_score??0,'number','min="0" step="1"')+'<label>حالة المباراة<select id="edStatus">'+['upcoming','live','finished','postponed'].map(x=>'<option value="'+x+'" '+((row.status||'upcoming')===x?'selected':'')+'>'+({upcoming:'لم تبدأ',live:'مباشرة',finished:'منتهية',postponed:'مؤجلة'}[x])+'</option>').join('')+'</select></label>';
 if(kind==='events')html=editSelect('edMatch','المباراة',matches,row.match_id,x=>team(x.home_team_id).name+' ضد '+team(x.away_team_id).name)+editSelect('edTeam','الفريق المرتبط بالحدث',teams,row.team_id,x=>x.name)+'<label>نوع الحدث<select id="edEventType">'+['goal','own_goal','yellow','red','second_yellow','injury'].map(x=>'<option value="'+x+'" '+((row.type||row.event_type)===x?'selected':'')+'>'+({goal:'هدف',own_goal:'هدف عكسي',yellow:'بطاقة صفراء',red:'بطاقة حمراء',second_yellow:'بطاقتان صفراوان',injury:'إصابة'}[x])+'</option>').join('')+'</select></label>'+editSelect('edPlayer','اللاعب',players,row.player_id,x=>x.full_name)+editInput('edMinute','الدقيقة',row.minute??1,'number','min="1" max="45"')+editInput('edAdded','الوقت بدل الضائع',row.added_time??0,'number','min="0" max="15"')+editInput('edDescription','ملاحظة',row.description||'')+'<label>نوع الهدف<select id="edGoalMethod"><option value="normal">هدف عادي</option><option value="penalty" '+(row.goal_method==='penalty'?'selected':'')+'>ضربة جزاء</option><option value="free_kick" '+(row.goal_method==='free_kick'?'selected':'')+'>ركلة حرة</option></select></label>'+editSelect('edAssist','صاحب الأسيست',players,row.assist_player_id,x=>x.full_name);
 if(kind==='adjustments')html=editSelect('edTeam','الفريق',teams,row.team_id,x=>x.name)+editInput('edGoals','خصم الأهداف',row.goals_deduction||0,'number','min="0" step="1"')+editInput('edPoints','خصم النقاط',row.points_deduction||0,'number','min="0" step="1"')+editInput('edReason','سبب الخصم',row.reason||'','text','required');
 if(kind==='lineups'){const rows=data.lineups.filter(x=>String(x.team_id)===String(row.id)).sort((a,b)=>Number(a.slot)-Number(b.slot)),formation=rows[0]?.formation||'2-2-1';html='<div class="admin-edit-intro">اختار الخطة، ومن بعد عيّن لاعباً لكل مركز. تقدر تبدّل التشكيلة كاملة وتحفظها مرة وحدة.</div><label>الخطة التكتيكية<select id="edFormation">'+Object.keys(lineupPositions).map(x=>'<option value="'+x+'" '+(formation===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label><div id="edLineupPlayers" class="admin-edit-fields">'+(lineupPositions[formation]||lineupPositions['2-2-1']).map((position,i)=>'<label>'+esc(position)+'<select id="edLineupPlayer'+i+'"><option value="">اختار اللاعب</option>'+players.filter(p=>String(p.team_id)===String(row.id)&&p.active!==false&&p.id&&!String(p.id).startsWith('sheet-')).map(p=>'<option value="'+esc(p.id)+'" '+(String(rows[i]?.player_id||'')===String(p.id)?'selected':'')+'>'+esc(p.full_name)+'</option>').join('')+'</select></label>').join('')+'</div>';}
 if(kind==='qualifiers')html=editSelect('edFirst','المتأهل الأول',teams.filter(t=>String(t.group_id)===String(row.group_id)),row.first_team_id,x=>x.name)+editSelect('edSecond','المتأهل الثاني',teams.filter(t=>String(t.group_id)===String(row.group_id)),row.second_team_id,x=>x.name);
 box.innerHTML=html;
 if(kind==='lineups')document.getElementById('edFormation')?.addEventListener('change',()=>{const formation=document.getElementById('edFormation').value,old=Array.from({length:5},(_,i)=>document.getElementById('edLineupPlayer'+i)?.value||''),playersForTeam=data.players.filter(p=>String(p.team_id)===String(row.id)&&p.active!==false&&p.id&&!String(p.id).startsWith('sheet-'));document.getElementById('edLineupPlayers').innerHTML=(lineupPositions[formation]||lineupPositions['2-2-1']).map((position,i)=>'<label>'+esc(position)+'<select id="edLineupPlayer'+i+'"><option value="">اختار اللاعب</option>'+playersForTeam.map(p=>'<option value="'+esc(p.id)+'" '+(String(old[i]||'')===String(p.id)?'selected':'')+'>'+esc(p.full_name)+'</option>').join('')+'</select></label>').join('');});
}
async function saveAdminEdit(){
 if(!isStaff()||!cloudMode||!sb){toast('خاصك تدخل بحساب إداري والاتصال بقاعدة البيانات.');return;}
 const kind=document.getElementById('adminEditType')?.value,id=document.getElementById('adminEditTarget')?.value,row=editRows(kind).find(r=>String(r.id??r.group_id)===String(id));
 if(!row){toast('اختار العنصر المراد تعديله.');return;}
 const val=id=>document.getElementById(id)?.value;
 let table,patch={},pendingImage=null,imageFolder=null,previousImage=null;
 if(kind==='teams'){table='teams';patch={name:val('edName').trim(),group_id:val('edGroup'),short_name:val('edShort').trim()||val('edName').trim().slice(0,2)};pendingImage=document.getElementById('edTeamLogo')?.files?.[0]||null;imageFolder='teams';previousImage=row.logo_url;}
 if(kind==='players'){table='players';patch={full_name:val('edName').trim(),team_id:val('edTeam'),is_captain:val('edCaptain')==='true',active:val('edActive')==='true'};pendingImage=document.getElementById('edPlayerPhoto')?.files?.[0]||null;imageFolder='players';previousImage=row.photo_url;}
 if(kind==='matches'){if(val('edHome')===val('edAway')){toast('اختار فريقين مختلفين.');return;}table='matches';patch={home_team_id:val('edHome'),away_team_id:val('edAway'),group_id:val('edStage')==='groups'&&String(team(val('edHome')).group_id)===String(team(val('edAway')).group_id)?team(val('edHome')).group_id:null,stage:val('edStage'),scheduled_at:new Date(val('edDate')).toISOString(),home_score:Number(val('edHomeScore')),away_score:Number(val('edAwayScore')),status:val('edStatus')};}
 if(kind==='events'){table='match_events';const mm=match(val('edMatch'));if(!mm){toast('اختار المباراة.');return;}const p=player(val('edPlayer'));patch={match_id:val('edMatch'),team_id:val('edTeam'),player_id:val('edPlayer')||null,player_name:p?.full_name||row.player_name||null,event_type:val('edEventType'),minute:Number(val('edMinute')),added_time:Number(val('edAdded'))||null,description:val('edDescription').trim()||null,goal_method:['goal','own_goal'].includes(val('edEventType'))?val('edGoalMethod'):null,assist_player_id:val('edEventType')==='goal'?(val('edAssist')||null):null,assist_player_name:val('edEventType')==='goal'?(player(val('edAssist'))?.full_name||null):null};}
 if(kind==='adjustments'){table='team_standing_adjustments';patch={team_id:val('edTeam'),goals_deduction:Number(val('edGoals')),points_deduction:Number(val('edPoints')),reason:val('edReason').trim()};}

 try{
  const save=document.getElementById('adminEditSave');save.disabled=true;save.textContent='جاري الحفظ…';
  if(pendingImage){const uploaded=await uploadTournamentImage(pendingImage,imageFolder);patch[imageFolder==='teams'?'logo_url':'photo_url']=uploaded;}
  if(kind==='lineups'){
   const teamId=row.id,formation=val('edFormation'),ids=Array.from({length:5},(_,i)=>val('edLineupPlayer'+i)||'');
   if(ids.some(x=>!x))throw new Error('اختار لاعباً لكل مركز قبل الحفظ.');
   if(new Set(ids).size!==5)throw new Error('مايمكنش تختار نفس اللاعب أكثر من مرة.');
   if(ids.some(id=>!data.players.some(p=>String(p.id)===String(id)&&String(p.team_id)===String(teamId)&&p.active!==false)))throw new Error('تأكد أن اللاعبين تابعين للفريق المختار ونشطين.');
   const del=await sb.from('team_lineups').delete().eq('team_id',teamId);if(del.error)throw del.error;
   const rows=ids.map((playerId,i)=>({team_id:teamId,player_id:playerId,position:(lineupPositions[formation]||lineupPositions['2-2-1'])[i],slot:i,formation,created_by:currentUser.id}));
   const ins=await sb.from('team_lineups').insert(rows);if(ins.error)throw ins.error;
  }else if(kind==='qualifiers'){
   if(val('edFirst')===val('edSecond'))throw new Error('خاصك تختار فريقين مختلفين.');
   const result=await sb.from('tournament_group_qualifiers').upsert({group_id:row.group_id,first_team_id:val('edFirst'),second_team_id:val('edSecond'),updated_by:currentUser.id,updated_at:new Date().toISOString()},{onConflict:'group_id'}).select('*').single();
   if(result.error)throw result.error;
  }else{
   if(kind==='events'&&row.player_name==='اللاعب المعار'&&val('edPlayer'))patch.player_name=player(val('edPlayer'))?.full_name||null;
   const result=await sb.from(table).update(patch).eq('id',row.id);if(result.error)throw result.error;
   if(pendingImage&&previousImage)await cleanupTournamentImages([previousImage]);
   if(kind==='events'&&['goal','own_goal',row.type||row.event_type].some(t=>['goal','own_goal'].includes(t))){await recalculateMatchScore(row.match_id);if(val('edMatch')!==String(row.match_id))await recalculateMatchScore(val('edMatch'));}
  }
  await loadCloud();renderAll();fillAdminEditTargets();toast('تحفظات التعديلات وتحدثات البيانات.');
 }catch(err){console.error(err);toast('تعذر حفظ التعديلات: '+(err.message||'خطأ غير معروف'));}
 finally{const save=document.getElementById('adminEditSave');if(save){save.disabled=false;save.textContent='حفظ التعديلات';}}
}
document.getElementById('adminEditType')?.addEventListener('change',fillAdminEditTargets);
document.getElementById('adminEditTarget')?.addEventListener('change',renderAdminEditFields);
document.getElementById('adminEditSave')?.addEventListener('click',saveAdminEdit);

setupAdminAccordion();
fillAdminEditTargets();
const addMatchForm=document.getElementById('addMatchForm');if(addMatchForm)addMatchForm.addEventListener('submit',async e=>{e.preventDefault();if(!isStaff()||!cloudMode){toast('سجل الدخول بحساب إداري وتأكد من اتصال قاعدة البيانات.');return}const home=document.getElementById('matchHome').value,away=document.getElementById('matchAway').value,date=document.getElementById('matchDate').value,stage=document.getElementById('matchStage').value;if(!home||!away||home===away){toast('اختار فريقين مختلفين.');return}const h=team(home),a=team(away);try{const payload={home_team_id:home,away_team_id:away,group_id:stage==='groups'&&String(h.group_id)===String(a.group_id)?h.group_id:null,stage,scheduled_at:new Date(date).toISOString(),status:'upcoming',home_score:0,away_score:0};const {data:r,error}=await sb.from('matches').insert(payload).select('*').single();if(error)throw error;data.matches.push({id:r.id,...payload,minute:null});renderAll();e.target.reset();toast('تمت إضافة المباراة بنجاح.')}catch(err){console.error(err);const message=String(err?.message||'خطأ غير معروف');if(stage==='quarterfinal'&&/matches_stage_check|stage.*check constraint|violates check constraint/i.test(message)){toast('قاعدة البيانات مازال ما كتقبلش ربع النهائي. شغّل supabase_migration_quarterfinal_stage.sql في Supabase SQL Editor ثم عاود.');}else{toast('تعذر إضافة المباراة: '+message)}}});


setInterval(()=>{if(document.getElementById('matchDetail'))renderMatchDetail()},60000);

// Update visible match timers locally every second; no server polling.
setInterval(()=>{document.querySelectorAll('.live-timer').forEach(el=>{const card=el.closest('[data-live-match]');if(card){const mm=match(card.dataset.liveMatch);if(mm)el.innerHTML='● '+esc(displayTimer(mm))+' <small>'+esc(displayMinute(mm))+'′</small>';}});},1000);


// Manual refresh buttons: no background server polling.
document.getElementById('refreshMatches')?.addEventListener('click',async function(){
 const btn=this;btn.disabled=true;const old=btn.textContent;btn.textContent='جاري التحديث…';
 try{if(sb&&cloudMode)await loadCloud();renderMatches();renderMatchDetail();btn.textContent='تم تحديث النتائج';}
 catch(err){console.error(err);btn.textContent='فشل التحديث';}
 finally{setTimeout(()=>{btn.disabled=false;btn.textContent=old},1200)}
});
document.getElementById('refreshStandings')?.addEventListener('click',async function(){
 const btn=this;btn.disabled=true;const old=btn.textContent;btn.textContent='جاري التحديث…';
 try{if(sb&&cloudMode)await loadCloud();renderStandings();btn.textContent='تم تحديث الترتيب';}
 catch(err){console.error(err);btn.textContent='فشل التحديث';}
 finally{setTimeout(()=>{btn.disabled=false;btn.textContent=old},1200)}
});
