import {applyWorkspaceDesign} from './apply-workspace-design.mjs';
import {mkdirSync,readFileSync,readdirSync,unlinkSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {execFileSync} from 'node:child_process';
const checkout=resolve('integrations/taophacdoT4'),source=resolve('integrations/plan-workspace'),target=join(checkout,'omni');
const revision=execFileSync('git',['rev-parse','HEAD'],{cwd:checkout,encoding:'utf8'}).trim();
if(revision!=='6190d99c2d4be9e40f1a19c53f1441d872e52bd2')throw Error('Review source revision before building Plan management.');
mkdirSync(target,{recursive:true});
for(const file of ['ProductCatalog.tsx','productService.ts','management.vite.config.ts','unifiedPermissionService.ts','UnifiedAccounts.tsx','plan-video-transform.mjs'])writeFileSync(join(target,file),readFileSync(join(source,file)));
execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build','--config','omni/management.vite.config.ts'],{cwd:checkout,stdio:'inherit',windowsHide:true});
const html='public/plan-ui/index.html';writeFileSync(html,readFileSync(html,'utf8').replace(/\r\n?/g,'\n').replace('</head>','<script type="module" src="./overview-entry.js"></script></head>'));

applyWorkspaceDesign('public/plan-ui/index.html',true);
const entry=readFileSync(html,'utf8');
const assets='public/plan-ui/assets';
for(const file of readdirSync(assets)){
 if(/^index-[\w-]+\.(?:js|css)$/.test(file)&&!entry.includes('/plan-ui/assets/'+file))unlinkSync(join(assets,file));
}
