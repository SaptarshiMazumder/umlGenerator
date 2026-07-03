import { promises as fs } from 'node:fs';
import path from 'node:path';

export async function writeDiagram(mermaid: string, outFile: string | undefined): Promise<void> {
  if (outFile) {
    const resolved = path.resolve(outFile);
    await fs.writeFile(resolved, `${mermaid}\n`, 'utf8');
    process.stderr.write(`Wrote diagram to ${resolved}\n`);
  } else {
    process.stdout.write(`${mermaid}\n`);
  }
}
