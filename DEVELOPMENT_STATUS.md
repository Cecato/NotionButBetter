# Estado da versão local

Qualificação executada no Windows em 27 de novembro de 2026, com Node.js 24.14.1, SQLite em disco, build de produção e Microsoft Edge controlado pelo Playwright. Os bancos de teste foram criados em diretórios temporários separados do workspace de uso diário.

| Verificação | Resultado observado |
|---|---|
| npm run build | TypeScript, Vite e manifesto offline concluídos |
| npm test | 6 testes aprovados, incluindo API autenticada, escopo de WebSocket, backup/restauração, migração v1 para v3, bloqueio da instância e rollback de importação |
| npm run test:e2e | 14 testes aprovados em 34,7 s |
| Comportamento do editor | Texto, títulos, movimentação pelo teclado, desfazer/refazer, comando de barra, sumário, equação e duas colunas com persistência |
| Documento extenso | Importação, reabertura e edição do último parágrafo de um documento de mil blocos |
| Colaboração | Três contextos independentes escrevendo no primeiro parágrafo vazio convergiram. O teste concorrente também passou em seis repetições consecutivas |
| Offline | Reabertura do documento em contexto desconectado, edição e confirmação do novo texto no índice do servidor após reconexão |
| Dados e navegação | Tabela e quadro compartilham registro; calendário e cronograma apresentam datas; fórmula e rollup recalculam após alteração da origem |
| Conhecimento | Inserção de link, consulta do backlink, comentário, resolução, importação ZIP com anexo, hierarquia e link entre páginas |
| Visual | Inspeção das capturas da página inicial em desktop e do guia em viewport móvel de 390 × 844. Fluxo de abrir a barra lateral, navegar e recolher validado no navegador |
| VPS | docker compose config --quiet passou com origem e caminho de cadastro de exemplo. O daemon Docker local estava indisponível. Build da imagem, TLS e operação prolongada em VPS precisam de validação no destino |

Os testes identificaram uma colisão na criação simultânea do primeiro nó de texto por três clientes, uma transação aninhada na importação e um controle de navegação oculto em telas estreitas. As correções estão cobertas na suíte.

O Vite avisa sobre o tamanho do pacote de edição. Esta versão do Node emite aviso experimental para node:sqlite. Mover para a lixeira uma página ainda aberta pode registrar “Documento indisponível” no encerramento do WebSocket correspondente.

A cobertura de paridade por funcionalidade encontra-se em [FEATURE_PARITY.md](FEATURE_PARITY.md). A suíte não caracteriza limites de carga nem constitui auditoria de segurança.
