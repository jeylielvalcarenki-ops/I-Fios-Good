'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
if(fs.existsSync(path.join(__dirname,'.env')))process.loadEnvFile(path.join(__dirname,'.env'));
// Usa um banco exclusivo de teste, nunca o banco da demonstração.
process.env.DB_NAME='ifiosgood_teste_'+Date.now();process.env.PORT='0';
const {start,close}=require('./servidor');
(async()=>{let app;try{
 app=await start();const url=`http://127.0.0.1:${app.address().port}/api/dados`;
 const get=async()=>{const r=await fetch(url);assert.equal(r.status,200);return r.json();};
 const put=async d=>fetch(url,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});
 let d=await get();const initial=d.data.insumos[0].estoque;d.data.insumos[0].estoque+=10;assert.equal((await put(d)).status,200);assert.equal((await get()).data.insumos[0].estoque,initial+10);assert.equal((await put(d)).status,409);
 d=await get();d.data.pedidos[1].itens[0].qtd=49;assert.equal((await put(d)).status,400);
 d=await get();d.data.insumos[0].estoque=-1;assert.equal((await put(d)).status,400);
 d=await get();d.data.funcionarios[0].setorId=999;assert.equal((await put(d)).status,400);
 // Força uma falha SQL após o início da transação: nome acima do VARCHAR(255).
 d=await get();const rev=d.revision;d.data.insumos[0].nome='X'.repeat(300);assert.equal((await put(d)).status,400);assert.equal((await get()).revision,rev);
 await close(app);app=null;app=await start();const result=await fetch(`http://127.0.0.1:${app.address().port}/api/dados`).then(r=>r.json());assert.equal(result.data.insumos[0].estoque,initial+10);
 console.log('PASSOU: persistência MySQL, revisão, regras de negócio e rollback.');
 }finally{if(app)await close(app);console.log('Banco de teste (pode excluir pelo Workbench): '+process.env.DB_NAME);}})().catch(e=>{console.error(e);process.exitCode=1;});
