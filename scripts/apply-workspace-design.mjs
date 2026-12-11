import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
export function applyWorkspaceDesign(file,embedded=false){
 let html=readFileSync(file,'utf8');const href=embedded?'/plan-design.css?v='+createHash('sha256').update(readFileSync('public/plan-design.css')).digest('hex').slice(0,12):'/workspace-design.css?v=20261020-contrast-3';
 html=html.replace(/<link[^>]*href=["'][^"']*(?:workspace-design|plan-design)\.css[^"']*["'][^>]*>\s*/g,'');
 // Embedded plan apps keep their original typography, controls and visual theme.
 html=html.replace('</head>',`<link rel="stylesheet" href="${href}">\n</head>`);writeFileSync(file,html);
}
