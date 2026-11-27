# Arquitetura do Atlas

O monólito serve a distribuição Vite e a API Express no mesmo endereço. React usa o contrato de páginas em src/model.ts. Sidebar, editor, diálogos e visualizações têm componentes próprios. Cada registro é uma página com chave estável, pai e valores de propriedades definidos pelos metadados da base. Trocar de visualização preserva sua identidade.

O BlockNote usa um fragmento Yjs por documento. src/sync.ts gerencia a réplica IndexedDB e a conexão Hocuspocus. O servidor grava o estado binário em SQLite, junto com texto para busca e revisões periódicas. Metadados seguem por HTTP e eventos SSE avisam as outras sessões. Edições concorrentes no mesmo campo de metadados seguem a última gravação.

server/store.mjs concentra transações, chaves estrangeiras, verificação de ciclos e a migração inicial versionada com user_version. A exclusão lógica oculta descendentes. Anexos residem no mesmo banco que os documentos. A restauração troca a geração dos documentos para isolar caches antigos.

## Documentos, índices e colaboração

O primeiro parágrafo nasce no servidor com um único nó de texto Yjs. Assim três sessões que abrem um documento vazio escrevem na mesma estrutura compartilhada. O servidor extrai texto e referências dos deltas do documento e atualiza o índice de backlinks na transação que salva o conteúdo. Comentários são registros individuais com autor, resolução e chave estrangeira de página. A versão 2 do esquema inclui referências e discussão. A versão 3 acrescenta autor às revisões de texto.

Fórmulas combinam duas propriedades numéricas por seus identificadores. Rollups leem os registros relacionados de uma base de origem e calculam soma ou contagem. Os valores derivados refletem a coleção atual. A edição de configuração de campos e visualizações verifica a versão anterior para detectar alterações concorrentes.

O modo individual usa service worker no build de produção para guardar a aplicação, os metadados da última consulta e anexos abertos. O texto continua em IndexedDB e sincroniza via Yjs após a reconexão. No modo autenticado o servidor verifica a sessão HTTP e também a sessão que abre cada WebSocket. A autorização de leitura chega ao Hocuspocus antes da sincronização. O processo mantém as sessões em memória, e o cadastro de identidades fica separado do backup do conteúdo.

A importação ZIP resolve a estrutura de diretórios e converte Markdown em documentos Yjs no navegador. O servidor grava todas as páginas e arquivos referenciados em uma única transação. Um erro durante a conversão ou gravação cancela a importação.
