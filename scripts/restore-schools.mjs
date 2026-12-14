import {readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
await mkdir('public',{recursive:true});
const snapshot=gunzipSync(await readFile('data/schools.json.gz'));
if(JSON.parse(snapshot.toString('utf8')).schools.length!==12004)throw Error('School snapshot count mismatch');
await writeFile('public/schools.json',snapshot);

// Remove the legacy archive from existing checkouts before public assets are built.
await rm('public/gr-click-source.zip',{force:true});
