import {lessons,assess,previewHtml,previewTitle} from './lessons.js';
import {enqueue,pending,acknowledge} from './storage.js';
import {spreadsheet} from './xlsx.js';
import {certificatePdf,reportPdf} from './pdf.js';

const $=selector=>document.querySelector(selector);
const main=$('#main'),entry=$('#entry'),teacherDialog=$('#teacher-dialog');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=(value,time=false)=>value?new Intl.DateTimeFormat('ar-SA-u-ca-gregory',{timeZone:'Asia/Riyadh',dateStyle:'medium',...(time?{timeStyle:'short'}:{})}).format(new Date(value)):'—';
const lessonFor=id=>lessons.find(lesson=>lesson.id===Number(id));
const button=(label,attributes='',kind='quiet')=>`<button type="button" class="btn ${kind}" ${attributes}>${label}</button>`;
const outcomeLabel={started:'قيد المحاولة',needs_review:'تحتاج مراجعة',passed:'مجتاز'};
const logo=(className,alt='شعار كودرا، باب ومفتاح برمجي')=>`<span class="logo-art ${className}"><img src="/codra-logo.png" alt="${alt}" width="1698" height="926"></span>`;
const previewAddress='https://kodra-html-preview.local';
const appErrors={wrong_password:'كلمة المرور غير صحيحة.',password_length:'اختاري كلمة مرور من ١٠ أحرف على الأقل.',setup_required:'رمز الإعداد غير صحيح أو الإعداد غير متاح.',too_many:'محاولات كثيرة. جرّبي بعد عشر دقائق.',already_setup:'تم إعداد الحساب بالفعل. أعيدي فتح نافذة الدخول.',teacher_required:'انتهت جلسة المعلمة. سجّلي الدخول مجددًا.'};
let student=null,records=new Map(),drafts=new Map(),screen='home',active=null,roomSince=0,report=null,syncing=false,countPending=0,offlineReady=false,syncFault=false,noticeTimer,editTimer;
let filters={q:'',group:'',lesson:''},dashboardTimer;

const teacherSessionKey='codra-teacher-session';
const isSessionToken=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
let teacherSession=null;
try{
  const stored=sessionStorage.getItem(teacherSessionKey);
  if(isSessionToken(stored))teacherSession=stored;
}catch{ /* Keep the session in memory when tab storage is unavailable. */ }
function setTeacherSession(token){
  teacherSession=isSessionToken(token)?token:null;
  try{
    if(teacherSession)sessionStorage.setItem(teacherSessionKey,teacherSession);
    else sessionStorage.removeItem(teacherSessionKey);
  }catch{ /* Keep the session in memory when tab storage is unavailable. */ }
}

function notify(message){const toast=$('#toast');toast.textContent=message;toast.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>toast.hidden=true,4700);}
async function request(path,method='GET',body){
  const usesTeacherSession=path.startsWith('/api/teacher/')&&path!=='/api/teacher/login';
  const headers={};
  if(body!==undefined)headers['Content-Type']='application/json';
  if(usesTeacherSession&&teacherSession)headers['X-Codra-Session']=teacherSession;
  const response=await fetch(path,{method,headers,credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await response.json().catch(()=>({error:'unavailable'}));
  if(!response.ok){
    if(response.status===401&&usesTeacherSession)setTeacherSession(null);
    throw Object.assign(new Error(appErrors[data.error]??'تعذر الاتصال بالخدمة. حاولي مرة أخرى عند توفر الاتصال.'),{status:response.status});
  }
  return data;
}
function offerDownload(blob,filename,label){
  const dialog=$('#download-dialog'),link=$('#download-link'),title=$('#download-title');
  const previous=link.getAttribute('href');
  if(previous)URL.revokeObjectURL(previous);
  link.href=URL.createObjectURL(blob);link.download=filename;link.textContent=label;
  title.textContent=label;
  dialog.showModal();link.focus();
}
function paintConnection(){
  const signal=$('#connection');
  signal.className='connection';
  if(syncFault){signal.classList.add('warn');signal.textContent='المزامنة مؤجلة';return;}
  if(!navigator.onLine){signal.classList.add('offline');signal.textContent=offlineReady?'دون اتصال · الدروس جاهزة':'دون اتصال';return;}
  signal.textContent=countPending?`بانتظار المزامنة (${countPending})`:offlineReady?'جاهزة دون اتصال':'متصلة';
}
async function sync(){
  if(syncing)return;
  syncing=true;
  let uploaded=false;
  try{
    let list=await pending();countPending=list.length;paintConnection();
    while(navigator.onLine&&list.length){
      const batch=list.slice(0,16);
      await request('/api/sync','POST',{items:batch.map(row=>row.item)});
      await acknowledge(batch);uploaded=true;
      list=await pending();countPending=list.length;
    }
    syncFault=false;
    if(uploaded&&!countPending)notify('تمت مزامنة النتائج.');
  }catch{syncFault=true;}finally{syncing=false;paintConnection();}
}
async function queue(progress){
  if(!student)return;
  try{
    await enqueue(progress?`${student.id}:${progress.lesson}`:student.id,{visit:{...student},...(progress?{progress:structuredClone(progress)}:{})});
    void sync();
    if('serviceWorker' in navigator)navigator.serviceWorker.getRegistration().then(registration=>registration?.sync?.register('codra-results')).catch(()=>{});
    return true;
  }catch{notify('تعذّر حفظ البيانات على هذا الجهاز. تحققي من مساحة المتصفح.');return false;}
}
function move(next,options={}){
  if(active&&screen==='room'){
    const record=records.get(active.id);
    if(record&&record.outcome!=='passed'&&roomSince){record.seconds=elapsed(record);record.revision++;void queue(record);}
  }
  clearTimeout(editTimer);editTimer=undefined;clearInterval(dashboardTimer);
  screen=next;active=options.lesson??null;roomSince=0;
  if(next==='home')home();
  if(next==='lessons')lessonList();
  if(next==='practice'||next==='room')studio(active,next);
  if(next==='certificate')certificate(active,options.record,options.name,options.teacher);
  if(next==='dashboard'){dashboard();dashboardTimer=setInterval(()=>{if(navigator.onLine&&!teacherDialog.open)void refreshReport(false);},12000);}
  main.focus({preventScroll:true});window.scrollTo(0,0);
}
function cards(preview=false){
  return `<div class="grid">${lessons.map(lesson=>{
    const passed=records.get(lesson.id)?.outcome==='passed';
    return `<article class="card lesson-${lesson.id}"><div class="card-top"><span class="card-icon" aria-hidden="true">${esc(lesson.icon)}</span><span class="status ${passed&&!preview?'done':''}">${preview?lesson.label:passed?'تم الاجتياز':records.has(lesson.id)?'قيد التعلّم':lesson.label}</span></div><h3>${lesson.title}</h3><p class="subtle">${lesson.summary}</p>${preview?'':button(passed?'عرض الشهادة':'دخول الدرس',`data-lesson="${lesson.id}" data-go="${passed?'certificate':'practice'}"`)}</article>`;
  }).join('')}</div>`;
}
function home(){
  main.innerHTML=`<div class="wrap home-wrap"><section class="hero" aria-labelledby="home-title">
    <div class="code-decor" aria-hidden="true"><span>&lt; &gt;</span><span>HTML</span><span>Code</span><span>{ }</span></div>
    ${logo('hero-logo')}
    <div class="hero-content"><h1 id="home-title">أهلاً بكِ في <span>كودرا</span></h1><h2>الاستوديو البرمجي التفاعلي لتعلّم لغة HTML</h2><p>تعلّمي HTML بالممارسة، واختبري مهاراتكِ في ثلاث غرف هروب برمجية.</p><div class="actions">${button('ابدئي رحلتكِ','data-go="begin"','primary')}</div></div>
  </section><div class="section-title"><h2>الدروس الثلاثة</h2><p class="subtle">الوحدة الرابعة · البرمجة باستخدام لغة ترميز النص التشعبي</p></div>${cards(true)}</div>`;
}
function lessonList(){main.innerHTML=`<div class="wrap"><div class="intro"><span class="eyebrow">رحلة التعلّم</span><h1>أهلاً بكِ يا ${esc(student.name.split(' ')[0])}</h1><p class="subtle">الفصل ${esc(student.group)} · اختاري أي درس للبدء.</p></div>${cards()}<div class="section-title">${button('بدء طالبة جديدة','data-go="reset"')}</div></div>`;}
function elapsed(record){return Math.min(172800,record.seconds+(roomSince?Math.floor((performance.now()-roomSince)/1000):0));}
function studio(lesson,mode){
  const isRoom=mode==='room',key=`${lesson.id}:${mode}`;
  const original=isRoom?lesson.challenge:lesson.practice;
  const saved=drafts.get(key)??original;
  let record=records.get(lesson.id);
  if(isRoom){
    if(record?.outcome==='passed'){move('certificate',{lesson});return;}
    if(!record){record={lesson:lesson.id,revision:1,attempts:0,hints:0,seconds:0,outcome:'started',certificateAt:null,errors:{},hintLevels:{}};records.set(lesson.id,record);void queue(record);}
    roomSince=performance.now();
  }
  let practiceHints=0,lastRule='',lastHintLevel=0;
  main.innerHTML=`<div class="wrap studio-page lesson-${lesson.id} ${isRoom?'escape-room':''}"><div class="actions no-print">${button('الدروس','data-go="lessons"')}${button('بدء طالبة جديدة','data-go="reset"')}</div><div class="intro"><span class="eyebrow">${lesson.label} · ${isRoom?'غرفة الهروب':'التدريب البرمجي'}</span><h1>${isRoom?lesson.room:lesson.title}</h1><p class="subtle">${isRoom?lesson.story:lesson.summary}</p></div><div class="lesson-guide"><strong>${isRoom?'مهمتكِ':'مهارة الدرس'}</strong><p>${isRoom?lesson.goal:lesson.guide}</p>${isRoom?'':`<p>${lesson.practiceGoal}</p><div class="tag-list">${lesson.tags.map(tag=>`<code>${esc(tag)}</code>`).join('')}</div>`}</div><div class="mobile-tabs tabs">${button('المحرر','id="edit-tab" aria-pressed="true"','primary')}${button('المعاينة','id="preview-tab" aria-pressed="false"')}</div><div class="studio"><section class="panel" id="edit-pane"><div class="pane-title"><h2><label for="editor" style="margin:0">محرر HTML</label></h2>${isRoom?'<span class="status" id="attempt-count"></span>':''}</div><div class="editor-shell"><pre id="lines" class="lines" aria-hidden="true"></pre><textarea id="editor" class="editor" dir="ltr" wrap="off" spellcheck="false" autocapitalize="off" autocomplete="off" maxlength="18000"></textarea></div></section><section class="panel pane-hidden" id="preview-pane"><div class="pane-title"><h2>المعاينة الحية</h2></div>
    <div class="preview-browser">
      <div class="preview-chrome">
        <div class="preview-tabs" aria-hidden="true"><span class="browser-dots"><i></i><i></i><i></i></span><span class="browser-tab">HTML</span></div>
        <div class="preview-toolbar"><div class="preview-navigation">
          ${button('<span aria-hidden="true">‹</span>','id="preview-back" aria-label="الرجوع في المعاينة" title="عرض النسخة السابقة" disabled','browser-button')}
          ${button('<span aria-hidden="true">↻</span>','id="preview-reload" aria-label="تحديث المعاينة" title="تحديث المعاينة"','browser-button')}
        </div><div id="preview-address" class="preview-address" role="group" aria-label="شريط عنوان المعاينة"><span id="preview-address-icon" aria-hidden="true">⌁</span><bdi id="preview-address-text" dir="ltr">${previewAddress}</bdi></div></div>
      </div><iframe id="preview" class="preview" title="معاينة صفحة HTML" sandbox="" referrerpolicy="no-referrer"></iframe>
    </div></section></div><div class="section-title actions"><div class="actions">${isRoom?button('تحققي من محاولتكِ','id="check"','primary'):button('دخول غرفة الهروب',`data-go="room" data-lesson="${lesson.id}"`,'primary')}${button('اسألي كودرا','id="hint-button"')}${!isRoom&&lesson.id===2?button('جرّبي الفيديو','id="video-demo"'):''}${button('إعادة القالب','id="restore"')}</div>${isRoom?button('العودة إلى التدريب',`data-go="practice" data-lesson="${lesson.id}"`):''}</div><p id="feedback" class="feedback" role="status" hidden></p><p id="hint" class="hint" role="status" hidden></p></div>
  <dialog id="restore-dialog" aria-labelledby="restore-title" aria-describedby="restore-description">
    <h2 id="restore-title">إعادة القالب الأصلي</h2>
    <p id="restore-description" class="subtle">سيُستبدل الكود في المحرر بالقالب الأصلي لهذا النشاط.</p>
    <div class="actions dialog-actions">${button('إلغاء','id="cancel-restore" autofocus')}${button('استعادة القالب','id="confirm-restore"','primary')}</div>
  </dialog>`;
  const editor=$('#editor'),lines=$('#lines'),preview=$('#preview'),feedback=$('#feedback'),hint=$('#hint');
  const back=$('#preview-back'),reload=$('#preview-reload'),address=$('#preview-address'),addressText=$('#preview-address-text'),addressIcon=$('#preview-address-icon');
  const history=[saved];
  let position=0;
  editor.value=saved;
  function renderPreview(source,title=previewTitle(source)){
    addressText.textContent=title||previewAddress;
    addressText.dir=title?'auto':'ltr';
    address.title=title||previewAddress;
    addressIcon.textContent=title?'📄':'⌁';
    address.classList.toggle('has-title',Boolean(title));
    preview.title=title?`معاينة صفحة ${title}`:'معاينة صفحة HTML';
    preview.srcdoc=previewHtml(source,title);
    back.disabled=position===0;
  }
  function recordPreview(source,title){
    if(history[position]!==source){
      history.splice(position+1,history.length-position-1,source);
      if(history.length>40)history.shift();
      position=history.length-1;
    }
    renderPreview(source,title);
  }
  function update(){
    const source=editor.value;
    drafts.set(key,source);
    lines.textContent=Array.from({length:source.split('\n').length},(_,i)=>i+1).join('\n');lines.scrollTop=editor.scrollTop;
    clearTimeout(editTimer);editTimer=setTimeout(()=>{editTimer=undefined;recordPreview(source);},110);
  }
  function flushPreview(){
    if(editTimer===undefined)return false;
    clearTimeout(editTimer);editTimer=undefined;recordPreview(editor.value);return true;
  }
  back.onclick=()=>{flushPreview();if(position>0){position--;renderPreview(history[position]);}};
  reload.onclick=()=>{if(!flushPreview())renderPreview(history[position]);};
  function counters(){if(isRoom)$('#attempt-count').textContent=`المحاولات ${record.attempts} · التلميحات ${record.hints}`;}
  function mobilePane(wantPreview){$('#edit-pane').classList.toggle('pane-hidden',wantPreview);$('#preview-pane').classList.toggle('pane-hidden',!wantPreview);for(const [tab,selected] of [[$('#edit-tab'),!wantPreview],[$('#preview-tab'),wantPreview]]){tab.setAttribute('aria-pressed',selected);tab.classList.toggle('primary',selected);tab.classList.toggle('quiet',!selected);}}
  editor.addEventListener('input',update);editor.addEventListener('scroll',()=>lines.scrollTop=editor.scrollTop);
  $('#edit-tab').onclick=()=>mobilePane(false);$('#preview-tab').onclick=()=>mobilePane(true);
  const restoreDialog=$('#restore-dialog');
  function restoreTemplate(){
    editor.value=original;
    update();flushPreview();
    feedback.hidden=true;hint.hidden=true;
    notify('القالب الأصلي معروض الآن.');
  }
  $('#restore').onclick=()=>{
    if(editor.value===original)restoreTemplate();
    else restoreDialog.showModal();
  };
  $('#cancel-restore').onclick=()=>restoreDialog.close();
  $('#confirm-restore').onclick=()=>{restoreDialog.close();restoreTemplate();};
  if($('#video-demo'))$('#video-demo').onclick=()=>{if(editor.value.includes('src="/example.mp4"'))return;const example='  <video src="/example.mp4" poster="/codra-logo.png" width="300" controls></video>';editor.value=/<\/body\s*>/i.test(editor.value)?editor.value.replace(/<\/body\s*>/i,`${example}\n</body>`):`${editor.value}\n${example}`;update();mobilePane(true);};
  $('#hint-button').onclick=()=>{
    const issue=isRoom?assess(lesson,editor.value)[0]:null;
    hint.hidden=false;
    if(!isRoom){
      const tips=['شاهدي المعاينة بعد تغيير نص واحد. ما الذي تغيّر؟','راجعي قائمة الوسوم والخصائص أعلى المحرر، وحددي العنصر المرتبط بالمهمة.','قارني نتيجة التعديل مع هدف النشاط، ثم جرّبي تعديلًا واحدًا آخر.'];
      hint.textContent=`كودرا · ${tips[Math.min(practiceHints++,2)]}`;return;
    }
    if(!issue){hint.textContent='كودرا · راجعي المعاينة، ثم تحققي من محاولتكِ.';return;}
    const level=record.hintLevels[issue.id]??0;
    if(lastRule===issue.id&&level>=3&&lastHintLevel===3){hint.textContent='كودرا · جرّبي تعديلًا جديدًا أو اتجهي إلى المعلمة إذا استمر التعثر.';return;}
    const line=editor.value.split('\n').findIndex(text=>text.includes(issue.target));
    hint.textContent=`كودرا · ${level===0&&line>=0?`راجعي السطر ${line+1}. `:''}${issue.hints[Math.min(level,2)]}`;
    if(level<3){record.hintLevels[issue.id]=level+1;record.hints++;record.revision++;void queue({...record,seconds:elapsed(record)});}
    lastRule=issue.id;lastHintLevel=level+1;counters();
  };
  if(isRoom)$('#check').onclick=async event=>{
    const check=event.currentTarget;check.disabled=true;
    const issues=assess(lesson,editor.value);
    record.attempts++;record.revision++;record.outcome=issues.length?'needs_review':'passed';
    for(const issue of issues)record.errors[issue.id]=(record.errors[issue.id]??0)+1;
    if(!issues.length){record.seconds=elapsed(record);roomSince=0;record.certificateAt=new Date().toISOString();}
    const success=await queue({...record,seconds:elapsed(record)});
    if(!check.isConnected)return;
    counters();
    if(!issues.length&&success){move('certificate',{lesson});return;}
    if(!issues.length){record.outcome='needs_review';record.certificateAt=null;}
    feedback.hidden=false;feedback.className='feedback bad';feedback.textContent=issues.length?`أحسنتِ بالمحاولة. بقي ${issues.length} من متطلبات التحدي. يمكنكِ طلب تلميح من كودرا.`:'أتممتِ التحدي، لكن تعذّر حفظ النتيجة. حاولي التحقق مرة أخرى.';check.disabled=false;
  };
  update();flushPreview();counters();
}
function certificate(lesson, supplied, name, teacher=false){
  const record=supplied??records.get(lesson.id);
  if(!record?.certificateAt){move('lessons');return;}
  main.innerHTML=`<div class="wrap certificate-page"><article class="certificate">
    ${logo('certificate-logo')}
    <h1>شهادة اجتياز</h1><p class="certificate-label">نفخر بإنجاز الطالبة</p>
    <h2 class="student-name">${esc(name??student?.name)}</h2>
    <p class="certificate-lesson">لاجتيازها غرفة هروب درس <strong>${lesson.title}</strong></p>
    <p>أبدعتِ في التفكير واكتشاف الحلول. واصلي رحلتكِ البرمجية بثقة!</p>
    <div class="certificate-meta"><p><span>تاريخ الإنجاز</span><strong>${date(record.certificateAt)}</strong></p><div class="certificate-code"><span>رمز النجاح</span><bdi class="code">${lesson.code}</bdi></div><p><span>المعلمة</span><strong>عروب المالكي</strong></p></div>
  </article><div class="actions cert-actions no-print">${button('تنزيل الشهادة PDF','id="certificate-pdf"','success')}${teacher?button('العودة للوحة المعلمة','data-go="dashboard"'):button('العودة للدروس','data-go="lessons"')+button('بدء طالبة جديدة','data-go="reset"')}</div></div>`;
  $('#certificate-pdf').onclick=async event=>{
    const control=event.currentTarget;
    control.disabled=true;
    try{
      const file=await certificatePdf({name:name??student?.name,lesson:lesson.title,code:lesson.code,date:date(record.certificateAt)});
      if(control.isConnected)offerDownload(file,'codra-certificate.pdf','تنزيل الشهادة PDF');
    }catch{notify('تعذّر تجهيز الشهادة. أعيدي المحاولة.');}
    finally{control.disabled=false;}
  };
}
const header=['اسم الطالبة','الصف','الدرس','تاريخ الدخول','المحاولات','التلميحات','النتيجة','الزمن بالثواني','تاريخ الشهادة','رمز النجاح'];
const normalize=value=>String(value??'').trim().replace(/[\u064b-\u065f\u0670]/g,'').replace(/[أإآ]/g,'ا').replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).toLowerCase();
function filteredRecords(){
  const match=row=>(!filters.group||row.class_name===filters.group)&&(!filters.q||normalize(`${row.name} ${row.class_name}`).includes(normalize(filters.q)));
  return report.records.filter(row=>match(row)&&(!filters.lesson||row.lesson===Number(filters.lesson)));
}
function metrics(records){
  const passed=records.filter(row=>row.outcome==='passed'),hinted=passed.filter(row=>row.hints>0);
  const unique=new Map(records.map(row=>[`${normalize(row.name)}|${normalize(row.class_name)}`,row.class_name]));
  const classes=new Map();for(const group of unique.values())classes.set(group,(classes.get(group)??0)+1);
  const errors=new Map();
  for(const record of records){for(const [id,count] of Object.entries(JSON.parse(record.error_counts))){if(count>0){const label=lessonFor(record.lesson).rules.find(rule=>rule.id===id)?.label;if(label)errors.set(label,(errors.get(label)??0)+count);}}}
  const avg=(rows,key)=>rows.length?+(rows.reduce((sum,row)=>sum+row[key],0)/rows.length).toFixed(1):'—';
  const share=(count,total)=>total?`${Math.round(count*100/total)}٪`:'—';
  const review=records.filter(row=>row.outcome==='needs_review').length;
  return {
    cards:[
      {tone:'blue',label:'الطالبات المشاركات',value:unique.size},
      {tone:'blue',label:'متوسط زمن الإنجاز (ثانية)',value:avg(passed,'seconds')},
      {tone:'green',label:'نسبة اجتياز التحديات',value:share(passed.length,records.length)},
      {tone:'gold',label:'الشهادات الصادرة',value:records.filter(row=>row.certificate_at).length},
      {tone:'green',label:'من المجتازات دون تلميح',value:share(passed.length-hinted.length,passed.length)},
      {tone:'green',label:'من المجتازات بعد تلميح',value:share(hinted.length,passed.length)},
      {tone:'gold',label:'الغرف المجتازة',value:passed.length},
      {tone:'red',label:'متوسط المحاولات',value:avg(records.filter(row=>row.attempts>0),'attempts')},
    ],
    classes,errors:[...errors].sort((a,b)=>b[1]-a[1]),
    progress:[['مجتاز',passed.length,'green'],['تحتاج مراجعة',review,'red'],['قيد المحاولة',records.length-passed.length-review,'gold']],
  };
}
function bars(title,rows,tone,empty){
  const max=rows.reduce((largest,[,count])=>Math.max(largest,count),1);
  return `<article class="panel chart chart-${tone}"><h3>${title}</h3>${rows.length?`<ul class="chart-bars">${rows.map(([label,count])=>`<li><div class="bar-label"><span>${esc(label)}</span><strong>${count}</strong></div><div class="bar-track" aria-hidden="true"><span style="--bar-size:${count/max*100}%"></span></div></li>`).join('')}</ul>`:`<p class="chart-empty subtle">${empty}</p>`}</article>`;
}
function progressChart(rows){
  const total=rows.reduce((sum,[,count])=>sum+count,0);
  const passed=total?rows[0][1]/total*100:0, review=total?(rows[0][1]+rows[1][1])/total*100:0;
  return `<article class="panel chart chart-green"><h3>نتائج غرف الهروب</h3><div class="chart-breakdown"><div class="chart-ring ${total?'':'is-empty'}" style="--passed:${passed}%;--review:${review}%" aria-hidden="true"><span><strong>${total}</strong><small>تحدٍ</small></span></div><ul class="chart-legend">${rows.map(([label,count,tone])=>`<li class="tone-${tone}"><i aria-hidden="true"></i><span>${label}</span><strong>${count}</strong></li>`).join('')}</ul></div></article>`;
}

function rowValues(row){const lesson=lessonFor(row.lesson);return [row.name,row.class_name,lesson.title,date(row.started_at,true),row.attempts,row.hints,outcomeLabel[row.outcome],row.seconds,date(row.certificate_at),row.certificate_at?lesson.code:'—'];}
function dashboard(){
  if(!report)return;
  main.innerHTML=`<div class="wrap dashboard-page"><header class="dashboard-heading"><div><span class="eyebrow">كودرا · تقارير التعلّم</span><h1>لوحة تحكم المعلمة</h1></div><p id="report-updated"></p></header><form class="panel no-print" id="filters" aria-label="تصفية السجلات"><div class="filter-grid"><label>البحث بالاسم أو الصف<input name="q" placeholder="ابحثي عن طالبة"></label><label>الصف<select name="group"></select></label><label>الدرس<select name="lesson"><option value="">جميع الدروس</option>${lessons.map(lesson=>`<option value="${lesson.id}">${lesson.title}</option>`).join('')}</select></label></div><div class="actions">${button('تحديث','id="refresh-report"')}${button('تصدير PDF','id="report-pdf"')}${button('تصدير Excel','id="xlsx"')}${button('خروج المعلمة','id="teacher-logout"')}</div></form><div id="report-content"></div></div>`;
  const form=$('#filters');form.q.value=filters.q;form.lesson.value=filters.lesson;
  form.onsubmit=event=>{event.preventDefault();void refreshReport();};
  form.oninput=()=>{filters={q:form.q.value,group:form.group.value,lesson:form.lesson.value};renderReport();};
  $('#refresh-report').onclick=()=>refreshReport();
  const exportRows=()=>filteredRecords().map(rowValues);
  $('#xlsx').onclick=()=>{
    try{offerDownload(spreadsheet([header,...exportRows()]),'codra-results.xlsx','تنزيل تقرير Excel');}
    catch{notify('تعذّر تجهيز تقرير Excel. أعيدي المحاولة.');}
  };
  $('#report-pdf').onclick=()=>{
    try{offerDownload(reportPdf(header,exportRows()),'codra-results.pdf','تنزيل تقرير PDF');}
    catch{notify('تعذّر تجهيز تقرير PDF. أعيدي المحاولة.');}
  };
  $('#teacher-logout').onclick=async()=>{try{await request('/api/teacher/logout','POST',{});}catch{notify('أغلقتِ اللوحة على الجهاز. اتصلي بالإنترنت لإنهاء جلسة المعلمة من الخادم.');}setTeacherSession(null);report=null;move('home');};
  renderReport();
}
function renderReport(){
  if(screen!=='dashboard'||!report)return;
  $('#report-updated').textContent=`آخر تحديث ${date(report.updatedAt,true)}${navigator.onLine?'':' · عرض آخر بيانات متزامنة'}`;
  const select=$('#filters').group;
  const groups=new Set(report.records.map(row=>row.class_name));
  if(filters.group&&!groups.has(filters.group))filters.group='';
  const options='<option value="">جميع الصفوف</option>'+[...groups].sort().map(group=>`<option value="${esc(group)}">${esc(group)}</option>`).join('');
  if(select.dataset.options!==options){select.innerHTML=options;select.dataset.options=options;select.value=filters.group;}
  const records=filteredRecords(),numbers=metrics(records);
  $('#report-content').innerHTML=`
    <section class="section-title"><h2>نظرة عامة</h2></section>
    <div class="analysis-grid">${numbers.cards.map(({tone,label,value})=>`<article class="metric tone-${tone}"><span>${label}</span><strong>${value}</strong></article>`).join('')}</div>
    <div class="charts-grid">
      ${bars('المشاركات حسب الصف',[...numbers.classes],'blue','لا توجد مشاركات مطابقة.')}
      ${progressChart(numbers.progress)}
      ${bars('أكثر الأخطاء شيوعًا',numbers.errors,'red','لا توجد أخطاء مسجّلة.')}
    </div>
    <div class="section-title"><h2>سجلات الدروس</h2><span class="subtle">${records.length} سجل</span></div>
    ${records.length?`<div class="table-wrap" tabindex="0" aria-label="سجلات الدروس"><table><thead><tr>${header.map(name=>`<th scope="col">${name}</th>`).join('')}<th scope="col" class="table-action">الإجراءات</th></tr></thead><tbody>${records.map(row=>`<tr>${rowValues(row).map((value,index)=>`<td>${index===6?`<span class="record-status ${row.outcome}">${esc(value)}</span>`:esc(value)}</td>`).join('')}<td class="table-action">${button('تعديل',`data-teacher="edit" data-id="${row.id}"`)} ${row.certificate_at?button('الشهادة',`data-teacher="cert" data-id="${row.id}"`):''} ${button('حذف',`data-teacher="delete" data-id="${row.id}"`,'danger')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="panel subtle">لا توجد سجلات مطابقة.</p>'}`;
}
async function refreshReport(showErrors=true){
  try{const next=await request('/api/teacher/report');report=next;renderReport();}
  catch(error){if(error.status===401){report=null;move('home');void teacherLogin();}else if(showErrors)notify(error.message);}
}
async function teacherLogin(){
  if(!navigator.onLine){if(report)move('dashboard');else notify('يلزم الاتصال أولًا لتسجيل دخول المعلمة.');return;}
  try{
    const status=await request('/api/teacher/status');
    if(status.authenticated){report=await request('/api/teacher/report');move('dashboard');return;}
    setTeacherSession(null);
    teacherDialog.innerHTML=`<form id="teacher-form"><div class="dialog-heading"><h2 id="teacher-title">${status.configured?'دخول المعلمة':'إعداد دخول المعلمة'}</h2>${button('إغلاق','data-close="teacher-dialog"')}</div>${status.configured?'':'<p class="subtle">اختاري كلمة مرور للوحة المعلمة. سيتم حفظ بيانات التحقق للاستخدام لاحقًا.</p>'}${!status.configured&&status.requiresSetupKey?'<label>رمز الإعداد لأول مرة<input name="setupKey" type="password" required autocomplete="off"></label>':''}<label>كلمة المرور<input name="password" type="password" required minlength="10" maxlength="128" autocomplete="${status.configured?'current-password':'new-password'}"></label>${status.configured?'':'<label>تأكيد كلمة المرور<input name="confirmation" type="password" required autocomplete="new-password"></label>'}<p class="error" id="teacher-error" role="alert"></p><button class="btn primary" type="submit">${status.configured?'دخول':'حفظ والدخول'}</button></form>`;
    teacherDialog.showModal();
    $('#teacher-form').onsubmit=async event=>{
      event.preventDefault();const form=event.currentTarget,error=$('#teacher-error'),password=form.elements.password.value;
      if(form.elements.confirmation&&password!==form.elements.confirmation.value){error.textContent='كلمتا المرور غير متطابقتين.';return;}
      const submit=form.querySelector('[type=submit]');submit.disabled=true;
      try{
        const login=await request('/api/teacher/login','POST',{password,setupKey:form.elements.setupKey?.value.trim(),tabSession:true});
        try{report=await request('/api/teacher/report');}
        catch(reason){
          if(reason.status!==401||!isSessionToken(login.sessionToken))throw reason;
          setTeacherSession(login.sessionToken);
          report=await request('/api/teacher/report');
        }
        form.reset();teacherDialog.close();move('dashboard');
      }
      catch(reason){error.textContent=reason.message;}finally{submit.disabled=false;}
    };
  }catch(error){notify(error.message);}
}
async function teacherAction(action,id){
  const row=report?.records.find(record=>record.id===id);
  if(!row)return;
  if(action==='cert'){move('certificate',{lesson:lessonFor(row.lesson),record:{certificateAt:row.certificate_at},name:row.name,teacher:true});return;}
  if(!navigator.onLine){notify('يلزم الاتصال لتعديل السجلات أو حذفها.');return;}
  if(action==='delete'){
    teacherDialog.innerHTML=`<form id="delete-record" aria-describedby="delete-description"><h2 id="teacher-title">حذف سجل الدرس</h2><p id="delete-description" class="subtle">احذفي سجل «${esc(row.name)}» في درس «${esc(lessonFor(row.lesson).title)}». تبقى سجلاتها في الدروس الأخرى محفوظة.</p><p class="error" id="delete-error" role="alert"></p><div class="actions dialog-actions">${button('إلغاء','data-close="teacher-dialog" autofocus')}<button type="submit" class="btn danger">حذف السجل</button></div></form>`;
    teacherDialog.showModal();
    $('#delete-record').onsubmit=async event=>{
      event.preventDefault();
      const submit=event.currentTarget.querySelector('[type="submit"]'),error=$('#delete-error');
      submit.disabled=true;error.textContent='';
      try{
        await request('/api/teacher/record','DELETE',{visitId:row.visit_id,lesson:row.lesson});
        report.records=report.records.filter(record=>record.id!==row.id);
      }catch(reason){error.textContent=reason.message;return;}
      finally{submit.disabled=false;}
      teacherDialog.close();renderReport();notify('تم حذف سجل الدرس.');
      await refreshReport(false);
    };
    return;
  }
  teacherDialog.innerHTML=`<form id="edit-student"><div class="dialog-heading"><h2 id="teacher-title">تعديل بيانات الطالبة</h2>${button('إغلاق','data-close="teacher-dialog"')}</div><p class="subtle">ينطبق التعديل على جميع دروس هذه الجلسة.</p><label>اسم الطالبة<input name="name" value="${esc(row.name)}" maxlength="100" required></label><label>الصف<input name="group" value="${esc(row.class_name)}" maxlength="40" required></label><p class="error" id="edit-error" role="alert"></p><button class="btn primary" type="submit">حفظ</button></form>`;
  teacherDialog.showModal();
  $('#edit-student').onsubmit=async event=>{event.preventDefault();const values=new FormData(event.currentTarget);try{await request('/api/teacher/student','PATCH',{visitId:row.visit_id,name:values.get('name'),group:values.get('group')});teacherDialog.close();await refreshReport();}catch(error){$('#edit-error').textContent=error.message;}};
}
$('#student-form').onsubmit=async event=>{
  event.preventDefault();const form=event.currentTarget,values=new FormData(form),name=values.get('name').trim().replace(/\s+/gu,' '),group=values.get('group').trim();
  if(name.split(' ').length<3||!group){$('#student-error').textContent='اكتبي اسمكِ الثلاثي والصف.';return;}
  const submit=form.querySelector('[type=submit]');submit.disabled=true;
  if(!globalThis.crypto?.randomUUID){submit.disabled=false;$('#student-error').textContent='افتحي المنصة عبر الرابط الآمن لتتمكني من حفظ تقدمكِ.';return;}
  student={id:crypto.randomUUID(),name,group,startedAt:new Date().toISOString()};
  if(await queue()){entry.close();form.reset();$('#student-error').textContent='';move('lessons');}else{student=null;$('#student-error').textContent='تعذّر حفظ الجلسة. تحققي من إعدادات تخزين المتصفح.';}
  submit.disabled=false;
};
$('#download-dialog').addEventListener('close',()=>{
  const link=$('#download-link'),url=link.getAttribute('href');
  if(url){link.removeAttribute('href');setTimeout(()=>URL.revokeObjectURL(url),1000);}
});
$('#teacher-open').onclick=()=>{void teacherLogin();};
document.addEventListener('click',event=>{
  const control=event.target.closest('button');if(!control)return;
  const {go,lesson,teacher,id,close}=control.dataset;
  if(close){document.getElementById(close)?.close();return;}
  if(teacher){void teacherAction(teacher,id);return;}
  if(go==='begin'){if(student)move('lessons');else entry.showModal();}
  else if(go==='reset'){
    move('home');
    student=null;
    records.clear();
    drafts.clear();
    $('#student-form').reset();
    $('#student-error').textContent='';
    entry.showModal();
    $('#student-form').elements.name.focus();
  }else if(go==='home')move(student?'lessons':'home');
  else if(go==='dashboard'&&report)move('dashboard');
  else if(student&&['lessons','practice','room','certificate'].includes(go))move(go,{lesson:lessonFor(lesson)});
});
addEventListener('online',()=>{paintConnection();void sync();if(screen==='dashboard')void refreshReport(false);});
addEventListener('offline',()=>{paintConnection();if(screen==='dashboard')renderReport();});
addEventListener('focus',()=>void sync());
setInterval(()=>void sync(),12000);
if('serviceWorker' in navigator){
  navigator.serviceWorker.addEventListener('message',event=>{if(event.data?.type==='codra-synced')void sync();});
  navigator.serviceWorker.register('/sw.js',{type:'module',updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(()=>{offlineReady=true;paintConnection();}).catch(()=>paintConnection());
}
move('home');paintConnection();void sync();
