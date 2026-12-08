import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises';
import './restore-schools.mjs';
import {zipSync,strToU8} from 'fflate';
const files={};
async function add(path){const bytes=await readFile(path);files[`gr-click/${path}`]=new Uint8Array(bytes)}
async function walk(path){for(const e of await readdir(path,{withFileTypes:true})){if(e.name.startsWith('.'))continue;const p=`${path}/${e.name}`;if(e.isDirectory())await walk(p);else if(/\.(tsx?|css|json|js|mjs|py|sql|ya?ml|gz)$/.test(e.name))await add(p)}}
for(const path of ['src','api','server','scripts','supabase','data','.github/workflows'])await walk(path);
for(const path of ['package.json','package-lock.json','tsconfig.json','index.html','README.md','.gitignore','vercel.json','vite.config.ts','public/schools.json'])await add(path);
files['gr-click/SOURCE.txt']=strToU8('GR CLICK source snapshot. Generated from the deployed source during npm run build.\n');
await mkdir('public',{recursive:true});await writeFile('public/gr-click-source.zip',zipSync(files,{level:6}));console.log(`Packaged ${Object.keys(files).length} source files`);
