import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startLocal} from '../server/local.mjs';
import {spreadsheet} from '../public/xlsx.js';

const sampleVisit=(id,name,group)=>({id,name,group,startedAt:'2026-12-05T07:00:00.000Z'});
const sampleProgress={lesson:1,revision:3,attempts:2,hints:1,outcome:'passed',seconds:70,certificateAt:'2026-12-05T07:01:10.000Z',errors:{heading:1}};

test('two devices share a protected report and retries cannot recreate or duplicate results',async()=>{
  const {server,url}=await startLocal({file:':memory:',port:0,setupKey:'integration-test-only'});
  const send=(path,method='GET',body,cookie)=>fetch(`${url}${path}`,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});
  try{
    assert.equal((await send('/api/teacher/report')).status,401);
    assert.equal((await send('/api/teacher/login','POST',{password:'testing-password-only'})).status,403);
    const login=await send('/api/teacher/login','POST',{password:'testing-password-only',setupKey:'integration-test-only'});
    assert.equal(login.status,200);
    const cookie=login.headers.get('set-cookie').split(';')[0];
    const first=sampleVisit(crypto.randomUUID(),'طالبة وهمية أولى','1/1'),second=sampleVisit(crypto.randomUUID(),'طالبة وهمية ثانية','1/2');
    const A={visit:first,progress:sampleProgress},B={visit:second,progress:{...sampleProgress,lesson:2,hints:0}},C={visit:first,progress:{...sampleProgress,lesson:3}};
    const entryOnly=sampleVisit(crypto.randomUUID(),'طالبة لم تبدأ الدرس','1/9');
    assert.equal((await send('/api/sync','POST',{items:[{visit:entryOnly},A]})).status,200);
    assert.equal((await send('/api/sync','POST',{items:[B,A,C]})).status,200);
    const report=await (await send('/api/teacher/report','GET',null,cookie)).json();
    assert.equal(report.visits.length,2);assert.equal(report.records.length,3);
    assert.equal(report.records.find(row=>row.lesson===1).attempts,2);
    assert.equal((await send('/api/teacher/student','PATCH',{visitId:first.id,name:'اسم تدريبي معدل',group:'1/3'},cookie)).status,200);
    await send('/api/sync','POST',{items:[A]});
    const edited=await (await send('/api/teacher/report','GET',null,cookie)).json();
    assert.equal(edited.records.find(row=>row.lesson===1).class_name,'1/3');
    assert.equal((await send('/api/teacher/record','DELETE',{visitId:first.id,lesson:1},cookie)).status,200);
    await send('/api/sync','POST',{items:[A]});
    const remaining=await (await send('/api/teacher/report','GET',null,cookie)).json();
    assert.deepEqual(remaining.records.map(row=>row.lesson).sort(),[2,3]);
    assert.equal(remaining.records.find(row=>row.lesson===3).visit_id,first.id);
    for(const row of remaining.records)assert.equal((await send('/api/teacher/record','DELETE',{visitId:row.visit_id,lesson:row.lesson},cookie)).status,200);
    const empty=await (await send('/api/teacher/report','GET',null,cookie)).json();
    assert.deepEqual(empty.records,[]);
    assert.deepEqual(empty.visits,[]);
    await send('/api/teacher/logout','POST',{},cookie);
    assert.equal((await send('/api/teacher/report','GET',null,cookie)).status,401);
    assert.equal((await send('/api/teacher/login','POST',{password:'testing-password-only'})).status,200);
    const sw=await (await send('/sw.js')).text();
    const paths=sw.match(/const assets=\[([^\]]+)\]/)[1].match(/'[^']+'/g).map(s=>s.slice(1,-1));
    for(const path of paths)assert.equal((await send(path)).status,200,path);
  }finally{await new Promise(resolve=>server.close(resolve));}
});

test('Excel export is an OOXML ZIP with formula-like data as text',async()=>{
  const bytes=Buffer.from(await spreadsheet([['الطالبة','المحاولات'],['=1+1',2]]).arrayBuffer());
  assert.equal(bytes.readUInt32LE(0),0x04034b50);
  assert.ok(bytes.includes('xl/worksheets/sheet1.xml'));
  assert.ok(bytes.includes('<t xml:space="preserve">=1+1</t>'));
});

test('teacher can open the dashboard and sign out when the browser blocks cookies',async()=>{
  const {server,url}=await startLocal({file:':memory:',port:0,setupKey:'cookie-free-test'});
  const send=(path,{method='GET',body,session,cookie}={})=>fetch(`${url}/api/teacher/${path}`,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(session?{'X-Codra-Session':session}:{}),...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const password='cookie-free-password';
  try{
    const setup=await send('login',{method:'POST',body:{password,setupKey:'cookie-free-test'}});
    assert.equal(setup.status,200);
    assert.equal((await setup.json()).sessionToken,undefined);
    const wrong=await send('login',{method:'POST',body:{password:'wrong-password-for-test',tabSession:true}});
    assert.equal(wrong.status,401);
    assert.equal((await wrong.json()).sessionToken,undefined);
    const login=await send('login',{method:'POST',body:{password,tabSession:true}});
    assert.equal(login.status,200);
    assert.equal(login.headers.get('cache-control'),'no-store');
    const session=(await login.json()).sessionToken;
    const cookie=login.headers.get('set-cookie').split(';')[0];
    assert.match(session,/^[a-f0-9]{64}$/);
    assert.equal((await send('report')).status,401);
    assert.equal((await (await send('status',{session})).json()).authenticated,true);
    const report=await send('report',{session});
    assert.equal(report.status,200);
    assert.deepEqual((await report.json()).records,[]);
    assert.equal((await send('report',{session:'0'.repeat(64)})).status,401);
    assert.equal((await send('logout',{method:'POST',body:{},session})).status,200);
    assert.equal((await send('report',{session})).status,401);
    assert.equal((await send('report',{cookie})).status,401);
  }finally{await new Promise(resolve=>server.close(resolve));}
});
