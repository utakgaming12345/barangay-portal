var LOGO="logo.png"
var $=function(s,r){return(r||document).querySelector(s)};
/* ---------- SERVER STORAGE (Python/Flask API) ---------- */
function api(m,u,b){var x=new XMLHttpRequest(),j={};x.open(m,u,false);x.setRequestHeader('Content-Type','application/json');
 var csrf=document.cookie.match(/(?:^|;\s*)csrf_access_token=([^;]+)/);
 if(csrf)x.setRequestHeader('X-CSRF-TOKEN',decodeURIComponent(csrf[1]));
 try{x.send(b===undefined?null:JSON.stringify(b))}catch(e){return{ok:false,error:'Cannot reach the server.'}}
 try{j=JSON.parse(x.responseText)}catch(e){}
 j.ok=x.status>=200&&x.status<300;if(!j.ok&&!j.error)j.error='Server error ('+x.status+').';return j}
var _st=api('GET','/api/state'),CACHE=(_st.data||{});CACHE.brgy4_session=_st.me||null;
function clone(v){return v==null?v:JSON.parse(JSON.stringify(v))}
function ld(k,d){var v=CACHE[k];return v==null?d:clone(v)}
function approvalBody(value){var body={value:value};if(S.approvalGrant){body.approval_grant=S.approvalGrant;S.approvalGrant=null}return body}
function sv(k,v){var r=api('PUT','/api/kv/'+encodeURIComponent(k),approvalBody(v));
 if(!r.ok){toast(r.error);return false}
 CACHE[k]=clone('value' in r?r.value:v);return true}
var KV={
 get:function(k){var v=CACHE[k];
  if(v===undefined&&/^verification_id_image_/.test(k)){var r=api('GET','/api/kv/'+encodeURIComponent(k));v=r.ok&&r.value?r.value:'';CACHE[k]=v}
  return v==null||v===''?null:String(v)},
 set:function(k,v){var r=api('PUT','/api/kv/'+encodeURIComponent(k),approvalBody(v));if(!r.ok)throw new Error(r.error);CACHE[k]=v},
 del:function(k){api('DELETE','/api/kv/'+encodeURIComponent(k));delete CACHE[k]}};
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function toast(m){var t=document.createElement('div');t.className='toast';t.textContent=m;document.body.appendChild(t);setTimeout(function(){t.remove()},2400)}
try{
 var savedTheme=localStorage.getItem('brgy4_theme');
 if(savedTheme==='light'||savedTheme==='dark')document.documentElement.dataset.theme=savedTheme;
}catch(e){toast('Could not load the saved theme preference.')}
function activeTheme(){
 var theme=document.documentElement.dataset.theme;
 if(theme==='light'||theme==='dark')return theme;
 return window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
}
function setTheme(theme){
 document.documentElement.dataset.theme=theme;
 try{localStorage.setItem('brgy4_theme',theme)}catch(e){toast('Theme changed, but the preference could not be saved.')}
 var toggle=$('[data-theme-toggle]');
 if(toggle){var isDark=theme==='dark';toggle.classList.toggle('is-active',isDark);toggle.setAttribute('aria-checked',String(isDark))}
}
var PAGE_FILES={login:'login.html',dashboard:'dashboard.html',residents:'residents.html',officials:'officials.html',requests:'online-requests.html',verify:'verify-accounts.html','user-dashboard':'user-dashboard.html',request:'request-certificate.html',account:'my-account.html'};
var S={user:ld('brgy4_session',null),route:document.documentElement.dataset.page||'login',tab:'login',q:'',err:'',approvalGrant:null};
var TODAY=new Date().toISOString().slice(0,10);
function seed(){
 if(!ld('brgy4_residents',null))sv('brgy4_residents',[
  {id:1,firstName:'Maria',middleName:'Santos',lastName:'Reyes',suffix:'None',gender:'Female',civil:'Married',purok:'Nueva Street',contact:'0917 555 0101',date:'2026/01/12'},
  {id:2,firstName:'Juan',middleName:'Martinez',lastName:'Dela Cruz',suffix:'Jr.',gender:'Male',civil:'Single',purok:'Taft Street',contact:'0918 555 0102',date:'2026/02/03'},
  {id:3,firstName:'Grace',middleName:'Lopez',lastName:'Gomez',suffix:'None',gender:'Female',civil:'Single',purok:'Colon Street',contact:'0919 555 0103',date:'2026/03/21'},
  {id:4,firstName:'Pedro',middleName:'Cruz',lastName:'Tan',suffix:'Sr.',gender:'Male',civil:'Widowed',purok:'Rizal Avenue',contact:'0920 555 0104',date:'2026/04/09'}]);
 if(!ld('barangay_officials_roster',null))sv('barangay_officials_roster',[
  {id:1,name:'Caasi, Reynaldo M.',position:'Punong Barangay',committee:'General Administration',status:'Active',start:'2023/11/01'},
  {id:2,name:'Abad, Liza T.',position:'Barangay Kagawad',committee:'Health and Sanitation',status:'Active',start:'2023/11/01'},
  {id:3,name:'Lim, Roberto C.',position:'Barangay Secretary',committee:'Records',status:'Active',start:'2023/11/01'}]);
}
seed();
function R(){return ld('brgy4_residents',[])}
function reqs(){return ld('brgy4_requests',[])}
function accts(){return ld('brgy4_user_accounts',[])}
function vstat(u){return KV.get('account_verification_status_'+u)||'Unverified'}
function fullName(r){return r.firstName+(r.middleName?' '+r.middleName:'')+' '+r.lastName+(r.suffix&&r.suffix!=='None'?' '+r.suffix:'')}

/* ---------- AUTH ---------- */
function authView(){
 var su=S.tab==='signup';
 return '<div class="auth"><section class="hero"><div class="hero-brand"><img src="'+LOGO+'" alt="Pambujan seal"><span class="brand-divider" aria-hidden="true"></span><div class="hero-heading"><h1>Brgy. 4 <span>Poblacion</span></h1><p class="hero-location">Pambujan, Northern Samar</p><p class="hero-tagline">Service <i>•</i> Transparency <i>•</i> Progress</p></div></div><div class="hero-info"><p>Pambujan, Northern Samar. Request barangay certificates and keep resident records in one place.</p><ul><li><span aria-hidden="true">▤</span>Request clearances and certificates online</li><li><span aria-hidden="true">✓</span>Verified accounts for residents</li><li><span aria-hidden="true">▥</span>Records managed by barangay officials</li></ul></div></section>'+
 '<section class="formside"><form class="fcard'+(su?' signup-card':'')+'" id="af" novalidate><div class="auth-mark" aria-hidden="true"><svg viewBox="0 0 48 48"><path d="M17 23a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm14-1a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM4 37v-3c0-5 5-9 12-9s12 4 12 9v3H4Zm23-11c1.3-.6 2.8-1 4.5-1 6.4 0 11.5 3.8 11.5 8.5V37H31v-3c0-3.3-1.5-6.1-4-8Z"/></svg></div><h2>'+(su?'Create your account':'Welcome back')+'</h2><p class="sub">'+(su?'Your name must already be in the Residents registry.':'Sign in to continue.')+'</p>'+
 (S.err?'<div class="err" role="alert">'+esc(S.err)+'</div>':'')+
 (su?'<div class="row"><div class="f"><label for="fn">First name</label><div class="input-wrap"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9a8 8 0 0 1 16 0H4Z"/></svg><input id="fn" placeholder="Enter your first name" autocomplete="given-name" required></div></div><div class="f"><label for="ln">Last name</label><div class="input-wrap"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9a8 8 0 0 1 16 0H4Z"/></svg><input id="ln" placeholder="Enter your last name" autocomplete="family-name" required></div></div></div>':'')+
 '<div class="f"><label for="un">Username</label><div class="input-wrap"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9a8 8 0 0 1 16 0H4Z"/></svg><input id="un" placeholder="Enter your username..." autocomplete="username" required></div></div>'+
 '<div class="f"><label for="pw">Password</label><div class="input-wrap"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M17 9h-1V7a4 4 0 0 0-8 0v2H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2ZM10 7a2 2 0 0 1 4 0v2h-4V7Zm2 11a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z"/></svg><input id="pw" type="password" placeholder="Enter your password..." autocomplete="'+(su?'new-password':'current-password')+'" required></div></div>'+
 (su?'<div class="f"><label for="pw2">Confirm password</label><div class="input-wrap"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M17 9h-1V7a4 4 0 0 0-8 0v2H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2ZM10 7a2 2 0 0 1 4 0v2h-4V7Z"/></svg><input id="pw2" type="password" placeholder="Confirm your password" autocomplete="new-password" required></div></div>':'')+
 '<button class="btn full">'+(su?'Create account':'<span aria-hidden="true">↪</span> Sign In')+'</button><p class="alt"><span>'+(su?'Already have an account?':'No account yet?')+'</span><button type="button" class="link" id="sw">'+(su?'Sign in':'Create an account')+'</button></p></form></section></div>';
}
function authBind(){
 var pw=$('#pw'),sl=document.createElement('label');sl.className='show-password';sl.innerHTML='<input type="checkbox"> <span>Show password</span>';pw.parentNode.parentNode.appendChild(sl);
 sl.firstChild.onchange=function(){pw.type=this.checked?'text':'password';var p2=$('#pw2');if(p2)p2.type=pw.type};
 $('#sw').onclick=function(){S.tab=S.tab==='signup'?'login':'signup';S.err='';render()};
 $('#af').onsubmit=function(e){e.preventDefault();var u=$('#un').value.trim(),p=$('#pw').value;
  if(S.tab==='login'){
   var res=api('POST','/api/login',{username:u,password:p});
   if(!res.ok){S.err=res.error;return render()}
   S.user=res.user;S.route=S.user.role==='admin'?'dashboard':'user-dashboard';S.err='';window.location.href=PAGE_FILES[S.route];return}
  var f=$('#fn').value.trim(),l=$('#ln').value.trim();
  if(!f||!l||!u||!p)return fail('Fill in every field.');
  if(p!==$('#pw2').value)return fail('Passwords do not match.');
  var res=api('POST','/api/signup',{first:f,last:l,username:u,password:p});
  if(!res.ok)return fail(res.error);
  S.tab='login';S.err='';render();toast('Account created. You can sign in now.');
 };
 function fail(m){S.err=m;render()}
}

/* ---------- SHELL ---------- */
var NAVS={admin:[['dashboard','Dashboard'],['residents','Residents'],['officials','Officials'],['requests','Online requests'],['verify','Verify accounts']],resident:[['user-dashboard','My dashboard'],['request','Request a certificate'],['account','My account']]};
function shell(){
 var nv=NAVS[S.user.role],pendR=reqs().filter(function(r){return r.status==='Request'}).length,pendV=accts().filter(function(a){return vstat(a.username)==='Pending'}).length;
 var h='<div class="shell"><aside><div class="brand"><img src="'+LOGO+'" alt=""><div><b>Brgy. 4 Poblacion</b><small>Pambujan, Northern Samar</small></div></div>';
 nv.forEach(function(n){var c=n[0]==='requests'?pendR:n[0]==='verify'?pendV:n[0]==='user-announcements'?unreadAnn():0;h+='<a class="nav'+(S.route===n[0]?' on':'')+'" href="'+PAGE_FILES[n[0]]+'" data-r="'+n[0]+'">'+n[1]+(c?'<span class="n">'+c+'</span>':'')+'</a>'});
 var theme=activeTheme(),isDark=theme==='dark';
 h+='<div class="sp"></div><div class="theme-switch"><span>Dark mode</span><button type="button" class="theme-toggle'+(isDark?' is-active':'')+'" data-theme-toggle role="switch" aria-label="Dark mode" aria-checked="'+isDark+'"><span class="theme-track"><span class="theme-thumb"></span></span></button></div>'+
 '<div style="padding:8px 12px;font-size:.85rem;color:#a9a595">Signed in as<br><b style="color:#fff">'+esc(S.user.name)+'</b></div><button class="nav" id="lo">Sign out</button></aside><main id="mn"></main></div>';
 return h;
}
function head(t,sub,btn){return '<div class="top"><div><h1>'+t+'</h1><p>'+sub+'</p></div>'+(btn||'')+'</div>'}
var V={};
V.dashboard=function(){
 var rs=R(),rq=reqs(),streetCounts={};rs.forEach(function(r){streetCounts[r.purok]=(streetCounts[r.purok]||0)+1});
 var mx=Math.max.apply(null,Object.keys(streetCounts).map(function(k){return streetCounts[k]}).concat(1));
 var h=head('Dashboard','Overview of Barangay 4 Poblacion.')+'<div class="stats">'+
 '<div class="card stat"><b>'+rs.length+'</b><span>Registered residents</span></div>'+
 '<div class="card stat r"><b>'+rq.filter(function(r){return r.status==='Request'}).length+'</b><span>Requests to review</span></div>'+
 '<div class="card stat g"><b>'+accts().filter(function(a){return vstat(a.username)==='Verified'}).length+'</b><span>Verified accounts</span></div>'+
 '<div class="card stat"><b>'+ld('barangay_officials_roster',[]).filter(function(o){return o.status==='Active'}).length+'</b><span>Active officials</span></div></div>'+
 '<div class="grid2"><div class="card pad"><h3>Residents by street</h3>';
 ['Nueva Street','Taft Street','Colon Street','Rizal Avenue','San Juan Street'].forEach(function(k){var n=streetCounts[k]||0;h+='<div class="bar"><span>'+k+'</span><div><i style="width:'+(n/mx*100)+'%"></i></div><b>'+n+'</b></div>'});
 h+='</div><div class="card pad"><h3>Latest requests</h3>';
 var l=rq.slice(-4).reverse();h+=l.length?l.map(function(r){return '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid var(--bd)"><span>'+esc(r.name)+'<br><small style="color:var(--mut)">'+esc(r.type)+'</small></span><div class="act">'+pill(r.status)+'<button type="button" class="btn red sm" data-request-del="'+esc(r.id)+'" aria-label="Delete request for '+esc(r.name)+'">Delete</button></div></div>'}).join(''):'<p class="empty">No requests yet.</p>';
 return h+'</div></div>';
};
V['user-dashboard']=function(){
 var mine=reqs().filter(function(r){return r.user===S.user.username}).reverse(),status=vstat(S.user.username),pending=mine.filter(function(r){return r.status==='Request'}).length,released=mine.filter(function(r){return r.status==='Completed'}).length;
 var rows=mine.slice(0,5).map(function(r){return '<tr><td>'+esc(r.date)+'</td><td>'+esc(r.type)+'</td><td>'+pill(r.status)+'</td></tr>'}).join('');
 return head('My dashboard','Welcome, '+esc(S.user.name)+'.')+
 '<div class="stats"><div class="card stat"><b>'+mine.length+'</b><span>My requests</span></div><div class="card stat r"><b>'+pending+'</b><span>Awaiting review</span></div><div class="card stat g"><b>'+released+'</b><span>Certificates released</span></div><div class="card stat"><b style="font-size:1.35rem">'+esc(status)+'</b><span>Account verification</span></div></div>'+
 '<div class="grid2"><div class="card pad"><h3>Quick actions</h3><p style="color:var(--mut);margin-bottom:14px">'+(status==='Verified'?'Your account is verified and ready to submit certificate requests.':'Verify your account before submitting certificate requests.')+'</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-r="request">Request a certificate</button><button class="btn ghost" data-r="account">My account</button></div></div>'+
 '<div class="card"><div class="pad" style="padding-bottom:0"><h3>Recent requests</h3></div>'+tbl(['Date','Certificate','Status'],rows,'You haven’t requested anything yet.')+'</div></div>';
};
function pill(s){var c=s==='Approved'||s==='Completed'||s==='Verified'||s==='Active'?'ok':s==='Disapproved'||s==='Rejected'||s==='Inactive'?'bad':'';return '<span class="pill '+c+'">'+esc(s==='Request'?'Pending':s)+'</span>'}
function tbl(cols,rows,empty){return '<div class="tw"><table><thead><tr>'+cols.map(function(c){return '<th>'+c+'</th>'}).join('')+'</tr></thead><tbody>'+(rows||'<tr><td colspan="'+cols.length+'"><div class="empty">'+empty+'</div></td></tr>')+'</tbody></table></div>'}
function srch(ph){return '<div class="tools"><input id="q" placeholder="'+ph+'" value="'+esc(S.q)+'" aria-label="Search"></div>'}
V.residents=function(){
 var q=S.q.toLowerCase(),rows=R().filter(function(r){return (fullName(r)+r.purok).toLowerCase().indexOf(q)>-1}).map(function(r){
  return '<tr><td><b>'+esc(fullName(r))+'</b></td><td>'+esc(r.gender)+'</td><td>'+esc(r.civil)+'</td><td>'+esc(r.purok)+'</td><td>'+esc(r.contact)+'</td><td><div class="act"><button class="btn ghost sm" data-ed="'+r.id+'">Edit</button><button class="btn ghost sm" data-del="'+r.id+'">Delete</button></div></td></tr>'}).join('');
 return head('Residents','Official registry. Residents must be listed here before they can sign up.','<button class="btn" id="add">Add resident</button>')+'<div class="card">'+srch('Search by name or street')+tbl(['Name','Gender','Civil status','Street','Contact',''],rows,'No residents match your search.')+'</div>';
};
V.officials=function(){
 var q=S.q.toLowerCase(),rows=ld('barangay_officials_roster',[]).filter(function(o){return (o.name+o.position).toLowerCase().indexOf(q)>-1}).map(function(o){
  return '<tr><td><b>'+esc(o.name)+'</b></td><td>'+esc(o.position)+'</td><td>'+esc(o.committee)+'</td><td>'+esc(o.start)+'</td><td>'+pill(o.status)+'</td><td><div class="act"><button class="btn ghost sm" data-ed="'+o.id+'">Edit</button><button class="btn red sm" data-del="'+o.id+'">Delete</button></div></td></tr>'}).join('');
 return head('Barangay officials','Current and past officials.','<button class="btn" id="add">Add official</button>')+'<div class="card">'+srch('Search officials')+tbl(['Full name','Position','Committee','Term start','Status','Actions'],rows,'No officials found.')+'</div>';
};
V.requests=function(){
 var q=S.q.toLowerCase(),rows=reqs().slice().reverse().filter(function(r){return (r.name+r.type).toLowerCase().indexOf(q)>-1}).map(function(r){
  return '<tr><td>'+esc(r.date)+'</td><td><b>'+esc(r.name)+'</b></td><td>'+esc(r.type)+'</td><td>'+esc(r.purpose)+'</td><td>'+r.qty+'</td><td><select data-st="'+r.id+'" aria-label="Status">'+['Request','Approved','Completed','Disapproved'].map(function(s){return '<option'+(s===r.status?' selected':'')+'>'+s+'</option>'}).join('')+'</select></td><td><button class="btn ghost sm" data-pr="'+r.id+'">Print</button></td></tr>'}).join('');
 return head('Online requests','Certificate requests submitted by residents.')+'<div class="card">'+srch('Search by name or certificate')+tbl(['Date','Name','Certificate','Purpose','Qty','Status',''],rows,'No requests yet.')+'</div>';
};
V.verify=function(){
 var q=S.q.toLowerCase(),rows=accts().filter(function(a){return a.displayName.toLowerCase().indexOf(q)>-1}).map(function(a){
  var s=vstat(a.username);return '<tr><td><b>'+esc(a.displayName)+'</b><br><small style="color:var(--mut)">@'+esc(a.username)+'</small></td><td>'+pill(s)+'</td><td><div class="act"><button class="btn ghost sm" data-rv="'+esc(a.username)+'"'+(s==='Unverified'?' disabled':'')+'>Review ID</button><button type="button" class="btn red sm" data-account-del="'+esc(a.username)+'">Delete</button></div></td></tr>'}).join('');
 return head('Verify accounts','Check each resident’s uploaded ID against the registry.')+'<div class="card">'+srch('Search accounts')+tbl(['Resident','Status','Actions'],rows,'No resident accounts yet.')+'</div>';
};
V.request=function(){
 var mine=reqs().filter(function(r){return r.user===S.user.username}).reverse(),v=vstat(S.user.username);
 var rows=mine.map(function(r){return '<tr><td>'+esc(r.date)+'</td><td>'+esc(r.type)+'</td><td>'+esc(r.purpose)+'</td><td>'+r.qty+'</td><td>'+pill(r.status)+'</td></tr>'}).join('');
 return head('Request a certificate','Hello, '+esc(S.user.name)+'.')+(v!=='Verified'?'<div class="card pad" style="margin-bottom:14px;border-left:5px solid var(--y)">Your account is <b>'+v.toLowerCase()+'</b>. Upload a valid ID under <button class="link" data-r="account">My account</button> to submit requests.</div>':'')+
 '<div class="grid2"><form class="card pad" id="rf"><h3>New request</h3><div class="f"><label for="t">Certificate</label><select id="t"><option>Barangay Clearance</option><option>Certificate of Residency</option><option>Certificate of Indigency</option><option>Business Clearance</option></select></div><div class="f"><label for="p">Purpose</label><input id="p" placeholder="e.g. Scholarship requirements" required></div><div class="f"><label for="qn">Copies</label><input id="qn" type="number" min="1" max="10" value="1"></div><button class="btn full"'+(v!=='Verified'?' disabled':'')+'>Submit request</button></form>'+
 '<div class="card"><div class="pad" style="padding-bottom:0"><h3>My requests</h3></div>'+tbl(['Date','Certificate','Purpose','Qty','Status'],rows,'You haven’t requested anything yet.')+'</div></div>';
};
V.account=function(){
 var u=S.user.username,v=vstat(u),img=KV.get('verification_id_image_'+u);
 return head('My account','Verify your identity to request certificates.')+'<div class="card vbox"><div><h3 style="margin-bottom:6px">'+esc(S.user.name)+'</h3><p style="margin-bottom:14px">'+pill(v)+'</p>'+
 '<p style="color:var(--mut);margin-bottom:14px">Upload a clear photo of a valid ID, such as the PhilSys National ID. The barangay office checks it against the registry.</p>'+
 '<label for="idf">ID photo</label><input type="file" id="idf" accept="image/*"><div class="mf" style="justify-content:flex-start;margin-top:14px"><button class="btn" id="up">'+(v==='Unverified'||v==='Rejected'?'Submit for verification':'Replace photo')+'</button></div></div>'+
 '<div>'+(img?'<img src="'+img+'" alt="Uploaded ID">':'<div class="empty card">No ID uploaded yet.</div>')+'</div></div>';
};

/* ---------- REQUESTS (improved) ---------- */
function mkRef(a){return 'BR4-'+TODAY.slice(0,4)+'-'+String(a.length+1).padStart(4,'0')}
var TYPES=[['Barangay Clearance','For employment, IDs and general use','₱50'],['Certificate of Residency','Proof that you live in the barangay','₱30'],['Certificate of Indigency','For aid, scholarships and medical help','Free'],['Business Clearance','To open or renew a small business','₱200']];
var VMSG={Unverified:'Verify your account first. Upload a valid ID under <button class="link" data-r="account">My account</button>.',Pending:'Your ID is being reviewed by the barangay office. You can request once it is verified.',Rejected:'Your ID was rejected. Upload a clearer photo under <button class="link" data-r="account">My account</button>.'};
V.request=function(){
 var mine=reqs().filter(function(r){return r.user===S.user.username}).reverse(),v=vstat(S.user.username),ok=v==='Verified';
 var h=head('Request a certificate','Hello, '+esc(S.user.name)+'. Submit a request and track it here.');
 if(!ok)h+='<div class="card pad" style="margin-bottom:14px;border-left:5px solid var(--y)">'+VMSG[v]+'</div>';
 h+='<div class="grid2"><form class="card pad" id="rf"><h3>New request</h3><input type="hidden" id="t" value="'+TYPES[0][0]+'"><div class="tcs">'+TYPES.map(function(t,i){return '<label class="tc"><input type="radio" name="ct" value="'+t[0]+'"'+(i?'':' checked')+'><span><b>'+t[0]+'</b><small>'+t[1]+'</small></span><em>'+t[2]+'</em></label>'}).join('')+'</div>'+
 '<div class="sample-hint"><span>See a sample of the finished clearance.</span><button type="button" class="btn ghost sm" data-sample-preview>Preview sample</button></div>'+
 '<div class="f"><label for="p">Purpose</label><input id="p" placeholder="e.g. Scholarship requirements" required></div><div class="f"><label for="qn">Copies</label><input id="qn" type="number" min="1" max="10" value="1"></div><button class="btn full"'+(ok?'':' disabled')+'>Submit request</button><p style="color:var(--mut);font-size:.84rem;margin-top:10px">Pay the fee at the barangay hall when you pick up your certificate.</p></form>'+
 '<div class="card"><div class="pad" style="padding-bottom:6px"><h3>My requests</h3></div>';
 h+=mine.length?mine.map(function(r){var ix={Request:1,Approved:2,Completed:3,Disapproved:1}[r.status]||1,d=r.status==='Disapproved';
  return '<div class="rq"><div class="h"><div><b>'+esc(r.type)+'</b> &times;'+r.qty+'<br><small>'+esc(r.ref||'No reference')+'</small><br><small>'+esc(r.date)+', '+esc(r.purpose)+'</small></div>'+pill(r.status)+'</div><div class="steps">'+[0,1,2].map(function(i){return '<i class="'+(d?(i===0?'on':i===1?'no':''):(i<ix?'on':''))+'"></i>'}).join('')+'</div><div class="stl"><span>Submitted</span><span>'+(d?'Disapproved':'Approved')+'</span><span>Released</span></div>'+(d&&r.note?'<div class="note">Reason: '+esc(r.note)+'</div>':'')+(r.status==='Completed'?'<p style="margin-top:10px">'+dcBtn(r.id)+'</p>':'')+(r.status==='Request'?'<p style="margin-top:10px"><button class="btn ghost sm" data-cancel="'+r.id+'">Cancel request</button></p>':'')+'</div>'}).join(''):'<div class="empty">You haven’t requested anything yet.</div>';
 return h+'</div></div>';
};
V.requests=function(){
 var f=S.f||'All',all=reqs(),q=S.q.toLowerCase(),L={All:'All',Request:'Pending',Approved:'Approved',Completed:'Released',Disapproved:'Disapproved'};
 var tabs='<div class="tabs">'+Object.keys(L).map(function(k){var n=k==='All'?all.length:all.filter(function(r){return r.status===k}).length;return '<button data-f="'+k+'" class="'+(f===k?'on':'')+'">'+L[k]+'<span>'+n+'</span></button>'}).join('')+'</div>';
 var rows=all.slice().reverse().filter(function(r){return (f==='All'||r.status===f)&&(r.name+r.type+(r.ref||'')+r.purpose).toLowerCase().indexOf(q)>-1}).map(function(r){
  var b={Request:'<button class="btn ok sm" data-act="'+r.id+':Approved">Approve</button><button class="btn ghost sm" data-act="'+r.id+':Disapproved">Disapprove</button>',Approved:'<button class="btn ok sm" data-act="'+r.id+':Completed">Mark released</button><button class="btn ghost sm" data-pr="'+r.id+'">Print</button>'+dcBtn(r.id)+'',Completed:'<button class="btn ghost sm" data-pr="'+r.id+'">Print</button>'+dcBtn(r.id)+'',Disapproved:''}[r.status]||'';
  return '<tr><td>'+esc(r.ref||'-')+'</td><td>'+esc(r.date)+'</td><td><b>'+esc(r.name)+'</b></td><td>'+esc(r.type)+'</td><td>'+esc(r.purpose)+(r.note?'<br><small style="color:var(--r)">'+esc(r.note)+'</small>':'')+'</td><td>'+r.qty+'</td><td>'+pill(r.status)+'</td><td><div class="act">'+b+'</div></td></tr>'}).join('');
 return head('Online requests','Review requests, approve them, then print and release the certificate.')+'<div class="card">'+tabs+srch('Search name, certificate or reference')+tbl(['Ref','Date','Name','Certificate','Purpose','Qty','Status',''],rows,'No requests in this view.')+'</div>';
};
function setSt(id,st,note){var a=reqs(),r=a.find(function(x){return x.id==id});if(!r)return false;r.status=st;if(note!=null)r.note=note;if(!sv('brgy4_requests',a))return false;toast('Request marked '+(st==='Completed'?'released':st.toLowerCase())+'.');return true}
function reqBind(){
 document.querySelectorAll('[data-f]').forEach(function(b){b.onclick=function(){S.f=b.dataset.f;mainRender()}});
 document.querySelectorAll('input[name=ct]').forEach(function(i){i.onchange=function(){$('#t').value=i.value}});
 document.querySelectorAll('[data-act]').forEach(function(b){b.onclick=function(){var p=b.dataset.act.split(':');
  if(p[1]==='Disapproved')return modal('Disapprove request',[{k:'note',l:'Reason (shown to the resident)',p:'e.g. Name on ID does not match',r:1}],{},function(o){setSt(p[0],'Disapproved',o.note)});
  if(p[1]==='Approved'){var rq=reqs().find(function(x){return x.id==p[0]});return otpGate('Approve certificate request',rq?rq.type+' – '+rq.name+' ('+(rq.ref||'no ref')+')':'Request',function(){if(setSt(p[0],'Approved'))render()},{kind:'request',target:String(p[0])})}
  setSt(p[0],p[1]);render()}});
 document.querySelectorAll('[data-cancel]').forEach(function(b){b.onclick=function(){ask('Cancel this request? It will be removed.',function(){sv('brgy4_requests',reqs().filter(function(x){return x.id!=b.dataset.cancel}));toast('Request cancelled.');render()},'Cancel request')}});
}
/* ---------- ACTIONS ---------- */
function modal(title,fields,vals,onSave){
 var m=document.createElement('div');m.className='modal';
 m.innerHTML='<form class="mbox"><h3>'+title+'</h3>'+fields.map(function(f){
  var v=vals[f.k]||f.d||'';var inp=f.o?'<select id="m_'+f.k+'">'+f.o.map(function(o){return '<option'+(o===v?' selected':'')+'>'+o+'</option>'}).join('')+'</select>':'<input id="m_'+f.k+'" value="'+esc(v)+'" placeholder="'+(f.p||'')+'"'+(f.r?' required':'')+'>';
  return '<div class="f"><label for="m_'+f.k+'">'+f.l+'</label>'+inp+'</div>'}).join('')+'<div class="mf"><button type="button" class="btn ghost" id="mc">Cancel</button><button class="btn">Save</button></div></form>';
 document.body.appendChild(m);$('#m_'+fields[0].k).focus();
 $('#mc',m).onclick=function(){m.remove()};
 $('form',m).onsubmit=function(e){e.preventDefault();var o={};fields.forEach(function(f){o[f.k]=$('#m_'+f.k,m).value.trim()});onSave(o);m.remove();render()};
}
var RF=[{k:'firstName',l:'First name',r:1},{k:'middleName',l:'Middle name'},{k:'lastName',l:'Last name',r:1},{k:'suffix',l:'Suffix',o:['None','Jr.','Sr.','III']},{k:'gender',l:'Gender',o:['Female','Male']},{k:'civil',l:'Civil status',o:['Single','Married','Separated','Widowed']},{k:'purok',l:'Street',o:['Nueva Street','Taft Street','Colon Street','Rizal Avenue','San Juan Street']},{k:'contact',l:'Contact number',p:'09XX XXX XXXX'}];
var OF=[{k:'name',l:'Full name',p:'Surname, First M.',r:1},{k:'position',l:'Position',p:'e.g. Barangay Kagawad',r:1},{k:'committee',l:'Committee'},{k:'start',l:'Term start',p:'YYYY/MM/DD'},{k:'status',l:'Status',o:['Active','Inactive']}];
function crud(key,fields,label){
 var add=$('#add');if(add)add.onclick=function(){modal('Add '+label,fields,{},function(o){var a=ld(key,[]);o.id=Date.now();if(key==='brgy4_residents')o.date=TODAY.replace(/-/g,'/');a.push(o);if(!sv(key,a))return;toast('Saved.')})};
 document.querySelectorAll('[data-ed]').forEach(function(b){b.onclick=function(){var a=ld(key,[]),i=a.findIndex(function(x){return x.id==b.dataset.ed});if(i<0)return toast('This '+label+' no longer exists.');modal('Edit '+label,fields,a[i],function(o){a[i]=Object.assign(a[i],o);if(!sv(key,a))return;toast('Saved.')})}});
 document.querySelectorAll('[data-del]').forEach(function(b){b.onclick=function(){ask('Delete this '+label+'? This can’t be undone.',function(){var a=ld(key,[]).filter(function(x){return x.id!=b.dataset.del});if(!sv(key,a))return;toast('Deleted.');render()},'Confirm delete')}});
}
function bind(){
 var r=S.route,q=$('#q');
 var toggle=$('[data-theme-toggle]');if(toggle)toggle.onclick=function(){setTheme(activeTheme()==='dark'?'light':'dark')};
 document.querySelectorAll('[data-sample-preview]').forEach(function(b){b.onclick=sampleClearancePreview});
 if(q)q.oninput=function(){S.q=q.value;var p=q.selectionStart;mainRender();var n=$('#q');n.focus();n.setSelectionRange(p,p)};
 if(r==='residents')crud('brgy4_residents',RF,'resident');
 document.querySelectorAll('[data-pr]').forEach(function(b){b.onclick=function(){certView(b.dataset.pr)}});
 reqBind();extraBind();
 if(r==='officials')crud('barangay_officials_roster',OF,'official');
 document.querySelectorAll('[data-r]').forEach(function(b){b.onclick=function(e){e.preventDefault();go(b.dataset.r)}});
 document.querySelectorAll('[data-st]').forEach(function(s){s.onchange=function(){var a=reqs(),r=a.find(function(x){return x.id==s.dataset.st}),next=s.value;if(next==='Approved'&&r.status!=='Approved'){s.value=r.status;return otpGate('Approve certificate request',r.type+' – '+r.name+' ('+(r.ref||'no ref')+')',function(){setSt(r.id,'Approved');render()},{kind:'request',target:String(r.id)})}r.status=next;if(sv('brgy4_requests',a)){toast('Status updated to '+next+'.');render()}}});
 document.querySelectorAll('[data-rv]').forEach(function(b){b.onclick=function(){reviewId(b.dataset.rv)}});
 document.querySelectorAll('[data-account-del]').forEach(function(b){b.onclick=function(){
  var username=b.dataset.accountDel;
  ask('Delete this resident account and its verification data? Submitted certificate requests will be kept.',function(){
   if(!sv('brgy4_user_accounts',accts().filter(function(a){return a.username!==username})))return;
   try{
    KV.del('account_verification_status_'+username);
    KV.del('verification_id_image_'+username);
   }catch(e){toast('Account deleted, but verification data could not be fully removed.');return render()}
   toast('Account deleted.');render();
  });
 }});
 document.querySelectorAll('[data-request-del]').forEach(function(b){b.onclick=function(){
  var id=b.dataset.requestDel;
  ask('Delete this certificate request? This can’t be undone.',function(){
   var requests=reqs(),remaining=requests.filter(function(x){return x.id!=id});
   if(remaining.length===requests.length)return toast('This request no longer exists.');
   if(!sv('brgy4_requests',remaining))return;
   toast('Request deleted.');render();
  },'Confirm delete');
 }});
 var rf=$('#rf');if(rf)rf.onsubmit=function(e){e.preventDefault();var a=reqs();a.push({id:Date.now(),user:S.user.username,name:S.user.name,type:$('#t').value,purpose:$('#p').value.trim().toUpperCase(),qty:Math.min(10,Math.max(1,+$('#qn').value||1)),date:TODAY,status:'Request',ref:mkRef(a),note:''});sv('brgy4_requests',a);toast('Request submitted.');render()};
 var up=$('#up');if(up)up.onclick=function(){var f=$('#idf').files[0];if(!f)return toast('Choose a photo first.');
  var fr=new FileReader();fr.onload=function(){var im=new Image();im.onload=function(){var c=document.createElement('canvas'),k=Math.min(1,900/im.width);c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);
   try{KV.set('verification_id_image_'+S.user.username,c.toDataURL('image/jpeg',.8));KV.set('account_verification_status_'+S.user.username,'Pending');toast('Submitted. The barangay office will review it.');render()}catch(e){toast('Could not save the photo. Try a smaller one.')}};im.src=fr.result};fr.readAsDataURL(f)};
}
function reviewId(u){
 var a=accts().find(function(x){return x.username===u}),img=KV.get('verification_id_image_'+u),s=vstat(u),m=document.createElement('div');m.className='modal';
 m.innerHTML='<div class="mbox" style="max-width:640px"><h3>'+esc(a.displayName)+'</h3><p style="margin-bottom:12px">'+pill(s)+'</p>'+(img?'<img src="'+img+'" alt="Uploaded ID" style="width:100%;border-radius:8px;border:1px solid var(--bd)">':'<div class="empty">No image.</div>')+'<div class="mf"><button class="btn ghost" id="x">Close</button><button class="btn red" id="rj">Reject</button><button class="btn ok" id="ap">Verify</button></div></div>';
 document.body.appendChild(m);
 function set(v){try{KV.set('account_verification_status_'+u,v)}catch(e){toast(e.message);return}m.remove();toast('Account marked '+v.toLowerCase()+'.');render()}
 $('#x',m).onclick=function(){m.remove()};$('#rj',m).onclick=function(){set('Rejected')};$('#ap',m).onclick=function(){otpGate('Verify resident account',a.displayName+' (@'+u+')',function(){set('Verified')},{kind:'verification',target:u})};
}
function ask(msg,ok,lb){var m=document.createElement('div');m.className='modal';m.innerHTML='<div class="mbox" style="max-width:400px"><h3>Are you sure?</h3><p style="margin-bottom:18px">'+msg+'</p><div class="mf"><button class="btn ghost" id="n">Cancel</button><button class="btn red" id="y">'+(lb||'Delete')+'</button></div></div>';document.body.appendChild(m);$('#n',m).onclick=function(){m.remove()};$('#y',m).onclick=function(){m.remove();ok()}}
var CW={'Barangay Clearance':'has no derogatory record on file in this barangay','Certificate of Residency':'is a bona fide resident of this barangay','Certificate of Indigency':'belongs to an indigent family in this barangay','Business Clearance':'is cleared to operate a business within this barangay'};
function sampleClearancePreview(){
 var m=document.createElement('div');m.className='modal sample-modal';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.setAttribute('aria-labelledby','sample-title');
 m.innerHTML='<div class="mbox sample-mbox"><div class="sample-warning">SAMPLE PREVIEW ONLY — NOT AN OFFICIAL CERTIFICATE</div><div class="sample-cert"><div class="sample-watermark" aria-hidden="true">SAMPLE · NOT VALID</div>'+
 '<header class="sample-header"><img src="'+LOGO+'" alt="Barangay 4 seal"><div><small>Republic of the Philippines<br>Province of Northern Samar<br>Municipality of Pambujan</small><b>BARANGAY 4 POBLACION</b></div><div class="sample-seal">BRGY.<br><b>4</b></div></header>'+
 '<div class="sample-office">OFFICE OF THE PUNONG BARANGAY</div><h2 id="sample-title">BARANGAY CLEARANCE</h2>'+
 '<div class="sample-cert-body"><aside class="sample-officials"><b>BARANGAY OFFICIALS</b><span>Punong Barangay</span><span>Barangay Kagawad</span><span>Barangay Secretary</span><span>Barangay Treasurer</span></aside>'+
 '<section class="sample-content"><div class="sample-photo">PHOTO<br>PLACEHOLDER</div><b>TO WHOM IT MAY CONCERN:</b><p>This is to certify that <strong>RESIDENT NAME</strong>, of legal age, is a resident of <strong>[STREET ADDRESS]</strong>, Barangay 4 Poblacion, Pambujan, Northern Samar.</p><p>This clearance is issued upon the request of the above-named resident for <strong>[PURPOSE]</strong>.</p><p>Issued this <strong>[DATE]</strong> at Barangay 4 Poblacion, Pambujan, Northern Samar.</p></section></div>'+
 '<div class="sample-cert-bottom"><div class="sample-thumb">RIGHT THUMBMARK</div><div class="sample-sign"><b>PUNONG BARANGAY</b><span>Signature over printed name</span></div></div>'+
 '<footer class="sample-cert-footer"><span>Clearance fee: [AMOUNT]</span><span>Barangay seal</span></footer></div>'+
 '<p class="sample-disclaimer">This mockup is for layout preview only. It is not issued, signed, or valid for official use.</p><div class="mf"><button type="button" class="btn" id="sample-close">Close preview</button></div></div>';
 document.body.appendChild(m);$('#sample-close',m).onclick=function(){m.remove()};
 m.onclick=function(e){if(e.target===m)m.remove()};
}
function certView(id){
 var r=reqs().find(function(x){return x.id==id});
 if(r.status!=='Approved'&&r.status!=='Completed')return toast('Approve the request before printing.');
 var res=R().find(function(x){return fullName(x).toLowerCase()===r.name.toLowerCase()})||{},pb=ld('barangay_officials_roster',[]).find(function(o){return o.position==='Punong Barangay'&&o.status==='Active'});
 var d=new Date().toLocaleDateString('en-PH',{year:'numeric',month:'long',day:'numeric'}),m=document.createElement('div');m.className='modal';
 m.innerHTML='<div class="mbox" style="max-width:760px"><div class="cert"><img src="'+LOGO+'" alt=""><div class="hd">Republic of the Philippines<br>Province of Northern Samar<br>Municipality of Pambujan<br><b>Barangay 4 Poblacion</b><br>Office of the Punong Barangay</div><h2>'+esc(r.type)+'</h2><p style="text-align:left;font-weight:700">TO WHOM IT MAY CONCERN:</p><p class="b">This is to certify that <b>'+esc(r.name.toUpperCase())+'</b>'+(res.civil?', '+esc(res.civil.toLowerCase()):'')+', of legal age, residing in '+esc(res.purok||'this barangay')+', Barangay 4 Poblacion, Pambujan, Northern Samar, '+(CW[r.type]||'is known to this barangay')+'.</p><p class="b">This certification is issued upon the request of the above-named person for <b>'+esc(r.purpose)+'</b>.</p><p class="b">Issued this '+d+' at Barangay 4 Poblacion, Pambujan, Northern Samar.</p><div class="sg">'+esc(pb?pb.name:'Punong Barangay')+'<br><span style="font-weight:400;font-size:.85rem">Punong Barangay</span></div><small>Copies requested: '+r.qty+' · Not valid without the barangay dry seal.</small></div><div class="mf noprint"><button class="btn ghost" id="cx">Close</button>'+dcBtn(r.id)+'<button class="btn" id="pp">Print certificate</button></div></div>';
 document.body.appendChild(m);$('#cx',m).onclick=function(){m.remove()};$('#pp',m).onclick=function(){window.print()};
}
/* =====================================================================
   NEW FEATURES
   1. OTP verification for approvals   2. Barangay business management
   3. Gender / civil status options    4. Announcements + view tracking
   5. Digital copy of certificates
   ===================================================================== */
Object.assign(PAGE_FILES,{businesses:'businesses.html',announcements:'announcements.html',audit:'audit.html','user-announcements':'user-announcements.html'});
NAVS.admin.push(['businesses','Businesses'],['announcements','Announcements'],['audit','Approval log']);
NAVS.resident.splice(1,0,['user-announcements','Announcements']);

function todayLocal(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function fmtDT(iso){try{return new Date(iso).toLocaleString('en-PH',{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}catch(e){return iso}}
function fmtD(s){if(!s)return '-';try{return new Date(s+'T00:00:00').toLocaleDateString('en-PH',{year:'numeric',month:'short',day:'numeric'})}catch(e){return s}}
function dl(name,mime,content){var b=new Blob([content],{type:mime}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},500)}
function mkModal(html,w){var m=document.createElement('div');m.className='modal';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');m.innerHTML=html;document.body.appendChild(m);return m}
function ff(label,id,val,o){o=o||{};var inp=o.options?'<select id="'+id+'">'+o.options.map(function(x){return '<option'+(x===val?' selected':'')+'>'+esc(x)+'</option>'}).join('')+'</select>':o.area?'<textarea id="'+id+'" rows="5" placeholder="'+esc(o.ph||'')+'"'+(o.req?' required':'')+'>'+esc(val||'')+'</textarea>':'<input id="'+id+'" type="'+(o.type||'text')+'" value="'+esc(val||'')+'" placeholder="'+esc(o.ph||'')+'"'+(o.req?' required':'')+(o.attrs?' '+o.attrs:'')+'>';return '<div class="f"><label for="'+id+'">'+label+'</label>'+inp+'</div>'}

/* ---------- Approval log ---------- */
function audits(){return ld('brgy4_audit_log',[])}
/* ---------- 1. OTP verification ---------- */
function adminContact(){return ld('brgy4_admin_contact',{email:'',mobile:''})}
function maskContact(c){if(!c.email)return '';var p=c.email.split('@');return p[0].charAt(0)+'***@'+(p[1]||'')}
function validContact(email,mobile){
 if(!email)return 'Enter an email address for OTP delivery.';
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return 'That email address does not look right.';
 if(mobile&&!/^(09|\+?639)\d{9}$/.test(mobile.replace(/[\s-]/g,'')))return 'Enter a valid mobile number, e.g. 0917 555 0101.';
 return '';
}
function contactModal(done){
 var c=adminContact(),m=mkModal('<form class="mbox" style="max-width:440px"><h3>Register approver contact</h3><p style="color:var(--mut);margin-bottom:14px">Approval codes are emailed to this address. The email provider must be configured on the server. The contact can only be changed after an OTP check.</p><div class="err hide" id="cerr" role="alert"></div>'+ff('Email address (required)','ce',c.email,{type:'email',ph:'name@example.com'})+ff('Mobile number (optional)','cm',c.mobile,{type:'tel',ph:'09XX XXX XXXX'})+'<div class="mf"><button type="button" class="btn ghost" id="cc">Cancel</button><button class="btn">Save contact</button></div></form>');
 $('#cc',m).onclick=function(){m.remove()};
 $('form',m).onsubmit=function(e){e.preventDefault();var em=$('#ce',m).value.trim(),mo=$('#cm',m).value.trim(),msg=validContact(em,mo);
  if(msg){var b=$('#cerr',m);b.textContent=msg;b.classList.remove('hide');return}
  if(!sv('brgy4_admin_contact',{email:em,mobile:mo}))return;
  m.remove();toast('Approver contact saved.');if(done)done();
 };
}
function otpGate(action,target,onOk,scope){
 var c=adminContact();
 if(!c.email)return contactModal(function(){otpGate(action,target,onOk,scope)});
 var first=api('POST','/api/otp/request',{action:action,scope:scope});
 if(!first.ok)return toast(first.error);
 var st={challengeId:first.challenge_id,exp:Date.now()+first.expires_in*1000},tmr=null;
 var m=mkModal('<form class="mbox otp-box" style="max-width:440px" autocomplete="off"><h3>Verify this approval</h3><p class="otp-what"><b>'+esc(action)+'</b><br><span>'+esc(target)+'</span></p>'+
  '<p style="color:var(--mut);margin-bottom:10px">Enter the 6-digit code for '+esc(maskContact(c))+'.</p>'+
  '<div class="otp-demo">Check the approver email inbox (and spam folder) for the code.</div>'+
  '<div class="err hide" id="oerr" role="alert"></div>'+
  '<div class="f"><label for="otp">One-time password</label><input id="otp" class="otp-input" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="••••••" autocomplete="one-time-code"></div>'+
  '<p class="otp-timer" id="otpt" aria-live="polite"></p>'+
  '<div class="mf"><button type="button" class="btn ghost" id="oc">Cancel</button><button type="button" class="btn ghost" id="orn" disabled>Send new code</button><button class="btn" id="ook">Confirm approval</button></div></form>');
 function close(){clearInterval(tmr);m.remove()}
 function err(t){var b=$('#oerr',m);if(!t){b.classList.add('hide');return}b.textContent=t;b.classList.remove('hide')}
 function tick(){var ms=st.exp-Date.now(),t=$('#otpt',m);
  if(ms<=0){t.textContent='This code has expired.';t.className='otp-timer exp';$('#orn',m).disabled=false;$('#ook',m).disabled=true;return}
  var s=Math.ceil(ms/1000);t.textContent='Code expires in '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0');t.className='otp-timer'}
 function issue(){var sent=api('POST','/api/otp/request',{action:action,scope:scope});if(!sent.ok)return err(sent.error);st.challengeId=sent.challenge_id;st.exp=Date.now()+sent.expires_in*1000;$('#otp',m).value='';err('');$('#orn',m).disabled=true;$('#ook',m).disabled=false;tick();$('#otp',m).focus()}
 $('#oc',m).onclick=close;
 $('#orn',m).onclick=issue;
 $('#otp',m).oninput=function(){this.value=this.value.replace(/\D/g,'').slice(0,6)};
 $('form',m).onsubmit=function(e){e.preventDefault();
  var v=$('#otp',m).value.trim();
  if(!/^\d{6}$/.test(v))return err('Enter the 6-digit code.');
  var verified=api('POST','/api/otp/verify',{challenge_id:st.challengeId,code:v});
  if(!verified.ok){if(verified.error.indexOf('expired')!==-1)$('#orn',m).disabled=false;return err(verified.error)}
  S.approvalGrant=verified.approval_grant;close();onOk();
 };
 tmr=setInterval(tick,1000);tick();
}

V.audit=function(){
 var c=adminContact(),q=S.q.toLowerCase();
 var rows=audits().slice().reverse().filter(function(l){return (l.account+l.action+l.target+l.result).toLowerCase().indexOf(q)>-1}).map(function(l){
  var bad=/^Blocked/.test(l.result);return '<tr><td>'+esc(fmtDT(l.at))+'</td><td>'+esc(l.account)+'</td><td>'+esc(l.action)+'</td><td>'+esc(l.target)+'</td><td><span class="pill '+(bad?'bad':'ok')+'">'+esc(l.result)+'</span></td></tr>'}).join('');
 return head('Approval log','Every OTP-verified approval, with the date, time and account responsible.')+
 '<div class="grid2"><form class="card pad" id="acf"><h3>Approver contact</h3><p style="color:var(--mut);margin-bottom:14px">Approval codes are emailed to this configured address. Email delivery must be set up on the server.</p><div class="err hide" id="acerr" role="alert"></div>'+ff('Email address (required)','ace',c.email,{type:'email',ph:'name@example.com'})+ff('Mobile number (optional)','acm',c.mobile,{type:'tel',ph:'09XX XXX XXXX'})+'<button class="btn">Save contact</button></form>'+
 '<div class="card pad"><h3>OTP rules</h3><ul class="rules"><li>6-digit code, generated for each approval</li><li>Expires after 5 minutes; a new code can be requested after that</li><li>3 wrong attempts lock approvals for 5 minutes</li><li>Changing the contact requires a new OTP approval</li></ul></div></div>'+
 '<div class="card" style="margin-top:14px">'+srch('Search the log')+tbl(['Date & time','Account','Action','Item','Result'],rows,'No approvals recorded yet.')+'</div>';
};

/* ---------- 3. Demographic options (gender, civil status) ---------- */
RF.forEach(function(f){
 if(f.k==='gender')f.o=['Male','Female','Prefer not to say','Other'];
 if(f.k==='civil')f.o=['Single','Married','Widowed','Divorced','Separated','Annulled'];
});

/* ---------- 2. Barangay business management ---------- */
var BSTAT=['Active','Inactive','Pending'];
function biz(){return ld('brgy4_businesses',[])}
function readDoc(f,cb){
 if(/^image\//.test(f.type)){var fr=new FileReader();fr.onload=function(){var im=new Image();im.onload=function(){var k=Math.min(1,1000/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);cb({name:f.name.replace(/\.[^.]+$/,'')+'.jpg',type:'image/jpeg',data:c.toDataURL('image/jpeg',.75)})};im.onerror=function(){toast('Could not read '+f.name+'.')};im.src=fr.result};fr.readAsDataURL(f)}
 else if(f.type==='application/pdf'){if(f.size>500*1024)return toast(f.name+' is over 500 KB. Use a smaller PDF.');var r=new FileReader();r.onload=function(){cb({name:f.name,type:f.type,data:r.result})};r.readAsDataURL(f)}
 else toast('Only images and PDF files can be attached.');
}
V.businesses=function(){
 var f=S.bf||'All',q=S.q.toLowerCase(),all=biz();
 var tabs='<div class="tabs">'+['All'].concat(BSTAT).map(function(k){var n=k==='All'?all.length:all.filter(function(b){return b.status===k}).length;return '<button data-bf="'+k+'" class="'+(f===k?'on':'')+'">'+k+'<span>'+n+'</span></button>'}).join('')+'</div>';
 var rows=all.slice().reverse().filter(function(b){return (f==='All'||b.status===f)&&(b.name+b.owner+b.address+b.permit+b.contact).toLowerCase().indexOf(q)>-1}).map(function(b){
  var n=(b.docs||[]).length;
  return '<tr><td><b>'+esc(b.name)+'</b><br><small style="color:var(--mut)">'+esc(b.owner)+'</small></td><td>'+esc(b.address)+'</td><td>'+esc(b.contact||'-')+'</td><td>'+esc(b.permit||'-')+'</td><td>'+esc(fmtD(b.reg))+'</td><td>'+pill(b.status)+'</td><td><button class="btn ghost sm" data-bdoc="'+b.id+'"'+(n?'':' disabled')+'>'+n+' file'+(n===1?'':'s')+'</button></td><td><div class="act"><button class="btn ghost sm" data-bed="'+b.id+'">Edit</button><button class="btn red sm" data-bdel="'+b.id+'">Delete</button></div></td></tr>'}).join('');
 return head('Barangay businesses','Register businesses operating in the barangay and keep their permits on file.','<div class="act"><button class="btn ghost" id="brep">Reports</button><button class="btn" id="badd">Register business</button></div>')+'<div class="card">'+tabs+srch('Search business, owner, permit no. or address')+tbl(['Business','Address','Contact','Permit no.','Registered','Status','Documents',''],rows,'No businesses match this view.')+'</div>';
};
function bizModal(id){
 var b=id?biz().find(function(x){return x.id==id}):null;if(id&&!b)return toast('This business no longer exists.');
 b=b||{};var docs=(b.docs||[]).slice();
 var m=mkModal('<form class="mbox" style="max-width:580px"><h3>'+(b.id?'Edit business':'Register business')+'</h3><div class="err hide" id="berr" role="alert"></div>'+
  ff('Business name','bn',b.name,{req:1})+'<div class="row">'+ff('Owner','bo',b.owner,{req:1})+ff('Contact number','bc',b.contact,{type:'tel',ph:'09XX XXX XXXX'})+'</div>'+ff('Address','ba',b.address,{req:1,ph:'Street, Brgy. 4 Poblacion'})+
  '<div class="row">'+ff('Business permit number','bp',b.permit,{ph:'e.g. BP-2026-0001'})+ff('Date of registration','br',b.reg||todayLocal(),{type:'date',req:1})+'</div>'+
  ff('Business status','bs',b.status||'Pending',{options:BSTAT})+
  '<div class="f"><label for="bf">Supporting documents and permits <small style="color:var(--mut);font-weight:400">(images or PDF, up to 5 files)</small></label><input id="bf" type="file" accept="image/*,application/pdf" multiple><ul class="dlist" id="bl"></ul></div>'+
  '<div class="mf"><button type="button" class="btn ghost" id="bx">Cancel</button><button class="btn">Save business</button></div></form>');
 function list(){$('#bl',m).innerHTML=docs.length?docs.map(function(d,i){return '<li><span>'+esc(d.name)+'</span><button type="button" class="link" data-xd="'+i+'">Remove</button></li>'}).join(''):'';
  document.querySelectorAll('[data-xd]',m).forEach(function(x){x.onclick=function(){docs.splice(+x.dataset.xd,1);list()}})}
 list();
 function err(t){var e=$('#berr',m);e.textContent=t;e.classList.remove('hide')}
 $('#bx',m).onclick=function(){m.remove()};
 $('#bf',m).onchange=function(){var fs=Array.prototype.slice.call(this.files);this.value='';fs.forEach(function(f){if(docs.length>=5)return toast('You can attach up to 5 files.');readDoc(f,function(d){if(docs.length>=5)return;docs.push(d);list()})})};
 $('form',m).onsubmit=function(e){e.preventDefault();
  var rec={id:b.id||Date.now(),name:$('#bn',m).value.trim(),owner:$('#bo',m).value.trim(),contact:$('#bc',m).value.trim(),address:$('#ba',m).value.trim(),permit:$('#bp',m).value.trim(),reg:$('#br',m).value,status:$('#bs',m).value,docs:docs};
  if(!rec.name||!rec.owner||!rec.address||!rec.reg)return err('Fill in the business name, owner, address and registration date.');
  if(rec.contact&&!/^(09|\+?639)\d{9}$/.test(rec.contact.replace(/[\s-]/g,'')))return err('Enter a valid mobile number, e.g. 0917 555 0101.');
  if(rec.permit&&biz().some(function(x){return x.id!==rec.id&&(x.permit||'').toLowerCase()===rec.permit.toLowerCase()}))return err('That permit number is already registered to another business.');
  function save(){var a=biz(),i=a.findIndex(function(x){return x.id===rec.id});if(i<0)a.push(rec);else a[i]=rec;if(!sv('brgy4_businesses',a))return;m.remove();toast('Business saved.');render()}
  if(rec.status==='Active'&&b.status!=='Active')otpGate('Activate business registration',rec.name+' ('+(rec.permit||'no permit no.')+')',save,{kind:'business',target:String(rec.id)});else save();
 };
}
function bizDocs(id){
 var b=biz().find(function(x){return x.id==id});if(!b)return;
 var m=mkModal('<div class="mbox" style="max-width:560px"><h3>'+esc(b.name)+'</h3><p style="color:var(--mut);margin-bottom:12px">Supporting documents and permits</p><div class="docs">'+(b.docs||[]).map(function(d){return '<div class="doc">'+(/^image\//.test(d.type)?'<img src="'+d.data+'" alt="'+esc(d.name)+'">':'<div class="pdf">PDF</div>')+'<span>'+esc(d.name)+'</span><a class="btn ghost sm" href="'+d.data+'" download="'+esc(d.name)+'">Download</a></div>'}).join('')+'</div><div class="mf"><button class="btn" id="dx">Close</button></div></div>');
 $('#dx',m).onclick=function(){m.remove()};m.onclick=function(e){if(e.target===m)m.remove()};
}
function bizCSV(list){var cols=['Business name','Owner','Address','Contact number','Permit number','Date of registration','Status','Documents'];function q(s){return '"'+String(s==null?'':s).replace(/"/g,'""')+'"'}return '\ufeff'+[cols.map(q).join(',')].concat(list.map(function(b){return [b.name,b.owner,b.address,b.contact,b.permit,b.reg,b.status,(b.docs||[]).length].map(q).join(',')})).join('\r\n')}
function bizReport(){
 var all=biz().slice().sort(function(a,b){return a.name.localeCompare(b.name)}),cnt=function(s){return all.filter(function(b){return b.status===s}).length};
 var m=mkModal('<div class="mbox" style="max-width:900px"><div class="report"><h2>Registered Businesses Report</h2><p>Barangay 4 Poblacion, Pambujan, Northern Samar · Generated '+esc(new Date().toLocaleDateString('en-PH',{year:'numeric',month:'long',day:'numeric'}))+'</p><p class="sum"><b>'+all.length+'</b> total · <b>'+cnt('Active')+'</b> active · <b>'+cnt('Inactive')+'</b> inactive · <b>'+cnt('Pending')+'</b> pending</p>'+
  tbl(['Business','Owner','Address','Contact','Permit no.','Registered','Status'],all.map(function(b){return '<tr><td><b>'+esc(b.name)+'</b></td><td>'+esc(b.owner)+'</td><td>'+esc(b.address)+'</td><td>'+esc(b.contact||'-')+'</td><td>'+esc(b.permit||'-')+'</td><td>'+esc(fmtD(b.reg))+'</td><td>'+esc(b.status)+'</td></tr>'}).join(''),'No businesses registered yet.')+'</div><div class="mf noprint"><button class="btn ghost" id="rx">Close</button><button class="btn ghost" id="rc"'+(all.length?'':' disabled')+'>Export CSV</button><button class="btn" id="rp">Print report</button></div></div>');
 $('#rx',m).onclick=function(){m.remove()};$('#rp',m).onclick=function(){window.print()};
 $('#rc',m).onclick=function(){dl('barangay-businesses-'+todayLocal()+'.csv','text/csv;charset=utf-8',bizCSV(all));toast('CSV exported.')};
}
function bizBind(){
 document.querySelectorAll('[data-bf]').forEach(function(b){b.onclick=function(){S.bf=b.dataset.bf;mainRender()}});
 var a=$('#badd');if(a)a.onclick=function(){bizModal()};
 var r=$('#brep');if(r)r.onclick=bizReport;
 document.querySelectorAll('[data-bed]').forEach(function(b){b.onclick=function(){bizModal(b.dataset.bed)}});
 document.querySelectorAll('[data-bdoc]').forEach(function(b){b.onclick=function(){bizDocs(b.dataset.bdoc)}});
 document.querySelectorAll('[data-bdel]').forEach(function(b){b.onclick=function(){ask('Delete this business record and its documents? This can’t be undone.',function(){if(!sv('brgy4_businesses',biz().filter(function(x){return x.id!=b.dataset.bdel})))return;toast('Business deleted.');render()},'Confirm delete')}});
}

/* ---------- 4. Announcements ---------- */
var ACATS=['Barangay Events','Public Announcements','Emergency Advisories','Community Programs','Important Reminders'];
function anns(){return ld('brgy4_announcements',[])}
function annViews(){return ld('brgy4_ann_views',{})}
function annStatus(a){if(a.status==='Draft')return 'Draft';if(a.exp&&a.exp<todayLocal())return 'Expired';return 'Published'}
function annLive(a){return annStatus(a)==='Published'&&(!a.pub||a.pub<=todayLocal())}
function annPill(s){return '<span class="pill '+(s==='Published'?'ok':s==='Expired'?'bad':'')+'">'+esc(s)+'</span>'}
function viewedBy(a,u){return (annViews()[a.id]||[]).some(function(x){return x.user===u})}
function unreadAnn(){if(!S.user||S.user.role!=='resident')return 0;return anns().filter(function(a){return annLive(a)&&!viewedBy(a,S.user.username)}).length}
function markViewed(id){var v=annViews(),l=v[id]||[];if(l.some(function(x){return x.user===S.user.username}))return;l.push({user:S.user.username,name:S.user.name,at:new Date().toISOString()});v[id]=l;sv('brgy4_ann_views',v)}

V['user-announcements']=function(){
 var f=S.ac||'All',me=S.user.username,live=anns().filter(annLive).sort(function(a,b){return (b.pub||'').localeCompare(a.pub||'')||b.id-a.id});
 var tabs='<div class="tabs">'+['All'].concat(ACATS).map(function(k){var n=k==='All'?live.length:live.filter(function(a){return a.category===k}).length;return '<button data-ac="'+k+'" class="'+(f===k?'on':'')+'">'+k+'<span>'+n+'</span></button>'}).join('')+'</div>';
 var list=live.filter(function(a){return f==='All'||a.category===f});
 var cards=list.length?list.map(function(a){var nw=!viewedBy(a,me);
  return '<article class="ann'+(a.category==='Emergency Advisories'?' em':'')+(nw?' new':'')+'"><div class="ah"><span class="cat">'+esc(a.category)+'</span>'+(nw?'<span class="pill">New</span>':'')+'</div><h3>'+esc(a.title)+'</h3><p class="ex">'+esc(a.body.length>160?a.body.slice(0,160)+'…':a.body)+'</p><div class="af"><small>Posted '+esc(fmtD(a.pub||a.created))+(a.exp?' · Until '+esc(fmtD(a.exp)):'')+'</small><button class="btn ghost sm" data-aopen="'+a.id+'">Read</button></div></article>'}).join(''):'<div class="empty">No announcements to show yet. Check back soon.</div>';
 return head('Announcements','News and advisories from the barangay office.')+'<div class="card" style="margin-bottom:14px">'+tabs+'</div><div class="anns">'+cards+'</div>';
};
(function(){var ud=V['user-dashboard'];V['user-dashboard']=function(){var n=unreadAnn();return (n?'<div class="card pad ann-note"><b>'+n+' new announcement'+(n===1?'':'s')+'</b> from the barangay office. <button class="link" data-r="user-announcements">Read now</button></div>':'')+ud()}})();

V.announcements=function(){
 var all=anns(),views=annViews(),q=S.q.toLowerCase(),f=S.af||'All',accN=accts().length;
 var st={Published:0,Draft:0,Expired:0},tv=0;all.forEach(function(a){st[annStatus(a)]++;tv+=(views[a.id]||[]).length});
 var tabs='<div class="tabs">'+['All','Published','Draft','Expired'].map(function(k){return '<button data-af="'+k+'" class="'+(f===k?'on':'')+'">'+k+'<span>'+(k==='All'?all.length:st[k])+'</span></button>'}).join('')+'</div>';
 var rows=all.slice().reverse().filter(function(a){return (f==='All'||annStatus(a)===f)&&(a.title+a.category).toLowerCase().indexOf(q)>-1}).map(function(a){
  var n=(views[a.id]||[]).length,s=annStatus(a),sched=s==='Published'&&a.pub&&a.pub>todayLocal();
  return '<tr><td><b>'+esc(a.title)+'</b><br><small style="color:var(--mut)">'+esc(a.category)+'</small></td><td>'+annPill(s)+(sched?'<br><small style="color:var(--mut)">Scheduled</small>':'')+'</td><td>'+esc(fmtD(a.pub))+'</td><td>'+esc(fmtD(a.exp))+'</td><td><b>'+n+'</b><br><small style="color:var(--mut)">'+(accN?Math.round(n/accN*100):0)+'% of accounts</small></td><td><div class="act"><button class="btn ghost sm" data-aview="'+a.id+'">Viewers</button><button class="btn ghost sm" data-aed="'+a.id+'">Edit</button><button class="btn red sm" data-adel="'+a.id+'">Delete</button></div></td></tr>'}).join('');
 return head('Announcements','Publish news and advisories, and see who has read them.','<button class="btn" id="aadd">New announcement</button>')+
 '<div class="stats"><div class="card stat g"><b>'+st.Published+'</b><span>Published</span></div><div class="card stat"><b>'+st.Draft+'</b><span>Drafts</span></div><div class="card stat r"><b>'+st.Expired+'</b><span>Expired</span></div><div class="card stat"><b>'+tv+'</b><span>Total views</span></div></div>'+
 '<div class="card">'+tabs+srch('Search title or category')+tbl(['Announcement','Status','Published','Expires','Views',''],rows,'No announcements in this view.')+'</div>';
};
function annModal(id){
 var a=id?anns().find(function(x){return x.id==id}):null;if(id&&!a)return toast('This announcement no longer exists.');a=a||{};
 var m=mkModal('<form class="mbox" style="max-width:580px"><h3>'+(a.id?'Edit announcement':'New announcement')+'</h3><div class="err hide" id="aerr" role="alert"></div>'+
  ff('Title','at',a.title,{req:1})+ff('Category','ac',a.category||ACATS[1],{options:ACATS})+ff('Message','ab',a.body,{area:1,req:1,ph:'Write the announcement…'})+
  '<div class="row">'+ff('Publication date','ap',a.pub||todayLocal(),{type:'date'})+ff('Expiration date (optional)','ae',a.exp,{type:'date'})+'</div>'+
  ff('Status (residents only see Published)','as',a.status||'Published',{options:['Published','Draft']})+
  '<div class="mf"><button type="button" class="btn ghost" id="ax">Cancel</button><button class="btn">Save announcement</button></div></form>');
 function err(t){var e=$('#aerr',m);e.textContent=t;e.classList.remove('hide')}
 $('#ax',m).onclick=function(){m.remove()};
 $('form',m).onsubmit=function(e){e.preventDefault();
  var rec={id:a.id||Date.now(),title:$('#at',m).value.trim(),category:$('#ac',m).value,body:$('#ab',m).value.trim(),pub:$('#ap',m).value,exp:$('#ae',m).value,status:$('#as',m).value,created:a.created||todayLocal(),author:a.author||S.user.name};
  if(!rec.title||!rec.body)return err('Enter a title and a message.');
  if(rec.exp&&rec.pub&&rec.exp<rec.pub)return err('The expiration date cannot be before the publication date.');
  var l=anns(),i=l.findIndex(function(x){return x.id===rec.id});if(i<0)l.push(rec);else l[i]=rec;if(!sv('brgy4_announcements',l))return;
  m.remove();toast(rec.status==='Published'?'Announcement published.':'Draft saved.');render();
 };
}
function annViewers(id){
 var a=anns().find(function(x){return x.id==id});if(!a)return;var l=(annViews()[id]||[]).slice().reverse();
 var m=mkModal('<div class="mbox" style="max-width:520px"><h3>'+esc(a.title)+'</h3><p style="color:var(--mut);margin-bottom:12px">'+l.length+' view'+(l.length===1?'':'s')+'</p>'+tbl(['Resident','Viewed'],l.map(function(v){return '<tr><td>'+esc(v.name)+'<br><small style="color:var(--mut)">@'+esc(v.user)+'</small></td><td>'+esc(fmtDT(v.at))+'</td></tr>'}).join(''),'Nobody has opened this announcement yet.')+'<div class="mf"><button class="btn" id="vx">Close</button></div></div>');
 $('#vx',m).onclick=function(){m.remove()};m.onclick=function(e){if(e.target===m)m.remove()};
}
function annRead(id){
 var a=anns().find(function(x){return x.id==id});if(!a)return;markViewed(id);
 var m=mkModal('<div class="mbox" style="max-width:600px"><span class="cat">'+esc(a.category)+'</span><h3 style="margin-top:8px">'+esc(a.title)+'</h3><p style="white-space:pre-wrap;margin-bottom:12px">'+esc(a.body)+'</p><small style="color:var(--mut)">Posted '+esc(fmtD(a.pub||a.created))+(a.exp?' · Valid until '+esc(fmtD(a.exp)):'')+'</small><div class="mf"><button class="btn" id="rx">Close</button></div></div>');
 function close(){m.remove();render()}
 $('#rx',m).onclick=close;m.onclick=function(e){if(e.target===m)close()};
}
function annBind(){
 document.querySelectorAll('[data-af]').forEach(function(b){b.onclick=function(){S.af=b.dataset.af;mainRender()}});
 document.querySelectorAll('[data-ac]').forEach(function(b){b.onclick=function(){S.ac=b.dataset.ac;mainRender()}});
 var a=$('#aadd');if(a)a.onclick=function(){annModal()};
 document.querySelectorAll('[data-aed]').forEach(function(b){b.onclick=function(){annModal(b.dataset.aed)}});
 document.querySelectorAll('[data-aview]').forEach(function(b){b.onclick=function(){annViewers(b.dataset.aview)}});
 document.querySelectorAll('[data-aopen]').forEach(function(b){b.onclick=function(){annRead(b.dataset.aopen)}});
 document.querySelectorAll('[data-adel]').forEach(function(b){b.onclick=function(){ask('Delete this announcement and its view history?',function(){var id=b.dataset.adel;if(!sv('brgy4_announcements',anns().filter(function(x){return x.id!=id})))return;var v=annViews();delete v[id];sv('brgy4_ann_views',v);toast('Announcement deleted.');render()},'Confirm delete')}});
}

/* ---------- 5. Digital copy ---------- */
var DC_ICON='<svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="currentColor" style="vertical-align:-2px;margin-right:5px"><path d="M12 3a1 1 0 0 1 1 1v8.6l2.8-2.8a1 1 0 1 1 1.4 1.4l-4.5 4.5a1 1 0 0 1-1.4 0l-4.5-4.5a1 1 0 1 1 1.4-1.4L11 12.6V4a1 1 0 0 1 1-1ZM5 18a1 1 0 0 1 1 1v1h12v-1a1 1 0 1 1 2 0v2H4v-2a1 1 0 0 1 1-1Z"/></svg>';
function dcBtn(id){return '<button type="button" class="btn ghost sm" data-dc="'+id+'" title="Download a digital copy">'+DC_ICON+'Digital Copy</button>'}
function certInner(r,logo){
 var res=R().find(function(x){return fullName(x).toLowerCase()===r.name.toLowerCase()})||{},pb=ld('barangay_officials_roster',[]).find(function(o){return o.position==='Punong Barangay'&&o.status==='Active'});
 var d=new Date().toLocaleDateString('en-PH',{year:'numeric',month:'long',day:'numeric'});
 return '<img src="'+logo+'" alt="" class="logo"><div class="hd">Republic of the Philippines<br>Province of Northern Samar<br>Municipality of Pambujan<br><b>Barangay 4 Poblacion</b><br>Office of the Punong Barangay</div><h2>'+esc(r.type)+'</h2><p class="lead">TO WHOM IT MAY CONCERN:</p><p>This is to certify that <b>'+esc(r.name.toUpperCase())+'</b>'+(res.civil?', '+esc(res.civil.toLowerCase()):'')+', of legal age, residing in '+esc(res.purok||'this barangay')+', Barangay 4 Poblacion, Pambujan, Northern Samar, '+(CW[r.type]||'is known to this barangay')+'.</p><p>This certification is issued upon the request of the above-named person for <b>'+esc(r.purpose)+'</b>.</p><p>Issued this '+d+' at Barangay 4 Poblacion, Pambujan, Northern Samar.</p><div class="sg">'+esc(pb?pb.name:'Punong Barangay')+'<br><span>Punong Barangay</span></div><small>Reference: '+esc(r.ref||'-')+' · Copies requested: '+r.qty+'<br>Digital copy generated '+esc(new Date().toLocaleString('en-PH'))+'. Not valid without the barangay dry seal.</small>';
}
function logoData(cb){
 var im=new Image();
 im.onload=function(){try{var c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext('2d').drawImage(im,0,0);cb(c.toDataURL('image/png'))}catch(e){cb(new URL(LOGO,location.href).href)}};
 im.onerror=function(){cb(new URL(LOGO,location.href).href)};im.src=LOGO;
}
function digitalCopy(id){
 var r=reqs().find(function(x){return x.id==id});if(!r)return toast('This request no longer exists.');
 if(S.user.role==='admin'){if(r.status!=='Approved'&&r.status!=='Completed')return toast('Approve the request first.')}
 else{if(r.user!==S.user.username)return toast('This request is not yours.');if(r.status!=='Completed')return toast('Your certificate has not been released yet.')}
 logoData(function(logo){
  var html='<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(r.type)+' – '+esc(r.name)+'</title><style>body{margin:0;background:#eee;font-family:Georgia,"Times New Roman",serif;color:#111}.cert{max-width:760px;margin:24px auto;background:#fff;padding:48px 56px;border:2px solid #111;line-height:1.6}.logo{display:block;width:84px;height:84px;object-fit:contain;margin:0 auto 8px}.hd{text-align:center;font-size:.95rem}h2{text-align:center;letter-spacing:.08em;margin:22px 0}.lead{font-weight:700}p{margin:0 0 14px;text-align:justify}.sg{margin:56px 0 0 auto;width:260px;text-align:center;font-weight:700;border-top:1px solid #111;padding-top:6px}.sg span{font-weight:400;font-size:.85rem}small{display:block;margin-top:28px;color:#555;font-size:.78rem}@media print{body{background:#fff}.cert{margin:0;border:0}}</style></head><body><div class="cert">'+certInner(r,logo)+'</div></body></html>';
  var name=((r.ref||'certificate')+'-'+r.type).replace(/[^a-z0-9]+/gi,'-').toLowerCase()+'.html';
  dl(name,'text/html;charset=utf-8',html);toast('Digital copy downloaded. Open it and use Print → Save as PDF if you need a PDF.');
 });
}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-dc]');if(b){e.preventDefault();digitalCopy(b.dataset.dc)}});

function extraBind(){
 if(S.route==='businesses')bizBind();
 if(S.route==='announcements'||S.route==='user-announcements')annBind();
 if(S.route==='audit'){
  var f=$('#acf');if(f)f.onsubmit=function(e){e.preventDefault();
   var em=$('#ace').value.trim(),mo=$('#acm').value.trim(),msg=validContact(em,mo),box=$('#acerr');
   if(msg){box.textContent=msg;box.classList.remove('hide');return}box.classList.add('hide');
   var old=adminContact();
   function save(){if(!sv('brgy4_admin_contact',{email:em,mobile:mo}))return;toast('Approver contact saved.');render()}
   if(!old.email&&!old.mobile)return save();
   if(old.email===em&&old.mobile===mo)return toast('Nothing changed.');
   otpGate('Change approver contact',maskContact({email:em,mobile:mo}),save,{kind:'contact',target:'admin_contact'});
  };
 }
 if(S.route==='user-dashboard'&&!S.nt){S.nt=1;var n=unreadAnn();if(n)toast('You have '+n+' new announcement'+(n===1?'':'s')+'.')}
}

function go(r){if(PAGE_FILES[r]){window.location.href=PAGE_FILES[r]}}
function mainRender(){$('#mn').innerHTML=V[S.route]();bind()}
function render(){
 var app=$('#app');
 if(!S.user){if(S.route!=='login'){window.location.replace(PAGE_FILES.login);return}app.innerHTML=authView();authBind();return}
 var nav=NAVS[S.user.role];if(!nav){S.user=null;api('POST','/api/logout');window.location.replace(PAGE_FILES.login);return}
 if(S.route==='login'){window.location.replace(PAGE_FILES[nav[0][0]]);return}
 var keep=S.route&&V[S.route]&&nav.some(function(n){return n[0]===S.route});if(!keep){window.location.replace(PAGE_FILES[nav[0][0]]);return}
 app.innerHTML=shell();mainRender();
 $('#lo').onclick=function(){S.user=null;S.tab='login';try{api('POST','/api/logout')}catch(e){}window.location.href=PAGE_FILES.login};
}
render();