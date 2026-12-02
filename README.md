# I Fios Good — Node.js + MySQL
SENAI Luzerna — Técnico em Desenvolvimento de Sistemas
Mayara Dalmagro, Evandro Benedetti e Jeyliel Valcarenki

## Requisitos
- Node.js 22 ou superior, com npm.
- MySQL Server 8.0.16+ (ou 8.4), em execução. O MySQL Workbench é apenas a interface de administração.
- Internet na primeira instalação das dependências (`mysql2`). Não há Python, SQLite ou PostgreSQL no projeto.

## Instalação no Windows / VS Code
1. Extraia o ZIP inteiro e abra a pasta `IFiosGood_Node` no VS Code.
2. No MySQL Workbench, conecte ao servidor MySQL. Execute `schema_mysql.sql` se desejar criar as tabelas manualmente. O Node também tenta criá-las automaticamente, com as permissões adequadas.
3. No terminal PowerShell do VS Code, execute:

```powershell
Copy-Item .env.example .env
notepad .env
```

4. No arquivo `.env`, substitua `SUA_SENHA_MYSQL` pela senha do seu servidor. Ajuste host, usuário e porta, se necessário. Não compartilhe esse arquivo.
5. Execute:

```powershell
npm install
npm start
```

6. Abra http://127.0.0.1:8080 no navegador. Mantenha o terminal aberto. Ctrl+C encerra o servidor. Também é possível usar `Iniciar.bat`.

O banco `ifiosgood_app` recebe dados fictícios apenas na primeira inicialização. Alterações são persistidas no MySQL. Não abra `index.html` diretamente. Se o Workbench estiver fechado, o site continua funcionando desde que o MySQL Server esteja ativo.

## Verificar no Workbench
```sql
USE ifiosgood_app;
SHOW TABLES;
SELECT * FROM insumo;
SELECT * FROM pedido;
SELECT p.id, c.nome, p.status, SUM(i.qtd) AS total_pecas,
       SUM(i.qtd*i.preco) AS valor_total
FROM pedido p JOIN cliente c ON c.id=p.clienteId
JOIN item_pedido i ON i.pedidoId=p.id
GROUP BY p.id,c.nome,p.status;
```

## Estrutura e decisões
Interface HTML/CSS/JS original → API HTTP Node.js (módulo nativo http) → MySQL (`mysql2/promise`). A API usa consultas parametrizadas, transações e controle de revisão; GET consulta, PUT grava um conjunto completo de registros, não operações CRUD granulares. `schema_mysql.sql` mantém 11 tabelas operacionais + controle de revisão; unifica tecido e material em insumo, composição em peca_insumo e vendas em pedidos confirmados. O modelo Workbench original é preservado como referência acadêmica e não corresponde exatamente ao esquema operacional. Movimentos registram insumos; custo fica no lote. As regras de conclusão de produção e confirmação de pedidos são executadas na interface; o servidor valida integridade, quantidade mínima, perdas e saldos não negativos. Não há autenticação real: os perfis são demonstrativos. Use apenas localmente, com dados fictícios. Alterações diretas no Workbench não atualizam a revisão da API; evite editar tabelas manualmente durante a execução.

## Testes
`npm test` verifica sete casos de validação em Node.js; eles passaram no ambiente de criação. `npm run test:mysql` exige servidor MySQL e driver instalados, cria um banco isolado `ifiosgood_teste_...` e verifica persistência, rejeições, conflito de revisão e rollback. Esse teste não foi executado no ambiente de criação (sem servidor MySQL e sem acesso ao registro npm). O banco de teste fica disponível para inspeção e pode ser excluído pelo Workbench. Teste também a interface em seu navegador.

## Demonstração
Supervisor: registre entrada de insumo e confira estoque; finalize lote com saldo suficiente. Cliente: tente pedido de 49 peças, depois 50. Dono: confirme pedido com saldo suficiente e confira relatório. Reinicie a aplicação e consulte as tabelas no Workbench.
