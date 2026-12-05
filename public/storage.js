let opening;
function db(){
  opening??=new Promise((resolve,reject)=>{
    const request=indexedDB.open('codra-offline',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('pending',{keyPath:'key'});
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  return opening;
}
async function transact(mode,action){
  const connection=await db();
  return new Promise((resolve,reject)=>{
    const tx=connection.transaction('pending',mode),result=action(tx.objectStore('pending'));
    tx.oncomplete=()=>resolve(result?.result);
    tx.onabort=()=>reject(tx.error);
  });
}
export function enqueue(key,item){return transact('readwrite',store=>store.put({key,item,version:crypto.randomUUID()}));}
export function pending(){return transact('readonly',store=>store.getAll());}
export function acknowledge(entries){return transact('readwrite',store=>{
  for(const entry of entries){const request=store.get(entry.key);request.onsuccess=()=>{if(request.result?.version===entry.version)store.delete(entry.key);};}
});}
