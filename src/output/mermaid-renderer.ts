import type {
  ClassNode,
  ClassNodeKind,
  DiagramModel,
  Relationship,
  RelationshipKind,
} from '../domain/diagram-model.js';

/**
 * MermaidRenderer — deterministically renders a validated DiagramModel into
 * Mermaid `classDiagram` syntax.
 *
 * Because this code (not the LLM) writes the syntax, the output is always
 * syntactically valid: identifiers and members are sanitized to Mermaid-safe
 * forms, and relationships that reference unknown nodes are dropped rather than
 * emitted as broken lines.
 */
export class MermaidRenderer {
  render(model: DiagramModel): string {
    const lines: string[] = [];
    if (model.title) lines.push(`%% ${model.title.replace(/[\r\n]+/g, ' ').trim()}`);
    lines.push('classDiagram');

    const identifierByName = this.assignIdentifiers(model.nodes);

    for (const node of model.nodes) {
      const identifier = identifierByName.get(node.name);
      if (identifier) lines.push(...this.renderClass(node, identifier));
    }

    for (const relationship of model.relationships) {
      const rendered = this.renderRelationship(relationship, identifierByName);
      if (rendered) lines.push(rendered);
    }

    return lines.join('\n');
  }

  /** Maps each unique node name to a unique Mermaid-safe identifier. */
  private assignIdentifiers(nodes: readonly ClassNode[]): Map<string, string> {
    const byName = new Map<string, string>();
    const used = new Set<string>();
    for (const node of nodes) {
      if (byName.has(node.name)) continue; // duplicate name — keep the first
      byName.set(node.name, this.uniqueIdentifier(node.name, used));
    }
    return byName;
  }

  private renderClass(node: ClassNode, identifier: string): string[] {
    // Line form only (declaration, standalone annotation, `Id : member`). Every
    // construct here is valid across Mermaid versions — no block/label combo.
    const label = identifier === node.name ? '' : `["${sanitizeLabel(node.name)}"]`;
    const lines: string[] = [`class ${identifier}${label}`];

    const annotation = annotationFor(node.kind);
    if (annotation) lines.push(`${annotation} ${identifier}`);

    for (const attribute of node.attributes) {
      const member = sanitizeMember(attribute);
      if (member) lines.push(`${identifier} : ${member}`);
    }
    for (const method of node.methods) {
      const member = ensureCallable(sanitizeMember(method));
      if (member) lines.push(`${identifier} : ${member}`);
    }
    return lines;
  }

  private renderRelationship(
    relationship: Relationship,
    identifierByName: Map<string, string>,
  ): string | null {
    const from = identifierByName.get(relationship.from);
    const to = identifierByName.get(relationship.to);
    if (!from || !to) return null; // dangling reference — drop to keep output valid

    const arrow = arrowFor(relationship.kind, from, to);
    const label = relationship.label ? ` : ${sanitizeLabel(relationship.label)}` : '';
    return `${arrow}${label}`;
  }

  private uniqueIdentifier(name: string, used: Set<string>): string {
    const base = sanitizeIdentifier(name);
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate)) {
      candidate = `${base}_${suffix++}`;
    }
    used.add(candidate);
    return candidate;
  }
}

function annotationFor(kind: ClassNodeKind): string {
  switch (kind) {
    case 'interface':
      return '<<interface>>';
    case 'abstract':
      return '<<abstract>>';
    case 'enum':
      return '<<enumeration>>';
    case 'class':
      return '';
  }
}

/** Mermaid arrows. Direction convention matches RelationshipKind semantics. */
function arrowFor(kind: RelationshipKind, from: string, to: string): string {
  switch (kind) {
    case 'extends':
      return `${to} <|-- ${from}`;
    case 'implements':
      return `${to} <|.. ${from}`;
    case 'composition':
      return `${from} *-- ${to}`;
    case 'aggregation':
      return `${from} o-- ${to}`;
    case 'association':
      return `${from} --> ${to}`;
    case 'dependency':
      return `${from} ..> ${to}`;
  }
}

function sanitizeIdentifier(name: string): string {
  let id = name.trim().replace(/[^A-Za-z0-9_]/g, '_');
  if (id === '') id = 'Node';
  if (/^[0-9]/.test(id)) id = `_${id}`;
  return id;
}

/**
 * Reduces an arbitrary member string (often a raw TS signature) to a form that
 * Mermaid's class-member grammar always accepts. The member line is
 * `Class : member`, so any stray `:` breaks it; likewise `|`, `[]`, braces,
 * quotes, and unbalanced generic tildes. We neutralize all of them.
 */
function sanitizeMember(raw: string): string {
  let member = raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[{}`"']/g, '') // braces, backticks, quotes
    .replace(/</g, '~') // generics open
    .replace(/>/g, '~') // generics close
    .replace(/[[\]]/g, '') // array brackets
    .replace(/\|/g, '/') // union types
    .replace(/:/g, ' ') // <-- the stray colon that breaks `Class : member`
    .replace(/\s+/g, ' ')
    .trim();

  // Unbalanced generic tildes would still trip the parser — drop them all.
  if (countChar(member, '~') % 2 !== 0) {
    member = member.replace(/~/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return member;
}

function countChar(text: string, char: string): number {
  let count = 0;
  for (const c of text) if (c === char) count++;
  return count;
}

/** Ensures a method line has parentheses so Mermaid treats it as a method. */
function ensureCallable(member: string): string {
  if (member === '' || member.includes('(')) return member;
  return `${member}()`;
}

function sanitizeLabel(raw: string): string {
  // Strip characters that would break a `["..."]` label or a relationship label.
  return raw.replace(/[\r\n:"[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
}
