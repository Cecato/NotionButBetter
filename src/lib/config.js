// CONFIGURAÇÕES DO USUÁRIO  (fácil de editar por humanos E por IA)
// ---------------------------------------------------------------------------
// Arquivo em disco:  <userData>/config.json   (abra pelo botão em Configurações > Avançado)
// - É recarregado AO VIVO quando salvo por fora (editor de texto, Claude, etc.).
// - Chaves ausentes usam o padrão de DEFAULT_CONFIG. Valores inválidos são ignorados.
// - Para ADICIONAR uma nova configuração: 1) coloque em DEFAULT_CONFIG, 2) descreva em CONFIG_FIELDS
//   (a tela de Configurações é gerada daí), 3) aplique em applyConfig() ou leia com useConfig().
import fs from 'fs'
import path from 'path'
import { A } from './appdata'

export const DEFAULT_CONFIG = {
  theme: 'dark', // 'dark' | 'light' | 'system'
  accentColor: '#4a9eff',
  fontSize: 14, // px, interface em geral
  fontFamily: '', // vazio = Segoe UI. Ex: "Inter, sans-serif"
  density: 'comfortable', // 'comfortable' | 'compact'
  sidebarWidth: 280, // px
  pageWidth: 820, // px, largura máxima do texto das páginas
  editorFontSize: 16, // px, texto dos blocos
  showPeopleSection: true,
  confirmDelete: true,
  defaultTemplate: 'default', // 'default' | 'gamedev' | 'blank'
  defaultBoardView: 'kanban', // 'kanban' | 'list'
  // Sobrescreve cores do tema. Chaves: bg bg2 bg3 hover hover2 line text dim sel danger
  colors: { dark: {}, light: {} },
  // CSS livre aplicado por último. Ex: ".trow { font-size: 15px }"
  customCss: ''
}

// Descrição de cada campo: gera a tela de Configurações e o "prompt para IA".
export const CONFIG_FIELDS = [
  { section: 'Aparência', key: 'theme', label: 'Tema', type: 'select', options: [['dark', 'Escuro'], ['light', 'Claro'], ['system', 'Seguir o sistema']] },
  { section: 'Aparência', key: 'accentColor', label: 'Cor de destaque', type: 'color' },
  { section: 'Aparência', key: 'fontSize', label: 'Tamanho da fonte da interface', type: 'range', min: 11, max: 20, step: 1, unit: 'px' },
  { section: 'Aparência', key: 'fontFamily', label: 'Fonte (família CSS)', type: 'text', placeholder: 'Segoe UI (padrão)' },
  { section: 'Aparência', key: 'density', label: 'Densidade', type: 'select', options: [['comfortable', 'Confortável'], ['compact', 'Compacta']] },
  { section: 'Layout', key: 'sidebarWidth', label: 'Largura da barra lateral', type: 'range', min: 200, max: 460, step: 10, unit: 'px' },
  { section: 'Layout', key: 'pageWidth', label: 'Largura do texto das páginas', type: 'range', min: 560, max: 1400, step: 20, unit: 'px' },
  { section: 'Layout', key: 'showPeopleSection', label: 'Mostrar seção "Pessoas" na barra lateral', type: 'bool' },
  { section: 'Editor', key: 'editorFontSize', label: 'Tamanho da fonte do editor', type: 'range', min: 12, max: 24, step: 1, unit: 'px' },
  { section: 'Comportamento', key: 'confirmDelete', label: 'Confirmar antes de excluir', type: 'bool' },
  { section: 'Comportamento', key: 'defaultTemplate', label: 'Modelo padrão de novos projetos', type: 'select', options: [['default', 'Padrão'], ['gamedev', 'Game dev'], ['blank', 'Em branco']] },
  { section: 'Comportamento', key: 'defaultBoardView', label: 'Visão padrão do quadro de tarefas', type: 'select', options: [['kanban', 'Quadro'], ['list', 'Lista']] }
]

export const COLOR_TOKENS = ['bg', 'bg2', 'bg3', 'hover', 'hover2', 'line', 'text', 'dim', 'sel', 'danger']

export const configFile = () => path.join(A.dataDir, 'config.json')

function sanitize (raw) {
  const out = JSON.parse(JSON.stringify(DEFAULT_CONFIG))
  if (!raw || typeof raw !== 'object') return out
  for (const k of Object.keys(DEFAULT_CONFIG)) {
    if (!(k in raw)) continue
    const d = DEFAULT_CONFIG[k]; const v = raw[k]
    if (k === 'colors') {
      for (const th of ['dark', 'light']) if (v && typeof v[th] === 'object') out.colors[th] = { ...v[th] }
    } else if (typeof v === typeof d) out[k] = v
  }
  for (const f of CONFIG_FIELDS) {
    if (f.type === 'select' && !f.options.some(o => o[0] === out[f.key])) out[f.key] = DEFAULT_CONFIG[f.key]
    if (f.type === 'range') out[f.key] = Math.min(f.max, Math.max(f.min, Number(out[f.key]) || DEFAULT_CONFIG[f.key]))
  }
  return out
}

export function loadConfig () {
  let raw = null
  try { raw = JSON.parse(fs.readFileSync(configFile(), 'utf8')) } catch {}
  const cfg = sanitize(raw)
  if (!raw) writeConfig(cfg) // cria o arquivo na primeira vez, para ser descobrível
  return cfg
}

export function writeConfig (cfg) {
  const body = { _readme: 'Edite à vontade; o app recarrega ao salvar. Veja src/lib/config.js (DEFAULT_CONFIG / CONFIG_FIELDS) e CLAUDE.md.', ...cfg }
  const text = JSON.stringify(body, null, 2)
  fs.writeFileSync(configFile(), text)
  return text
}

export const parseConfigText = text => sanitize(JSON.parse(text))

let lastKeys = []
export function applyConfig (cfg) {
  const root = document.documentElement
  const theme = cfg.theme === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : cfg.theme
  root.dataset.theme = theme
  root.dataset.density = cfg.density
  const s = root.style
  lastKeys.forEach(k => s.removeProperty(k))
  const set = (k, v) => { s.setProperty(k, v); lastKeys.push(k) }
  lastKeys = []
  set('--accent', cfg.accentColor)
  set('--font-size', cfg.fontSize + 'px')
  set('--editor-fs', cfg.editorFontSize + 'px')
  set('--sidebar-w', cfg.sidebarWidth + 'px')
  set('--page-w', cfg.pageWidth + 'px')
  if (cfg.fontFamily.trim()) set('--font', cfg.fontFamily)
  for (const [k, v] of Object.entries(cfg.colors[theme] || {})) if (COLOR_TOKENS.includes(k) && typeof v === 'string') set('--' + k, v)
  let st = document.getElementById('nbb-custom-css')
  if (!st) { st = document.createElement('style'); st.id = 'nbb-custom-css'; document.head.append(st) }
  st.textContent = cfg.customCss || ''
}

// texto pronto para colar numa IA (Claude etc.)
export function aiPrompt () {
  const lines = CONFIG_FIELDS.map(f => `- ${f.key}: ${f.label}${f.options ? ' [' + f.options.map(o => o[0]).join(' | ') + ']' : ''}${f.type === 'range' ? ` (${f.min}–${f.max}${f.unit || ''})` : ''}`)
  return `Quero customizar o NotionButBetter. Edite este arquivo JSON (o app recarrega ao salvar):
${configFile()}

Chaves disponíveis:
${lines.join('\n')}
- colors.dark / colors.light: sobrescreve cores. Tokens: ${COLOR_TOKENS.join(', ')} (valores CSS, ex "#101820")
- customCss: CSS livre aplicado por último (classes úteis: .side .trow .tree .page .block .tcard .col .btn .menu .modal)

Mantenha o JSON válido e não remova a chave "_readme". O código-fonte está documentado em CLAUDE.md.

O que eu quero mudar: `
}
