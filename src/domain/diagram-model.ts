export type ClassNodeKind = 'class' | 'interface' | 'abstract' | 'enum';

export type RelationshipKind =
  | 'extends'
  | 'implements'
  | 'composition'
  | 'aggregation'
  | 'association'
  | 'dependency';

export interface ClassNode {
  readonly name: string;
  readonly kind: ClassNodeKind;
  readonly attributes: readonly string[];
  readonly methods: readonly string[];
}

export interface Relationship {
  readonly from: string;
  readonly to: string;
  readonly kind: RelationshipKind;
  readonly label?: string;
}

export interface DiagramModel {
  readonly title?: string;
  readonly nodes: readonly ClassNode[];
  readonly relationships: readonly Relationship[];
}
