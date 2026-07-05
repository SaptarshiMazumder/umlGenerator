import ts from 'typescript';

const SUPPORTED_EXTENSIONS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'];

export class SourceFileOutliner {
  public supports(relativePath: string): boolean {
    const lower = relativePath.toLowerCase();
    return SUPPORTED_EXTENSIONS.some((extension) => lower.endsWith(extension));
  }

  public outline(relativePath: string, content: string): string[] {
    const source = ts.createSourceFile(relativePath, content, ts.ScriptTarget.Latest, false);
    return source.statements
      .map((statement) => this.describeStatement(statement))
      .filter((descriptor): descriptor is string => descriptor !== null);
  }

  private describeStatement(statement: ts.Statement): string | null {
    return this.describeDeclaration(statement) ?? this.describeExportedConst(statement);
  }

  private describeDeclaration(statement: ts.Statement): string | null {
    if (ts.isClassDeclaration(statement) && statement.name) {
      return `class ${statement.name.text}`;
    }
    if (ts.isInterfaceDeclaration(statement)) {
      return `interface ${statement.name.text}`;
    }
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      return `function ${statement.name.text}`;
    }
    return this.describeTypeOrEnum(statement);
  }

  private describeTypeOrEnum(statement: ts.Statement): string | null {
    if (ts.isTypeAliasDeclaration(statement)) {
      return `type ${statement.name.text}`;
    }
    if (ts.isEnumDeclaration(statement)) {
      return `enum ${statement.name.text}`;
    }
    return null;
  }

  private describeExportedConst(statement: ts.Statement): string | null {
    if (!ts.isVariableStatement(statement) || !this.isExported(statement)) {
      return null;
    }
    const names = statement.declarationList.declarations
      .map((declaration) => (ts.isIdentifier(declaration.name) ? declaration.name.text : null))
      .filter((name): name is string => name !== null);
    return names.length > 0 ? `const ${names.join(', ')}` : null;
  }

  private isExported(statement: ts.Statement): boolean {
    const modifiers = ts.canHaveModifiers(statement) ? ts.getModifiers(statement) : undefined;
    return modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) ?? false;
  }
}
