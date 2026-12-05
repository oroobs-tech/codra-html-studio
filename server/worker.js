import {api} from './api.js';
import {assets} from './assets.js';

const headers = {
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'same-origin',
  'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; connect-src 'self'; frame-src 'self' about:; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'",
};
export default {
  async fetch(request,env){
    try{
      const path=new URL(request.url).pathname;
      if(path.startsWith('/api/'))return await api(request,env);
      const asset=assets[path==='/'?'/index.html':path];
      if(!asset||!['GET','HEAD'].includes(request.method))return new Response('Not found',{status:404});
      const [type,data]=asset;
      const body=typeof data==='string'?Uint8Array.fromBase64(data):data;
      return new Response(request.method==='HEAD'?null:body,{headers:{...headers,'Content-Type':type,'Cache-Control':'no-cache'}});
    }catch{
      return new Response(JSON.stringify({error:'unavailable'}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
    }
  },
};
