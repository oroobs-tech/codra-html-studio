import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {Readable} from 'node:stream';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {parseArgs} from 'node:util';

export async function startLocal({file=process.env.CODRA_DB_PATH||'codra.sqlite',port=Number(process.env.PORT||8787),host=process.env.CODRA_HOST||'127.0.0.1',setupKey=process.env.CODRA_SETUP_KEY||randomBytes(8).toString('hex')}={}){
  const DB=createDatabase(file,await readFile(new URL('../drizzle/0000_codra.sql',import.meta.url),'utf8'));
  const worker=(await import('../dist/server/index.js')).default;
  const server=createServer(async(req,res)=>{
    try{
      const origin=process.env.CODRA_ORIGIN || `http://${req.headers.host}`;
      const url=`${origin}${req.url}`;
      const options={method:req.method,headers:req.headers};
      if(!['GET','HEAD'].includes(req.method))Object.assign(options,{body:Readable.toWeb(req),duplex:'half'});
      const result=await worker.fetch(new Request(url,options),{DB,CODRA_SETUP_KEY:setupKey});
      res.writeHead(result.status,Object.fromEntries(result.headers));
      if(result.body)Readable.fromWeb(result.body).pipe(res);else res.end();
    }catch{res.writeHead(500).end();}
  });
  await new Promise((done,fail)=>server.once('error',fail).listen(port,host,done));
  server.on('close',()=>DB.close());
  return {server,url:`http://${host==='0.0.0.0'?'127.0.0.1':host}:${server.address().port}`,setupKey};
}
function createDatabase(file,schema){
  const sqlite=new DatabaseSync(file);
  sqlite.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;');sqlite.exec(schema);
  const prepare=sql=>{
    const statement=sqlite.prepare(sql),get=args=>({results:statement.all(...args)});
    const bound=(...args)=>({first:()=>statement.get(...args),run:()=>({meta:statement.run(...args)}),all:()=>get(args),execute:()=>/^(SELECT|WITH|PRAGMA)/i.test(sql.trim())?get(args):({meta:statement.run(...args)})});
    return {...bound(),bind:bound};
  };
  return {prepare,batch(ops){sqlite.exec('BEGIN');try{const result=ops.map(op=>op.execute());sqlite.exec('COMMIT');return result;}catch(error){sqlite.exec('ROLLBACK');throw error;}},close:()=>sqlite.close()};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const cwd=fileURLToPath(new URL('..',import.meta.url));
  execFileSync(process.execPath,['scripts/build.mjs'],{cwd,stdio:'inherit'});
  const {values}=parseArgs({options:{host:{type:'string'},port:{type:'string'},strictPort:{type:'boolean'}}});
  const local=await startLocal({host:values.host,port:values.port===undefined?undefined:Number(values.port)});
  console.log(`Codra: ${local.url}\nOne-time teacher setup key: ${local.setupKey}`);
}
