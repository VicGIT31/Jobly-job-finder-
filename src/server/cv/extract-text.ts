// pdf-parse/index.js exécute un auto-test au chargement quand `module.parent`
// est absent (`if (!module.parent) { lit ./test/data/05-versions-space.pdf }`)
// — vrai sous le bundling webpack de Next.js, ce qui fait planter le build
// (ENOENT sur un fichier de test qui n'existe pas dans l'image). Contourné en
// important directement l'implémentation interne, qui n'a pas ce garde-fou.
// Voir node_modules/pdf-parse/index.js.
import pdfParse from "pdf-parse/lib/pdf-parse.js";

export type ExtractedCvDocument = {
  rawText: string;
  text: string;
  pageCount: number;
  charCount: number;
};

/**
 * Extrait le document texte complet et ses métadonnées de pagination depuis un
 * buffer PDF. Retourne `null` uniquement si le flux PDF est corrompu ou lève
 * une exception dans `pdf-parse`. Contrairement à `extractCvText`, conserve un
 * objet valide même lorsque `text` est vide ou très court (< 50 caractères), ce
 * qui permet à l'analyseur ATS de diagnostiquer explicitement un PDF scanné ou
 * exporté en image sans couche texte.
 */
export async function extractCvDocument(buffer: Buffer): Promise<ExtractedCvDocument | null> {
  try {
    // `pdf.js` v1.10.100 (embarqué par `pdf-parse`) clone les vues binaires via
    // `new value.constructor(arrayBuffer, byteOffset, byteLength)` : sur un `Buffer`
    // Node alloué dans le pool partagé (`byteOffset > 0`), `new Buffer(ab, ...)`
    // ignore `byteOffset` et échoue en « bad XRef entry ». Un `Uint8Array` dédié
    // (`byteOffset === 0`, `constructor === Uint8Array`) évite ce piège.
    const pdfBytes = Uint8Array.from(buffer) as unknown as Buffer;
    const result = await pdfParse(pdfBytes);
    const rawText = typeof result.text === "string" ? result.text : "";
    const text = rawText.trim();
    const pageCount = Math.max(1, result.numpages || 1);
    return {
      rawText,
      text,
      pageCount,
      charCount: text.length,
    };
  } catch {
    return null;
  }
}

/**
 * Extrait le texte brut d'un CV PDF. Purement lexical (pas d'IA) : sert de
 * base à `analyze.ts` pour comparer le CV à une offre. Retourne `null` sur
 * un PDF illisible (scanné sans couche texte, corrompu…) plutôt que de
 * lever — un CV illisible ne doit jamais bloquer l'upload lui-même.
 */
export async function extractCvText(buffer: Buffer): Promise<string | null> {
  const doc = await extractCvDocument(buffer);
  if (!doc) return null;
  return doc.charCount >= 50 ? doc.text : null;
}
