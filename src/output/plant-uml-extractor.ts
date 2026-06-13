export interface PlantUmlResult {
  readonly puml: string;
  /** False when no @startuml/@enduml markers were found (output may be malformed). */
  readonly wellFormed: boolean;
}

/**
 * PlantUmlExtractor — isolates the PlantUML document from the model's answer.
 *
 * The protocol asks the model for a bare @startuml…@enduml document, but this
 * defends against stray code fences or surrounding prose by extracting the
 * block between the first @startuml and the last @enduml. Pure, no I/O.
 */
export class PlantUmlExtractor {
  extract(answer: string): PlantUmlResult {
    const cleaned = answer.replace(/```[a-z]*/gi, '').trim();

    const start = cleaned.indexOf('@startuml');
    const end = cleaned.lastIndexOf('@enduml');
    if (start !== -1 && end !== -1 && end > start) {
      return {
        puml: cleaned.slice(start, end + '@enduml'.length).trim(),
        wellFormed: true,
      };
    }

    return { puml: cleaned, wellFormed: false };
  }
}
