'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const mysql=require('mysql2/promise');
const {TABLES,validate}=require('./validacao');
const ROOT=__dirname;
if(fs.existsSync(path.join(ROOT,'.env'))) process.loadEnvFile(path.join(ROOT,'.env'));
const port=Number(process.env.PORT||8080);
const database=process.env.DB_NAME||'ifiosgood_app';
if(!/^[a-zA-Z0-9_]+$/.test(database)) throw Error('DB_NAME inválido.');
const config = {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    charset: 'utf8mb4',
    decimalNumbers: true,
    connectTimeout: 10000,
    allowPublicKeyRetrieval: true
};
let pool;
const cols=s=>s.split(' ');
const quote=s=>'`'+s+'`';
async function insert(c,t,fields,vals){await c.execute(`INSERT INTO ${quote(t)} (${fields.map(quote).join(',')}) VALUES (${fields.map(()=>'?').join(',')})`,vals.map(v=>v??null));}
async function replace(c,d){
  validate(d);
  for(const t of ['item_pedido','peca_insumo',...Object.values(TABLES).reverse().map(x=>x[0])]) await c.query(`DELETE FROM ${quote(t)}`);
  for(const [key,[t,fields]] of Object.entries(TABLES)) for(const x of d[key]) await insert(c,t,cols(fields),cols(fields).map(f=>x[f]));
  for(const x of d.pecas) for(const i of x.bom) await insert(c,'peca_insumo',['pecaId','insumoId','qtd'],[x.id,i.insumoId,i.qtd]);
  for(const x of d.pedidos) for(const i of x.itens) await insert(c,'item_pedido',['pedidoId','pecaId','qtd','preco'],[x.id,i.pecaId,i.qtd,i.preco]);
}
async function rows(c,t,fields){const [r]=await c.query(`SELECT ${fields.map(quote).join(',')} FROM ${quote(t)} ORDER BY ${quote(fields[0])}`);return r;}
async function load(c){
  const d={empresa:'I Fios Good'};
  for(const [key,[t,fields]] of Object.entries(TABLES)) d[key]=await rows(c,t,cols(fields));
  const bom=await rows(c,'peca_insumo',['pecaId','insumoId','qtd']);
  const items=await rows(c,'item_pedido',['pedidoId','pecaId','qtd','preco']);
  for(const p of d.pecas) p.bom=bom.filter(i=>i.pecaId===p.id).map(({pecaId,...i})=>i);
  for(const p of d.pedidos) p.itens=items.filter(i=>i.pedidoId===p.id).map(({pedidoId,...i})=>i);
  return d;
}
async function tx(work){const c=await pool.getConnection();try{await c.beginTransaction();const r=await work(c);await c.commit();return r;}catch(e){await c.rollback();throw e;}finally{c.release();}}
async function init(){
  // Banco criado pelo Workbench ou automaticamente, caso a conta tenha permissão.
  let c;
  try{c=await mysql.createConnection({...config,database});}
  catch(e){if(e.code!=='ER_BAD_DB_ERROR')throw e;const admin=await mysql.createConnection(config);try{await admin.query(`CREATE DATABASE IF NOT EXISTS ${quote(database)} CHARACTER SET utf8mb4`);}finally{await admin.end();}c=await mysql.createConnection({...config,database});}
  try{
    const statements=fs.readFileSync(path.join(ROOT,'schema_mysql.sql'),'utf8').split(';').map(s=>s.trim()).filter(s=>/^CREATE TABLE/i.test(s));
    for(const sql of statements) await c.query(sql);
    await c.beginTransaction();
    // INSERT IGNORE serializa a primeira inicialização sem sobrescrever registros existentes.
    const [r]=await c.execute('INSERT IGNORE INTO controle (id,revisao) VALUES (1,0)');
    if(r.affectedRows===1) await replace(c,JSON.parse(fs.readFileSync(path.join(ROOT,'dados_demo.json'),'utf8')));
    await c.commit();
  }catch(e){await c.rollback();throw e;}finally{await c.end();}
  pool=mysql.createPool({...config,database,connectionLimit:5,waitForConnections:true});
}
function json(res,status,obj){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(obj));}
async function body(req){let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>5_000_000){const e=Error('Arquivo acima de 5 MB.');e.status=413;throw e;}chunks.push(chunk);}try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{const e=Error('JSON inválido.');e.status=400;throw e;}}
function server(){return http.createServer(async(req,res)=>{
  req.url = new URL(req.url, 'http://localhost').pathname;
  try{
    if(req.method==='GET'&&['/','/index.html'].includes(req.url)){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(fs.readFileSync(path.join(ROOT,'index.html')));}
    if(req.method==='GET'&&req.url==='/api/saude'){await pool.query('SELECT 1');return json(res,200,{status:'ok',banco:'MySQL'});}
    if(req.method==='GET'&&req.url==='/api/dados'){
      const result=await tx(async c=>{const [[r]]=await c.query('SELECT revisao FROM controle WHERE id=1 FOR UPDATE');return {revision:r.revisao,data:await load(c)};});return json(res,200,result);
    }
    if(req.method==='PUT'&&req.url==='/api/dados'){
      if(req.headers.origin&&!['http://127.0.0.1:'+port,'http://localhost:'+port].includes(req.headers.origin)) return json(res,403,{erro:'Origem inválida.'});
      const b=await body(req);if(!b||!Number.isSafeInteger(b.revision)||b.revision<0)return json(res,400,{erro:'Revisão inválida.'});
      validate(b.data);
      const rev=await tx(async c=>{const [r]=await c.execute('UPDATE controle SET revisao=revisao+1 WHERE id=1 AND revisao=?',[b.revision]);if(r.affectedRows!==1){const e=Error('Dados alterados em outra janela. Recarregue e tente novamente.');e.status=409;throw e;}await replace(c,b.data);return b.revision+1;});
      return json(res,200,{revision:rev});
    }
    return json(res,404,{erro:'Rota não encontrada.'});
  }catch(e){console.error(e.code||e.message);const status=e.status||(/^(ER_(NO_REFERENCED_ROW|ROW_IS_REFERENCED|CHECK_CONSTRAINT|DUP_ENTRY|DATA_TOO_LONG|BAD_NULL|TRUNCATED|OUT_OF_RANGE))/.test(e.code||'')?400:500);if(!res.headersSent)json(res,status,{erro:e.status?e.message:status===400?'Dados rejeitados pelas restrições do MySQL.':'Falha na comunicação com o banco. Confira o terminal.'});}
});}
async function start(){await init();const app=server();await new Promise((resolve,reject)=>{app.once('error',reject);app.listen(port,'127.0.0.1',resolve);});console.log(`I Fios Good | Node.js + MySQL | http://127.0.0.1:${app.address().port}`);return app;}
async function close(app){await new Promise(r=>app.close(r));await pool.end();}
if(require.main===module)start().then(app=>{process.on('SIGINT',()=>close(app).then(()=>process.exit(0)));}).catch(e=>{console.error('Não foi possível iniciar:',e.code||'',e.message);console.error('Confira se o MySQL Server está em execução e as credenciais do arquivo .env.');process.exit(1);});
module.exports={start,close};
