import {mkdir,readFile,readdir,writeFile,rm} from 'node:fs/promises';
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',jpg:'image/jpeg',png:'image/png',mp4:'video/mp4',webmanifest:'application/manifest+json'};
await rm('dist',{force:true,recursive:true});
await mkdir('dist/server',{recursive:true});
const files=Object.fromEntries(await Promise.all((await readdir('public')).map(async name=>['/'+name,[types[name.split('.').at(-1)],(await readFile('public/'+name)).toString('base64')]])));
const api=(await readFile('server/api.js','utf8')).replace('export async function api','async function api');
const worker=(await readFile('server/worker.js','utf8')).replace(/^import[^\n]*\n/gm,'').replace('Uint8Array.fromBase64(data)',"Uint8Array.from(atob(data),char=>char.charCodeAt(0))");
await writeFile('dist/server/index.js',`const assets=${JSON.stringify(files)};\n${api}\n${worker}`);

