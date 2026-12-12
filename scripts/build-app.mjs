import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const require = createRequire(import.meta.url);
const hash = bytes => createHash('sha256').update(bytes.toString('utf8').replace(/\r\n/g,'\n')).digest('hex');
const indexFile = 'public/index.html';
const manifestFile = 'public/app.bundle.meta.json';
const assetPattern = /((?:href|src)=")(\/[\w/.-]+\.(?:js|css))(?:\?v=[^"]*)?"/g;
const index = readFileSync(indexFile,'utf8');
const embeddedEntries=['plan-ui','plan-editor','plan-preview'].map(name=>'public/'+name+'/index.html');
const embeddedModules=['public/plan-ui/management-model.js','public/plan-ui/overview-entry.js','public/learner-cycle-model.js'];
const embeddedAssets=embeddedEntries.flatMap(file=>[file,...[...readFileSync(file,'utf8').matchAll(assetPattern)].map(match=>'public'+match[2])]);
const versionIndex = version => index.replace(assetPattern,(_,prefix,path)=>prefix+path+'?v='+version+'"');

if (process.argv.includes('--check')) {
  const manifest = JSON.parse(readFileSync(manifestFile,'utf8'));
  for (const [file,expected] of Object.entries(manifest.files)) {
    if (hash(readFileSync(file)) !== expected) throw Error('Frontend bundle is stale: '+file+'. Run npm run build:app.');
  }
  if (index !== versionIndex(manifest.version)) throw Error('Frontend entry version is stale.');
  console.log('Frontend bundle matches source.');
} else {
  const esbuild = require('esbuild');
  const result = await esbuild.build({
    entryPoints:{'app.bundle':'public/app.js'},outdir:'public',chunkNames:'app-chunks/[name]-[hash]',
    splitting:true,bundle:true,format:'esm',platform:'browser',target:['es2022'],minify:true,metafile:true,logLevel:'warning'
  });
  const entryAssets = [...index.matchAll(assetPattern)].map(match=>'public'+match[2]);
  const releaseAssets = [...new Set([...entryAssets,...embeddedAssets,...embeddedModules,...Object.keys(result.metafile.outputs)])].sort();
  const version = hash(JSON.stringify(releaseAssets.map(file=>[file,hash(readFileSync(file))]))).slice(0,12);
  const files = Object.fromEntries([...new Set([...Object.keys(result.metafile.inputs),...releaseAssets])].sort().map(file=>[file,hash(readFileSync(file))]));
  writeFileSync(indexFile,versionIndex(version));
  writeFileSync(manifestFile,JSON.stringify({version,compiler:esbuild.version,files},null,2)+'\n');
  console.log(JSON.stringify({modules:Object.keys(result.metafile.inputs).length,bytes:readFileSync('public/app.bundle.js').length,version}));
}
