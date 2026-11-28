# NotionButBetter

NotionButBetter é um workspace local em português para escrever em blocos, organizar páginas e acompanhar projetos. A primeira execução cria um conjunto inicial de páginas editáveis.

## Executar

Com Node.js 24.14 ou superior, execute na raiz:

```sh
npm ci
npm run build
npm start
```

Abra http://127.0.0.1:4173. Após a instalação e o build, o servidor funciona sem internet. Para desenvolvimento, use `npm run dev` e abra http://127.0.0.1:5173.

Use Ctrl+K para buscar, digite / no editor para adicionar blocos e abra o menu ••• para importar Markdown, exportar ou recuperar uma versão. Em Configurações é possível baixar um backup com os anexos.

## Verificação

`npm test` executa a suíte de armazenamento. Após o build, `npm run test:e2e` inicia um servidor isolado com dados temporários e testa a interface. Em sistemas sem o Edge no caminho padrão do Windows, instale o navegador de teste com `npx playwright install chromium`.

Consulte [arquitetura](ARCHITECTURE.md), [paridade](FEATURE_PARITY.md), [validação](DEVELOPMENT_STATUS.md), [roadmap](ROADMAP.md), [operação](DEPLOYMENT.md) e [referências e licenças](RESEARCH.md).

## Trabalhar com documentos e bases

No editor, use `/sumario`, `/latex`, `/colunas` ou `/callout`. Alt+↑ e Alt+↓ movem o bloco. Digite @ para inserir uma referência a outra página. O painel de discussão no cabeçalho reúne referências recebidas e comentários. Em um banco de dados, o botão + das visualizações cria outra maneira de consultar os mesmos registros. Nas propriedades, uma fórmula combina dois campos numéricos, e um rollup agrega registros relacionados de uma base selecionada.

Para trazer um acervo do Notion, exporte em Markdown, abra a página de destino e escolha **Importar e exportar** no menu •••. Selecione o ZIP. As páginas Markdown aparecem como subpáginas e os anexos referenciados passam a residir no banco local.

No modo individual, deixe a primeira abertura do build de produção terminar com o servidor ativo. Páginas visitadas podem ser reabertas e editadas durante uma desconexão. O servidor guarda a cópia do workspace que sobrevive à limpeza dos dados do navegador. Alterações feitas offline chegam ao servidor após a reconexão.

Para três pessoas, configure o cadastro de chaves e o domínio conforme [DEPLOYMENT.md](DEPLOYMENT.md). O modo individual funciona sem cadastro.
