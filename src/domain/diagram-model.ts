/**
 * DiagramModel — a provider-neutral, structured representation of a class
 * diagram. The LLM produces THIS (validated JSON), never diagram syntax; a
 * renderer turns it into a concrete format (Mermaid). Because rendering is
 * deterministic, the emitted diagram is always syntactically valid.
 */
export type ClassNodeKind = 'class' | 'interface' | 'abstract' | 'enum';

export type RelationshipKind =
  | 'extends' // from is a subclass of to
  | 'implements' // from implements interface to
  | 'composition' // from owns to (strong lifecycle)
  | 'aggregation' // from has to (weak)
  | 'association' // from references to
  | 'dependency'; // from uses/depends on to

export interface ClassNode {
  /** Unique identity; referenced by relationships and used as display name. */
  readonly name: string;
  readonly kind: ClassNodeKind;
  /** Short member strings, e.g. "- gateway: PaymentGateway". */
  readonly attributes: readonly string[];
  /** Short member strings, e.g. "+ charge(order: Order): Receipt". */
  readonly methods: readonly string[];
}

export interface Relationship {
  /** Name of the source node (must match a node's name). */
  readonly from: string;
  /** Name of the target node (must match a node's name). */
  readonly to: string;
  readonly kind: RelationshipKind;
  readonly label?: string;
}

export interface DiagramModel {
  readonly title?: string;
  readonly nodes: readonly ClassNode[];
  readonly relationships: readonly Relationship[];
}
