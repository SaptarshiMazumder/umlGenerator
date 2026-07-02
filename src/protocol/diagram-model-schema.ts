import { z } from 'zod';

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
