import {DatabaseSync} from 'node:sqlite';
import {parentPort,workerData} from 'node:worker_threads';

const {file,sql,cutoff,kinds}=workerData;
const db=new DatabaseSync(file,{readOnly:true});
try{
 db.exec('PRAGMA busy_timeout=5000; BEGIN');
 const counter=db.prepare('SELECT value FROM kind_revision WHERE kind=?');
 const revision=kinds.map(kind=>kind+':'+(counter.get(kind)?.value||0)).join('|');
 const messages=db.prepare(sql).all(cutoff);
 parentPort.postMessage({revision,messages});
}finally{
 db.close();
}
