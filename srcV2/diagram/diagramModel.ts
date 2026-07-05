import { z } from 'zod';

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
  readonly module: string;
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

const classNodeSchema = z.object({
  name: z.string().min(1),
  module: z.string().default(''),
  kind: z.enum(['class', 'interface', 'abstract', 'enum']).default('class'),
  attributes: z.array(z.string()).default([]),
  methods: z.array(z.string()).default([]),
});

const relationshipSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  kind: z.enum(['extends', 'implements', 'composition', 'aggregation', 'association', 'dependency']),
  label: z.string().optional(),
});

export const diagramModelSchema = z.object({
  title: z.string().optional(),
  nodes: z.array(classNodeSchema).min(1),
  relationships: z.array(relationshipSchema).default([]),
});
