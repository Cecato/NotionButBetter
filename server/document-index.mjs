import { XmlText } from 'yjs'
export function indexDocument(doc) {
  const targets = new Set(),
    text = []
  function visit(node) {
    if (node instanceof XmlText) {
      for (const part of node.toDelta()) {
        if (typeof part.insert === 'string') text.push(part.insert)
        const href = part.attributes?.link?.href
        if (typeof href === 'string') {
          const match = href.match(/^(?:(?:https?:\/\/[^/]+)?\/)?#([\w-]+)$/)
          if (match) targets.add(match[1])
        }
      }
    } else if (node.toArray) node.toArray().forEach(visit)
  }
  visit(doc.getXmlFragment('blocks'))
  return { text: text.join(' '), targets }
}
