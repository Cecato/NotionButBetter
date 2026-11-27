# Paridade funcional

A classificação considera o caminho de uso observado no Atlas. As restrições de cada linha delimitam o resultado reproduzível desta versão.

| Funcionalidade | Classificação | Cobertura e limite |
|---|---|---|
| Criação, busca, exclusão lógica e restauração de páginas | Implementada e validada | Fluxo pela interface e armazenamento SQLite |
| Hierarquia, duplicação de árvore e recuperação após reinicialização | Implementada e validada | Chaves estáveis, pais existentes, prevenção de ciclos e ocultação de descendentes |
| Mover páginas e ordenação manual | Parcialmente implementada | Arrastar na árvore muda o pai. O menu reordena irmãos. Cobertura automatizada da interface ainda parcial |
| Navegação, aparência e atalhos | Parcialmente implementada | Breadcrumbs, favoritos, capas, ícones e emojis, temas, sidebar redimensionável, modo largo, bloqueio de texto e fontes. Busca global em Ctrl+K e comandos com > |
| Texto, títulos, edição por blocos, desfazer e refazer | Implementada e validada | Criação de título e texto, comandos /, movimentação pelo teclado, desfazer e refazer na suíte do navegador |
| Blocos nativos e formatação avançada | Parcialmente implementada | BlockNote fornece listas, checklists, toggles, citações, divisores, tabela simples, mídia, arquivos, formatação inline e alças. Arraste e seleção múltipla precisam de cobertura específica |
| Equações e sumário automático | Implementada e validada | Equação renderizada em KaTeX e sumário criado a partir de título |
| Duas colunas | Implementada e validada | Dois blocos filhos lado a lado; edição da segunda coluna persiste após recarga |
| Destaques, código e embeds | Parcialmente implementada | Blocos próprios de destaque e iframe HTTPS. Linguagens de código configuradas. Disponibilidade do embed depende da política de incorporação do site original |
| Páginas como registros, tabela e quadro | Implementada e validada | Mesmo registro criado na tabela, aberto no quadro e acessado como documento |
| Calendário e linha do tempo | Implementada e validada | Calendário mensal e intervalo de datas em uma janela navegável de 14 dias. Primeira e segunda propriedades de data definem início e fim |
| Galeria, lista e configuração de views | Parcialmente implementada | Criação de visualizações, filtros por texto, ordenação, agrupamento do quadro, campos visíveis. Sem construtor de filtros booleanos |
| Propriedades e relações | Parcialmente implementada | Texto, número, seleção, multisseleção, status, data, checkbox, URL, e-mail, arquivo, página relacionada, ID e datas automáticas. Pessoa usa texto livre |
| Fórmulas e rollups | Parcialmente implementada | Fórmulas com duas propriedades numéricas. Rollup soma ou conta registros por relação inversa. Teste de recálculo após editar a origem |
| Links internos e backlinks | Implementada e validada | Inserção na página de origem e consulta pelo painel de discussão do destino |
| Comentários e menções | Parcialmente implementada | Discussão por página com autor e resolução, testada no navegador. @ insere link para página. Comentários por seleção e notificações de pessoas pendentes |
| Modelos e histórico | Parcialmente implementada | Página ou base reutilizável por duplicação, revisões periódicas com autor recuperadas em nova página. Sem comparação visual de versões |
| Backup e restauração integral | Implementada e validada | Snapshot SQLite independente, restauração com verificação de integridade, nova geração de réplica e bloqueio de instância |
| Edição offline e sincronização | Implementada e validada | No modo individual, documento já aberto pode ser reaberto e editado sem o servidor. Ao reconectar, o conteúdo chega à busca do servidor. Gestão de metadados exige conexão |
| Texto concorrente e presença | Parcialmente implementada | Três sessões locais editam um documento e convergem. Hocuspocus fornece cursores e presença. Qualificação prolongada em VPS pendente |
| Acesso por usuário | Implementada e validada | Sessão por chave pessoal, administrador, editor e leitor no workspace. Verificações de HTTP e escopo de WebSocket |
| Permissões individuais por página | Não implementada | Cada perfil tem alcance sobre o workspace inteiro |
| Importação de exportações do Notion | Parcialmente implementada | ZIP Markdown com hierarquia, links e anexos referenciados. Conversão de bases CSV, comentários e exportação HTML do Notion pendente |
| Exportação Markdown, HTML e JSON | Parcialmente implementada | Round-trip de conteúdo Markdown testado. JSON conserva o formato de blocos; backup integral inclui arquivos e metadados |
| Execução em VPS | Parcialmente implementada | Compose validado sintaticamente, configuração de domínio e proxy documentados. Verificação no host de destino pendente |
| IA hospedada e marketplace | Fora do escopo | Aplicação local independente |
