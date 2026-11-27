# Referências e decisões do Atlas

Na inspeção inicial, o repositório continha apenas o título do projeto em `README.md`. O ambiente tinha Node 24.14.1, npm 11.11.0 e Python 3.14.4. A seleção abaixo considera um workspace local com editor de blocos e uma instalação futura para três colaboradores. A matriz em [FEATURE_PARITY.md](./FEATURE_PARITY.md) acompanha a implementação.

## Comportamento observado no Notion

| Fluxo | Referência para a implementação |
| --- | --- |
| Abrir e organizar páginas | A lateral permite expandir descendentes, mover páginas e abrir a busca por teclado. Favoritos oferecem outro caminho ao mesmo documento. A documentação apresenta diferentes configurações da lateral, inclusive os atalhos Ctrl/Cmd+K e Ctrl/Cmd+barra invertida. [Guia e demonstração da barra lateral](https://www.notion.com/help/navigate-with-the-sidebar) |
| Editar no contexto | Na animação do menu, o emoji e o título se alinham à coluna de leitura. Passar o cursor sobre uma linha revela os controles na margem. A alça abre um menu sobreposto com ícones, comandos e atalhos. O bloco selecionado recebe um fundo azul suave. [Animação pública do menu](https://images.ctfassets.net/spoqsaf9291f/7iZetywx1jnTCDBuDgH1vG/d599277643dbf9d948d135bd2e2e41e9/block_menu.gif) |
| Inserir e formatar | O comando de barra aproxima a inserção de blocos do cursor. Transformação, duplicação e cor são ações por bloco. A seleção de texto reúne ações de formatação inline. [Editor e menus](https://www.notion.com/help/writing-and-editing-basics) |
| Alternar a leitura de uma base | O registro abre como página e reúne propriedades e conteúdo livre. Cada visualização define apresentação, filtros e ordenação sobre a mesma fonte. [Introdução às bases](https://www.notion.com/help/intro-to-databases) · [Visualizações](https://www.notion.com/help/views-filters-and-sorts) |

As imagens e demonstrações do Notion servem à comparação visual. A interface, os textos do workspace e a identidade do Atlas são próprios.

## Alternativas consideradas

| Tecnologia | Decisão técnica e licença |
| --- | --- |
| BlockNote | Escolhido pelo modelo de blocos com identidade, integração React e menus prontos. Reaproveita Tiptap e ProseMirror e permite customizar os componentes. Core, React e Mantine usam MPL-2.0. A família XL tem GPL-3.0 ou licença comercial e fica fora da seleção. [Projeto](https://github.com/TypeCellOS/BlockNote) · [Licenciamento por pacote](https://github.com/TypeCellOS/BlockNote/blob/main/LICENSE.txt) |
| Tiptap | A API headless permite escolher esquema, extensões e interface. Uma implementação direta exigiria integrar alças, menus e seleções de bloco. O editor aberto usa MIT. [Repositório e licença](https://github.com/ueberdosis/tiptap) |
| ProseMirror | Seu modelo transacional dá suporte a seleção, histórico e edição estruturada. O projeto o utiliza pela cadeia de dependências do BlockNote. Os módulos consultados usam MIT. [Módulo de estado](https://github.com/ProseMirror/prosemirror-state) |
| Yjs e Hocuspocus | Selecionados pela capacidade de combinar alterações concorrentes em documentos Yjs e transportar atualizações por WebSocket em um processo próprio. A persistência IndexedDB pode manter uma réplica por documento. Autorização e durabilidade no servidor ainda dependem da integração do aplicativo. Os projetos usam MIT. [Yjs](https://docs.yjs.dev/) · [Licença do Yjs](https://github.com/yjs/yjs/blob/main/LICENSE) · [Hocuspocus](https://github.com/ueberdosis/hocuspocus) |
| Node.js e SQLite | O módulo nativo fornece instruções preparadas e acesso a um arquivo local, com empacotamento simples para uma máquina ou VPS. A biblioteca SQLite distribuível é de domínio público. O fluxo de backup precisa incluir os anexos e o estado consistente do banco. [API do Node](https://nodejs.org/api/sqlite.html) · [SQLite](https://www.sqlite.org/copyright.html) |
| AFFiNE | Referência para organização de conhecimento e edição local. Adotar o aplicativo inteiro também traria o modelo de dados e a infraestrutura dele. O repositório distingue a parte MIT, componentes de terceiros e as condições específicas do backend e do código nativo. [Licença da raiz](https://github.com/toeverything/AFFiNE/blob/canary/LICENSE) · [Termos do backend e da edição comunitária](https://github.com/toeverything/AFFiNE/blob/canary/packages/backend/server/LICENSE) |
| AppFlowy | Aplicativo completo com arquitetura Flutter/Rust. Serve de referência para documentação local e bases personalizáveis. A adoção como base envolveria outra pilha de cliente e uma aplicação sob AGPLv3. [Projeto](https://github.com/AppFlowy-IO/AppFlowy) · [Licença](https://github.com/AppFlowy-IO/AppFlowy/blob/main/LICENSE) |

## Licenças conferidas na instalação

O inventário registra as versões e o campo `license` dos manifestos instalados em 27/11/2026. Os arquivos de licença dos pacotes contêm os termos completos.

| Dependência direta | Versão inspecionada | Licença |
| --- | --- | --- |
| react, react-dom | 19.3.1 | MIT |
| @blocknote/core, @blocknote/react, @blocknote/mantine | 0.57.0 | MPL-2.0 |
| @mantine/core, @mantine/hooks | 8.3.18 | MIT |
| lucide-react | 0.577.0 | ISC e avisos MIT para ícones derivados de Feather |
| express | 5.3.0 | MIT |
| ws | 8.23.1 | MIT |
| yjs | 13.6.33 | MIT |
| y-indexeddb | 9.0.12 | MIT |
| @hocuspocus/provider, @hocuspocus/server | 4.9.0 | MIT |
| @playwright/test | 1.65.1 | Apache-2.0 |
| @types/react, @types/react-dom | 19.3.3 e 19.3.0 | MIT |
| typescript | 5.9.3 | Apache-2.0 |
| vite, @vitejs/plugin-react | 7.3.8 e 5.2.0 | MIT |

Em uma distribuição, preserve as licenças e avisos aplicáveis, inclusive os de terceiros em `@blocknote/core/NOTICE.txt` e em `lucide-react/LICENSE`. O lockfile fixa as versões transitivas para permitir uma nova conferência quando as dependências mudarem.

Na primeira resolução, todas as 159 entradas de produção do lockfile declararam uma licença. Entre dependências diretas e transitivas, foram 147 MIT, 5 ISC, 3 MPL-2.0 e uma entrada para cada expressão BSD-3-Clause, 0BSD, (MIT OR CC0-1.0) e Apache-2.0. A contagem usa o metadado por instalação, inclusive quando há mais de uma versão de um pacote. Avisos de recursos incorporados, como os ícones derivados do Feather, exigem consultar os arquivos que acompanham o pacote.

A integração final do editor inclui y-prosemirror, licenciado sob MIT conforme o package.json instalado.

A importação ZIP usa fflate 0.8.3 (MIT). A renderização matemática usa KaTeX 0.19.1 (MIT) e a prévia de código usa highlight.js 11.12.0 (BSD-3-Clause). As declarações de desenvolvimento @types/katex 0.16.8 usam MIT. Licenças verificadas nos pacotes instalados.
