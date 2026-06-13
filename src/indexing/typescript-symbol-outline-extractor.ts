import ts from 'typescript';
import type { SymbolOutlineExtractor } from './symbol-outline-extractor.js';

const SUPPORTED_EXTENSIONS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'];

/**
 * TypeScriptSymbolOutlineExtractor — extracts top-level declarations from
 * TS/JS files using the TypeScript compiler API (pure JS, no native deps).
 *
 * Single concern: turn source text into a list of symbol descriptors. It does
 * no I/O — the caller supplies the file content.
 */
export class TypeScriptSymbolOutlineExtractor implements SymbolOutlineExtractor {
  supports(relativePath: string): boolean {
    const lower = relativePath.toLowerCase();
    return SUPPORTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
  }

  extract(relativePath: string, content: string): string[] {
    const source = ts.createSourceFile(
      relativePath,
      content,
      ts.ScriptTarget.Latest,
      /* setParentNodes */ false,
    );

    const symbols: string[] = [];
    for (const statement of source.statements) {
      const descriptor = this.describeStatement(statement);
      if (descriptor !== null) symbols.push(descriptor);
    }
    return symbols;
  }

  private describeStatement(statement: ts.Statement): string | null {
    if (ts.isClassDeclaration(statement) && statement.name) {
      return `class ${statement.name.text}`;
    }
    if (ts.isInterfaceDeclaration(statement)) {
      return `interface ${statement.name.text}`;
    }
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      return `function ${statement.name.text}`;
    }
    if (ts.isTypeAliasDeclaration(statement)) {
      return `type ${statement.name.text}`;
    }
    if (ts.isEnumDeclaration(statement)) {
      return `enum ${statement.name.text}`;
    }
    if (ts.isVariableStatement(statement) && this.isExported(statement)) {
      const names = statement.declarationList.declarations
        .map((decl) => (ts.isIdentifier(decl.name) ? decl.name.text : null))
        .filter((name): name is string => name !== null);
      if (names.length > 0) return `const ${names.join(', ')}`;
    }
    return null;
  }

  private isExported(statement: ts.Statement): boolean {
    const modifiers = ts.canHaveModifiers(statement) ? ts.getModifiers(statement) : undefined;
    return modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) ?? false;
  }
}
