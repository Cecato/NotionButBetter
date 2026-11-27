import {
  Compass,
  Layers3,
  BookOpen,
  NotebookPen,
  LibraryBig,
  PenLine,
  Palette,
  Telescope,
  FileText,
  Table2,
  Map,
  Leaf,
  Flag,
  Folder,
  Sun,
} from 'lucide-react'
const icons = {
  compass: Compass,
  layers: Layers3,
  book: BookOpen,
  notebook: NotebookPen,
  library: LibraryBig,
  pen: PenLine,
  palette: Palette,
  telescope: Telescope,
  file: FileText,
  table: Table2,
  map: Map,
  leaf: Leaf,
  flag: Flag,
  folder: Folder,
  sun: Sun,
}
export const iconNames = Object.keys(icons)
export function PageIcon({
  name = 'file',
  size = 17,
}: {
  name?: string
  size?: number
}) {
  const Icon = icons[name as keyof typeof icons]
  return Icon ? (
    <Icon size={size} strokeWidth={1.65} />
  ) : (
    <span style={{ fontSize: size, lineHeight: 1 }}>{name}</span>
  )
}
