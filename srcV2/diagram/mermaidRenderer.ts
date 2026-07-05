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

const PALETTE = [
  'fill:#E0E7FF,stroke:#4f46e5,color:#111',
  'fill:#DCFCE7,stroke:#16a34a,color:#111',
  'fill:#FFE4E6,stroke:#e11d48,color:#111',
  'fill:#FEF3C7,stroke:#d97706,color:#111',
  'fill:#F3E8FF,stroke:#9333ea,color:#111',
  'fill:#CCFBF1,stroke:#0d9488,color:#111',
  'fill:#FFEDD5,stroke:#ea580c,color:#111',
  'fill:#E2E8F0,stroke:#475569,color:#111',
];

export class MermaidRenderer {
  public render(model: DiagramModel): string {
    const lines = this.startDiagram(model.title);
    const identifiers = this.assignIdentifiers(model.nodes);
    this.renderModuleBoxes(lines, model.nodes, identifiers);
    this.renderClassBodies(lines, model.nodes, identifiers);
    this.renderModuleColors(lines, model.nodes, identifiers);
    this.renderRelationships(lines, model.relationships, identifiers);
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

  private renderModuleBoxes(lines: string[], nodes: readonly ClassNode[], identifiers: Map<string, string>): void {
    const byModule = groupByModule(nodes);
    for (const [moduleName, moduleNodes] of byModule) {
      this.renderNamespace(lines, moduleName, moduleNodes, identifiers);
    }
  }

  private renderNamespace(
    lines: string[],
    moduleName: string,
    moduleNodes: ClassNode[],
    identifiers: Map<string, string>,
  ): void {
    lines.push(`namespace ${sanitizeIdentifier(moduleName)} {`);
    for (const node of moduleNodes) {
      const identifier = identifiers.get(node.name)!;
      lines.push(`  ${this.classDeclaration(node, identifier)}`);
    }
    lines.push('}');
  }

  private classDeclaration(node: ClassNode, identifier: string): string {
    const label = identifier === node.name ? '' : `["${sanitizeLabel(node.name)}"]`;
    return `class ${identifier}${label}`;
  }

  private renderClassBodies(lines: string[], nodes: readonly ClassNode[], identifiers: Map<string, string>): void {
    for (const node of nodes) {
      const identifier = identifiers.get(node.name)!;
      this.appendClassBody(lines, node, identifier);
    }
  }

  private appendClassBody(lines: string[], node: ClassNode, identifier: string): void {
    const annotation = ANNOTATIONS[node.kind];
    if (annotation) {
      lines.push(`${annotation} ${identifier}`);
    }
    this.appendMembers(lines, node, identifier);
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

  private renderModuleColors(lines: string[], nodes: readonly ClassNode[], identifiers: Map<string, string>): void {
    const styleByModule = this.declareModuleStyles(lines, nodes);
    for (const node of nodes) {
      const identifier = identifiers.get(node.name)!;
      const style = styleByModule.get(moduleOf(node))!;
      lines.push(`class ${identifier}:::${style}`);
    }
  }

  private declareModuleStyles(lines: string[], nodes: readonly ClassNode[]): Map<string, string> {
    const styleByModule = new Map<string, string>();
    for (const moduleName of distinctModules(nodes)) {
      const styleName = `m${styleByModule.size}`;
      const palette = PALETTE[styleByModule.size % PALETTE.length];
      lines.push(`classDef ${styleName} ${palette}`);
      styleByModule.set(moduleName, styleName);
    }
    return styleByModule;
  }

  private renderRelationships(
    lines: string[],
    relationships: readonly Relationship[],
    identifiers: Map<string, string>,
  ): void {
    for (const relationship of relationships) {
      this.appendRelationship(lines, relationship, identifiers);
    }
  }

  private appendRelationship(
    lines: string[],
    relationship: Relationship,
    identifiers: Map<string, string>,
  ): void {
    const from = identifiers.get(relationship.from);
    const to = identifiers.get(relationship.to);
    if (!from || !to) {
      return;
    }
    const label = relationship.label ? ` : ${sanitizeLabel(relationship.label)}` : '';
    const arrow = ARROWS[relationship.kind](from, to);
    lines.push(`${arrow}${label}`);
  }
}

function groupByModule(nodes: readonly ClassNode[]): Map<string, ClassNode[]> {
  const byModule = new Map<string, ClassNode[]>();
  for (const node of nodes) {
    const key = moduleOf(node);
    const group = byModule.get(key) ?? [];
    group.push(node);
    byModule.set(key, group);
  }
  return byModule;
}

function distinctModules(nodes: readonly ClassNode[]): string[] {
  const grouped = groupByModule(nodes);
  return [...grouped.keys()];
}

function moduleOf(node: ClassNode): string {
  return node.module || 'ungrouped';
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
