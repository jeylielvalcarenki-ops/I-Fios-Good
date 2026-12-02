'use strict';
const TABLES = {
  setores: ['setor', 'id nome'], clientes: ['cliente','id nome telefone endereco'],
  funcionarios: ['funcionario','id nome setorId cargo telefone endereco'],
  insumos: ['insumo','id nome categoria unidade estoque minimo consumoDia prazoDias custoUnit descricao'],
  pecas: ['peca','id nome modelo descricao estoque minimo preco'],
  producoes: ['producao','id pecaId funcId quantidade inicio fim custo observacao'],
  desperdicios: ['desperdicio','id producaoId descricao qtd valor data'],
  pedidos: ['pedido','id clienteId data status confirmadoEm observacao'],
  movimentos: ['movimento','id insumoId tipo qtd data descricao']
};
function check(ok, msg) { if (!ok) { const e = new Error(msg); e.status=400; throw e; } }
const int = (v,min=0) => Number.isSafeInteger(v) && v>=min && v<=2147483647;
const dec = (v,min=0) => typeof v==='number' && Number.isFinite(v) && v>=min && v<1e12;
function validate(d) {
  check(d && typeof d==='object','Dados inválidos.');
  const maps={};
  for (const [key,[,fields]] of Object.entries(TABLES)) {
    check(Array.isArray(d[key]),`Lista inválida: ${key}.`);
    maps[key]=new Map();
    for (const r of d[key]) {
      check(r && int(r.id,1) && !maps[key].has(r.id),`ID inválido ou duplicado em ${key}.`);
      check(fields.split(' ').every(f=>Object.hasOwn(r,f)),`Campos ausentes em ${key}.`);
      if (fields.includes(' nome')) check(typeof r.nome==='string' && r.nome.trim().length>0,`Nome obrigatório em ${key}.`);
      maps[key].set(r.id,r);
    }
  }
  const fk=(key,id)=>check(maps[key].has(id),`Referência inválida: ${key} #${id}.`);
  for(const x of d.funcionarios) fk('setores',x.setorId);
  for(const x of d.insumos) check([x.estoque,x.minimo,x.consumoDia,x.custoUnit].every(v=>dec(v))&&int(x.prazoDias),'Estoque, consumo, custo ou prazo inválido.');
  for(const x of d.pecas) {
    check(int(x.estoque)&&int(x.minimo)&&dec(x.preco),'Estoque ou preço de peça inválido.');
    check(Array.isArray(x.bom),'Ficha técnica inválida.');
    const ids=new Set();
    for(const b of x.bom) { fk('insumos',b.insumoId); check(!ids.has(b.insumoId)&&dec(b.qtd,0.01),'Consumo inválido ou duplicado.'); ids.add(b.insumoId); }
  }
  for(const x of d.producoes) { fk('pecas',x.pecaId); fk('funcionarios',x.funcId); check(int(x.quantidade,1)&&dec(x.custo),'Quantidade ou custo de produção inválido.'); }
  const losses=new Map();
  for(const x of d.desperdicios) { fk('producoes',x.producaoId); check(int(x.qtd,1)&&dec(x.valor),'Desperdício inválido.'); losses.set(x.producaoId,(losses.get(x.producaoId)||0)+x.qtd); }
  for(const [id,q] of losses) check(q<=maps.producoes.get(id).quantidade,'Perdas acima da produção.');
  for(const x of d.pedidos) {
    fk('clientes',x.clienteId);
    check(['Pendente','Confirmado','Cancelado'].includes(x.status)&&Array.isArray(x.itens),'Pedido inválido.');
    let total=0; const ids=new Set();
    for(const i of x.itens) { fk('pecas',i.pecaId); check(!ids.has(i.pecaId)&&int(i.qtd,1)&&dec(i.preco),'Item de pedido inválido ou duplicado.'); ids.add(i.pecaId); total+=i.qtd; }
    check(total>=50,'Pedido mínimo de 50 peças.');
  }
  for(const x of d.movimentos) { fk('insumos',x.insumoId); check(['Entrada','Saída'].includes(x.tipo)&&dec(x.qtd,0.01),'Movimento inválido.'); }
}
module.exports={TABLES,validate};
