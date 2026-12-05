const validId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const validErrors = {1:['title','heading','paragraph'],2:['list','link','image'],3:['email','label','checkbox']};
const sessionLife = 8 * 60 * 60 * 1000;
const json = (body,status=200,headers={}) => new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
const clean = (x,max) => typeof x==='string' ? x.trim().replace(/\s+/gu,' ').slice(0,max) : '';
const number = (x,max) => Number.isInteger(x) && x>=0 && x<=max;
const asISO = x => typeof x==='string'&&x.length<=30&&Number.isFinite(Date.parse(x)) ? new Date(x).toISOString() : null;
const bytes = new TextEncoder();
const hex = x => Array.from(new Uint8Array(x),n=>n.toString(16).padStart(2,'0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const sha = async text => hex(await crypto.subtle.digest('SHA-256',bytes.encode(text)));
const equal = (left,right) => {
  if(left.length!==right.length)return false;
  let difference=0;
  for(let i=0;i<left.length;i++)difference|=left.charCodeAt(i)^right.charCodeAt(i);
  return difference===0;
};
async function passwordDigest(password,salt){
  const key=await crypto.subtle.importKey('raw',bytes.encode(password),'PBKDF2',false,['deriveBits']);
  let state=bytes.encode(salt);
  for(let i=0;i<6;i++)state=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:state,iterations:100000},key,256));
  return hex(state);
}
function tokenFrom(request){
  const tabToken=request.headers.get('X-Codra-Session');
  if(tabToken!==null)return /^[a-f0-9]{64}$/.test(tabToken)?tabToken:undefined;
  return request.headers.get('Cookie')?.match(/(?:^|;\s*)codra_teacher=([a-f0-9]{64})(?:;|$)/)?.[1];
}
function cookie(request,value,age){return `codra_teacher=${value}; HttpOnly; SameSite=Strict; Path=/api/teacher; Max-Age=${age}${new URL(request.url).protocol==='https:'?'; Secure':''}`;}
async function authorized(request,db){
  const token=tokenFrom(request);
  return token && Boolean(await db.prepare('SELECT 1 FROM teacher_sessions WHERE digest=? AND expires_at>?').bind(await sha(token),Date.now()).first());
}
async function startSession(request,db,includeTabToken){
  const now=Date.now(),token=random();
  await db.batch([db.prepare('DELETE FROM teacher_sessions WHERE expires_at<=?').bind(now),db.prepare('INSERT INTO teacher_sessions VALUES (?,?)').bind(await sha(token),now+sessionLife)]);
  return json({ok:true,...(includeTabToken?{sessionToken:token}:{})},200,{'Set-Cookie':cookie(request,token,sessionLife/1000)});
}
async function readBody(request){
  if(!request.headers.get('Content-Type')?.startsWith('application/json')) return null;
  const reader=request.body?.getReader();
  if(!reader)return null;
  const decoder=new TextDecoder();let length=0,text='';
  for(;;){const part=await reader.read();if(part.done)break;length+=part.value.length;if(length>24576){await reader.cancel();return null;}text+=decoder.decode(part.value,{stream:true});}
  try{return JSON.parse(text+decoder.decode());}catch{return null;}
}
async function sync(request,db){
  const body=await readBody(request);
  if(!Array.isArray(body?.items)||body.items.length<1||body.items.length>20)return json({error:'invalid'},400);
  const now=new Date().toISOString(),statements=[];
  for(const item of body.items){
    const visit=item?.visit, progress=item?.progress;
    if(!visit||typeof visit.id!=='string'||!validId.test(visit.id)||!asISO(visit.startedAt)||!clean(visit.name,100)||!clean(visit.group,40))return json({error:'invalid'},400);
    statements.push(db.prepare('INSERT INTO visits VALUES (?,?,?,?,?) ON CONFLICT(id) DO NOTHING').bind(visit.id,clean(visit.name,100),clean(visit.group,40),asISO(visit.startedAt),now));
    if(!progress)continue;
    if(![1,2,3].includes(progress.lesson)||!number(progress.revision,100000)||!number(progress.attempts,10000)||!number(progress.hints,30000)||!number(progress.seconds,172800)||!['started','needs_review','passed'].includes(progress.outcome)||!progress.errors||typeof progress.errors!=='object')return json({error:'invalid'},400);
    const certificate=asISO(progress.certificateAt);
    if(progress.outcome==='passed'&&(!certificate||!progress.attempts))return json({error:'invalid'},400);
    const counts={};
    for(const key of validErrors[progress.lesson])if(number(progress.errors[key],progress.attempts))counts[key]=progress.errors[key];
    statements.push(db.prepare(`INSERT INTO progress (id,visit_id,lesson,revision,attempts,hints,outcome,seconds,certificate_at,error_counts,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,attempts=excluded.attempts,hints=excluded.hints,outcome=excluded.outcome,seconds=excluded.seconds,certificate_at=excluded.certificate_at,error_counts=excluded.error_counts,updated_at=excluded.updated_at
      WHERE progress.deleted_at IS NULL AND progress.outcome<>'passed' AND progress.revision<excluded.revision`)
      .bind(`${visit.id}:${progress.lesson}`,visit.id,progress.lesson,progress.revision,progress.attempts,progress.hints,progress.outcome,progress.seconds,progress.outcome==='passed'?certificate:null,JSON.stringify(counts),now));
  }
  await db.batch(statements);
  return json({ok:true});
}
export async function api(request,env){
  const url=new URL(request.url),path=url.pathname,method=request.method,db=env.DB;
  if(!db)return json({error:'storage_unavailable'},503);
  const origin=request.headers.get('Origin');
  if(!['GET','HEAD'].includes(method)&&((origin&&origin!==url.origin)||request.headers.get('Sec-Fetch-Site')==='cross-site'))return json({error:'forbidden'},403);
  if(path==='/api/sync'&&method==='POST')return sync(request,db);
  if(!path.startsWith('/api/teacher/'))return json({error:'unknown'},404);
  if(path==='/api/teacher/status'&&method==='GET'){
    return json({configured:Boolean(await db.prepare('SELECT 1 FROM teacher_config WHERE id=1').first()),authenticated:Boolean(await authorized(request,db)),requiresSetupKey:!env.CODRA_PRIVATE_SETUP});
  }
  if(path==='/api/teacher/login'&&method==='POST'){
    const form=await readBody(request);
    if(typeof form?.password!=='string'||form.password.length<10||form.password.length>128)return json({error:'password_length'},400);
    const config=await db.prepare('SELECT * FROM teacher_config WHERE id=1').first();
    if(!config){
      const secret=env.CODRA_SETUP_KEY;
      const privateOwner=env.CODRA_PRIVATE_SETUP==='1'&&Boolean(request.headers.get('oai-authenticated-user-id'));
      if(!privateOwner&&(!secret||typeof form.setupKey!=='string'||!equal(await sha(form.setupKey),await sha(secret))))return json({error:'setup_required'},403);
    }
    const now=Date.now(),windowStart=now-10*60*1000;
    const limit=await db.prepare(`INSERT INTO login_limits VALUES(1,?,1) ON CONFLICT(id) DO UPDATE SET attempts=CASE WHEN window_start<? THEN 1 ELSE attempts+1 END,window_start=CASE WHEN window_start<? THEN excluded.window_start ELSE window_start END RETURNING attempts`).bind(now,windowStart,windowStart).first();
    if(limit.attempts>15)return json({error:'too_many'},429);
    if(!config){
      const salt=random(),digest=await passwordDigest(form.password,salt);
      const saved=await db.prepare('INSERT INTO teacher_config VALUES (1,?,?) ON CONFLICT(id) DO NOTHING').bind(digest,salt).run();
      if(!saved.meta.changes)return json({error:'already_setup'},409);
    }else if(!equal(await passwordDigest(form.password,config.salt),config.password_digest))return json({error:'wrong_password'},401);
    await db.prepare('DELETE FROM login_limits WHERE id=1').run();
    return startSession(request,db,form.tabSession===true);
  }
  if(!await authorized(request,db))return json({error:'teacher_required'},401);
  if(path==='/api/teacher/logout'&&method==='POST'){
    await db.prepare('DELETE FROM teacher_sessions WHERE digest=?').bind(await sha(tokenFrom(request))).run();
    return json({ok:true},200,{'Set-Cookie':cookie(request,'',0)});
  }
  if(path==='/api/teacher/report'&&method==='GET'){
    const results=await db.batch([
      db.prepare('SELECT v.id,v.name,v.class_name,v.started_at FROM visits v WHERE EXISTS(SELECT 1 FROM progress p WHERE p.visit_id=v.id AND p.deleted_at IS NULL) ORDER BY v.started_at DESC'),
      db.prepare('SELECT p.*,v.name,v.class_name,v.started_at FROM progress p JOIN visits v ON p.visit_id=v.id WHERE p.deleted_at IS NULL ORDER BY p.updated_at DESC'),
    ]);
    return json({visits:results[0].results,records:results[1].results,updatedAt:new Date().toISOString()});
  }
  if(path==='/api/teacher/student'&&method==='PATCH'){
    const form=await readBody(request);
    if(typeof form?.visitId!=='string'||!validId.test(form.visitId)||!clean(form.name,100)||!clean(form.group,40))return json({error:'invalid'},400);
    await db.prepare('UPDATE visits SET name=?,class_name=?,updated_at=? WHERE id=?').bind(clean(form.name,100),clean(form.group,40),new Date().toISOString(),form.visitId).run();
    return json({ok:true});
  }
  if(path==='/api/teacher/record'&&method==='DELETE'){
    const form=await readBody(request);
    if(typeof form?.visitId!=='string'||!validId.test(form.visitId)||![1,2,3].includes(form.lesson))return json({error:'invalid'},400);
    await db.prepare('UPDATE progress SET deleted_at=? WHERE id=?').bind(new Date().toISOString(),`${form.visitId}:${form.lesson}`).run();
    return json({ok:true});
  }
  return json({error:'unknown'},404);
}
