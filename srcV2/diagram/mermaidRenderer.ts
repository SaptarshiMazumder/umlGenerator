import type {
  ClassNode,
  ClassNodeKind,
  DiagramModel,
  Relationship,
  RelationshipKind,
} from './diagramModel.js';

const ANNOTATIONS: Record<ClassNodeKind, string> = {
  class: '',
  interface: '<<interface>>',
  abstract: '<<abstract>>',
  enum: '<<enumeration>>',
};

const ARROWS: Record<RelationshipKind, (from: string, to: string) => string> = {
  extends: (from, to) => `${to} <|-- ${from}`,
  implements: (from, to) => `${to} <|.. ${from}`,
  composition: (from, to) => `${from} *-- ${to}`,
  aggregation: (from, to) => `${from} o-- ${to}`,
  association: (from, to) => `${from} --> ${to}`,
  dependency: (from, to) => `${from} ..> ${to}`,
};

export class MermaidRenderer {
  public render(model: DiagramModel): string {
    const lines = this.startDiagram(model.title);
    const identifierByName = this.assignIdentifiers(model.nodes);
    this.renderNodes(lines, model.nodes, identifierByName);
    this.renderRelationships(lines, model.relationships, identifierByName);
    return lines.join('\n');
  }

  private startDiagram(title: string | undefined): string[] {
    const lines: string[] = [];
    if (title) {
      lines.push(`%% ${title.replace(/[\r\n]+/g, ' ').trim()}`);
    }
    lines.push('classDiagram');
    return lines;
  }

  private assignIdentifiers(nodes: readonly ClassNode[]): Map<string, string> {
    const byName = new Map<string, string>();
    const used = new Set<string>();
    for (const node of nodes) {
      if (!byName.has(node.name)) {
        const identifier = uniqueIdentifier(node.name, used);
        byName.set(node.name, identifier);
      }
    }
    return byName;
  }

  private renderNodes(lines: string[], nodes: readonly ClassNode[], identifierByName: Map<string, string>): void {
    for (const node of nodes) {
      const classLines = this.renderClass(node, identifierByName);
      lines.push(...classLines);
    }
  }

  private renderClass(node: ClassNode, identifierByName: Map<string, string>): string[] {
    const identifier = identifierByName.get(node.name)!;
    const declaration = this.classDeclaration(node, identifier);
    const lines = [declaration];
    const annotation = ANNOTATIONS[node.kind];
    if (annotation) {
      lines.push(`${annotation} ${identifier}`);
    }
    this.appendMembers(lines, node, identifier);
    return lines;
  }

  private classDeclaration(node: ClassNode, identifier: string): string {
    const label = identifier === node.name ? '' : `["${sanitizeLabel(node.name)}"]`;
    return `class ${identifier}${label}`;
  }

  private appendMembers(lines: string[], node: ClassNode, identifier: string): void {
    for (const attribute of node.attributes) {
      this.appendMember(lines, identifier, attribute, false);
    }
    for (const method of node.methods) {
      this.appendMember(lines, identifier, method, true);
    }
  }

  private appendMember(lines: string[], identifier: string, raw: string, isMethod: boolean): void {
    const sanitized = sanitizeMember(raw);
    const member = isMethod ? ensureCallable(sanitized) : sanitized;
    if (member) {
      lines.push(`${identifier} : ${member}`);
    }
  }

  private renderRelationships(
    lines: string[],
    relationships: readonly Relationship[],
    identifierByName: Map<string, string>,
  ): void {
    for (const relationship of relationships) {
      this.appendRelationship(lines, relationship, identifierByName);
    }
  }

  private appendRelationship(
    lines: string[],
    relationship: Relationship,
    identifierByName: Map<string, string>,
  ): void {
    const from = identifierByName.get(relationship.from);
    const to = identifierByName.get(relationship.to);
    if (!from || !to) {
      return;
    }
    const label = relationship.label ? ` : ${sanitizeLabel(relationship.label)}` : '';
    const arrow = ARROWS[relationship.kind](from, to);
    lines.push(`${arrow}${label}`);
  }
}

function uniqueIdentifier(name: string, used: Set<string>): string {
  const base = sanitizeIdentifier(name);
  let candidate = base;
  let suffix = 2;
  while (used.has(candidate)) {
    candidate = `${base}_${suffix++}`;
  }
  used.add(candidate);
  return candidate;
}

function sanitizeIdentifier(name: string): string {
  let identifier = name.trim().replace(/[^A-Za-z0-9_]/g, '_');
  if (identifier === '') {
    identifier = 'Node';
  }
  if (/^[0-9]/.test(identifier)) {
    identifier = `_${identifier}`;
  }
  return identifier;
}

function sanitizeMember(raw: string): string {
  const member = raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[{}`"']/g, '')
    .replace(/</g, '~')
    .replace(/>/g, '~')
    .replace(/[[\]]/g, '')
    .replace(/\|/g, '/')
    .replace(/:/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return countChar(member, '~') % 2 === 0 ? member : member.replace(/~/g, ' ').replace(/\s+/g, ' ').trim();
}

function ensureCallable(member: string): string {
  if (member === '' || member.includes('(')) {
    return member;
  }
  return `${member}()`;
}

function sanitizeLabel(raw: string): string {
  return raw.replace(/[\r\n:"[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function countChar(text: string, char: string): number {
  let count = 0;
  for (const character of text) {
    if (character === char) {
      count++;
    }
  }
  return count;
}
