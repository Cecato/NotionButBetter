# CLAUDE.md — guia para IAs (e humanos) que vão mexer neste projeto

NotionButBetter: workspace colaborativo estilo Notion, **P2P sem servidor**. Electron + React + Yjs (CRDT) + Hyperswarm.
Idioma da UI: português. Código/comentários: pt-BR ou inglês, tanto faz.

## Comandos
```bash
npm install
npm start        # build (esbuild) + abre o app
npm run dev      # esbuild em watch (Ctrl+R na janela recarrega)
npm run dist     # gera dist/win-unpacked/NotionButBetter.exe
```
O app roda **várias instâncias ao mesmo tempo** (cada uma ganha perfil/pasta de dados própria) — abra duas para testar multiplayer.
Depuração: `electron . --remote-debugging-port=9301` e conecte via CDP (`Runtime.evaluate`); `ws`, `settings` etc. não são globais, mas o DOM é.

## Mapa de arquivos
| Arquivo | Papel |
|---|---|
| `main.js` | Processo principal Electron: janela, diálogos (IPC), pasta de dados por instância |
| `build.mjs` | esbuild: `src/main.jsx` → `renderer/app.bundle.{js,css}` |
| `renderer/index.html`, `renderer/netproc.js` | HTML shell; **processo Node separado da rede P2P** (Hyperswarm) |
| `src/main.jsx` / `src/App.jsx` | Boot; alterna Home ↔ Shell |
| `src/lib/workspace.js` | **Modelo de dados**: `Workspace` (Y.Doc, arquivo .nbb, rede, árvore, blocos, tarefas) + `bindTextarea` |
| `src/lib/config.js` | **Configurações do usuário** (`DEFAULT_CONFIG`, `CONFIG_FIELDS`, `applyConfig`) |
| `src/lib/appdata.js` | `settings.json` (perfil + lista de projetos), caminhos, diálogos |
| `src/hooks.jsx` | `ConfigProvider` (config.json ao vivo), `UIProvider` (menu/modal/toast), `useWsEvent`, `useYDeep` |
| `src/components/*.jsx` | `Home`, `Shell` (sidebar/topbar/modais), `Tree`, `NodeView`, `PageEditor`, `Board`, `Settings`, `overlays`, `YTextarea` |
| `src/styles.css` | Todo o CSS. Cores = variáveis (`--bg --bg2 --bg3 --hover --line --text --dim --accent --sel …`), tema em `:root[data-theme=…]` |

## Configurações (config.json) — o jeito mais fácil de customizar
- Arquivo: `<userData>/config.json` (Windows: `%APPDATA%\notionbutbetter\config.json`). **Recarrega ao vivo** ao salvar.
- Aba **⚙️ Config** edita o mesmo arquivo. Botão "Copiar prompt para IA" gera um prompt com as chaves.
- **Adicionar uma configuração**: (1) valor padrão em `DEFAULT_CONFIG`; (2) entrada em `CONFIG_FIELDS` (gera o controle na tela
  sozinho); (3) aplicar em `applyConfig()` (vira variável CSS) ou ler com `useConfig()` no componente.
- Cores: `colors.dark` / `colors.light` sobrescrevem tokens (`COLOR_TOKENS`). `customCss` é injetado por último.
- Mudar **cores padrão do tema**: edite as variáveis no topo de `src/styles.css`.

## Modelo de dados (tudo em UM Y.Doc por projeto)
- `nodes`: Y.Map `id → Y.Map {type: folder|page|board, parent, title, icon, order, trashed}` (árvore; `order` numérico fracionário)
- `b:<pageId>`: Y.Array de Y.Map `{id, type: text|h1|h2|h3|bullet|todo|quote|code, checked, text: Y.Text}`
- `tasks`: Y.Map `id → Y.Map {board, title, status: todo|doing|review|done, priority: low|mid|high, assignee(userId), due(YYYY-MM-DD), order, desc: Y.Text, trashed}`
- `members`: Y.Map `userId → {name, color}`; `meta`: `{name}`.
- Persistência: arquivo **.nbb** = `"NBB1"` + uint32 tamanho + JSON header `{name,key,...}` + `Y.encodeStateAsUpdate`. Observado com fs.watch → mescla mudanças externas.
- Rede: `netproc.js` (processo filho, `ELECTRON_RUN_AS_NODE`) faz Hyperswarm com tópico `sha256('nbb-v1:'+key)`; mensagens `[len][tipo][payload]`: 0=state vector, 1=update, 2=awareness.
  **Não mova a rede para o renderer**: o Hyperswarm trava a janela lá.

## Receitas
- **Novo tipo de bloco**: adicione em `BLOCK_TYPES` (+ atalho em `MD`) em `PageEditor.jsx` e estilo `.block[data-type=x]` em `styles.css`.
- **Novo template de projeto**: método `_seed(template)` em `workspace.js` + opção em `TEMPLATES` (`Home.jsx`) e `CONFIG_FIELDS`.
- **Novo status/prioridade de tarefa**: `STATUSES` / `PRIORITIES` em `workspace.js` (o quadro e a lista usam essas constantes).
- **Novo tipo de item na árvore**: `Workspace.addNode` + render em `NodeView.jsx` + ícone padrão.
- **Mudar texto/aparência**: componentes em `src/components`, CSS em `src/styles.css`.

## Regras / armadilhas
- Mutações de dados sempre via métodos do `Workspace` ou `ws.doc.transact(fn, LOCAL)`; o origin `LOCAL` evita eco no textarea.
- `useYDeep`/`useWsEvent` re-renderizam componentes quando o Yjs muda; não guarde cópia dos dados em `useState` (exceto inputs de título: ver `Head`).
- Textareas colaborativos usam `YTextarea` (não controlados, ligados ao Y.Text, preservam o cursor em edições remotas).
- Não use `requestAnimationFrame` para atualizar dados (para quando a janela está oculta).
- O renderer tem `nodeIntegration`; **nunca carregue conteúdo remoto** nele. Texto de usuário só como children React (nunca `dangerouslySetInnerHTML`).
- Não sobrescreva um `.nbb` que não conseguiu ler (`loadError`).
- Depois de mexer em `src/`, rode `npm run build:ui` (ou `npm start`) — o app carrega `renderer/app.bundle.js`, que é gerado (gitignored).
