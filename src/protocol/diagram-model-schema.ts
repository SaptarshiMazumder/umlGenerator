import { z } from 'zod';

/**
 * Zod schema for the DiagramModel the model must emit. Owning this here (not in
 * domain) keeps the domain types dependency-free. Strict validation means a
 * malformed diagram triggers the orchestrator's repair turn instead of
 * producing a broken render.
 */
const classNodeKindSchema = z.enum(['class', 'interface', 'abstract', 'enum']);

const relationshipKindSchema = z.enum([
  'extends',
  'implements',
  'composition',
  'aggregation',
  'association',
  'dependency',
]);

const classNodeSchema = z.object({
  name: z.string().min(1),
  kind: classNodeKindSchema.default('class'),
  attributes: z.array(z.string()).default([]),
  methods: z.array(z.string()).default([]),
});

const relationshipSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  kind: relationshipKindSchema,
  label: z.string().optional(),
});

export const diagramModelSchema = z.object({
  title: z.string().optional(),
  nodes: z.array(classNodeSchema).min(1),
  relationships: z.array(relationshipSchema).default([]),
});
