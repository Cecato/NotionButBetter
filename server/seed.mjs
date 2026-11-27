export const defaultFields = [
  {
    id: 'status',
    name: 'Status',
    type: 'status',
    options: ['Planejado', 'Em andamento', 'Concluído'],
  },
  {
    id: 'category',
    name: 'Área',
    type: 'select',
    options: ['Design', 'Documentação', 'Pesquisa'],
  },
  { id: 'date', name: 'Prazo', type: 'date' },
]
export const defaultViews = [
  { id: 'table', name: 'Tabela', type: 'table' },
  { id: 'board', name: 'Quadro', type: 'board' },
]
export function seed(store) {
  const add = (id, title, meta = {}, parent = null, kind = 'page') =>
    store.create({ id, title, parent, kind, meta })
  add('home', 'Central do workspace', {
    quickLinks: ['guide', 'notes', 'wiki'],
    linkedDb: 'projects',
    icon: 'compass',
    cover: 'atlas',
    favorite: true,
    description:
      'Seu ponto de partida para projetos, notas e conhecimento compartilhado.',
  })
  add(
    'projects',
    'Projetos',
    {
      icon: 'layers',
      favorite: true,
      fields: defaultFields,
      views: defaultViews,
    },
    null,
    'database',
  )
  add('guide', 'Guia do workspace', {
    icon: 'book',
    cover: 'mountain',
    description: 'Como trabalhar no Atlas',
    intro:
      'Use a barra lateral para navegar entre páginas. Digite / em uma linha vazia para inserir um bloco. Use Ctrl + K para encontrar uma página e o menu ••• para exportar seu documento.',
  })
  add('notes', 'Notas de reunião', {
    icon: 'notebook',
    cover: 'desert',
    description: 'Conversas e decisões',
    intro:
      'Crie uma subpágina por reunião. Registre a pauta, as decisões e os próximos passos.',
  })
  add('wiki', 'Base de conhecimento', {
    icon: 'library',
    cover: 'night',
    description: 'Referências e aprendizados',
    intro:
      'Organize suas referências em subpáginas. Cole links entre documentos para conectar ideias.',
  })
  add('journal', 'Rascunhos', {
    icon: 'pen',
    description: 'Um lugar para começar a escrever.',
  })
  add(
    'identity',
    'Identidade do estúdio',
    { icon: 'palette', values: { status: 'Em andamento', category: 'Design' } },
    'projects',
  )
  add(
    'handbook',
    'Manual da equipe',
    { icon: 'book', values: { status: 'Planejado', category: 'Documentação' } },
    'projects',
  )
  add(
    'references',
    'Acervo de referências',
    {
      icon: 'telescope',
      values: { status: 'Planejado', category: 'Pesquisa' },
    },
    'projects',
  )
}
