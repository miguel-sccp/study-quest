// Copies runtime assets that must be available offline (OCR engine + Portuguese language data,
// PDF standard fonts) into public/vendor. Run automatically before dev/build.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const out = join(here, '..', 'public', 'vendor');
mkdirSync(join(out, 'ocr', 'core'), { recursive: true });
mkdirSync(join(out, 'ocr', 'lang'), { recursive: true });

const tessDir = dirname(require.resolve('tesseract.js/package.json'));
cpSync(join(tessDir, 'dist', 'worker.min.js'), join(out, 'ocr', 'worker.min.js'));
const coreDir = dirname(createRequire(join(tessDir, 'package.json')).resolve('tesseract.js-core/package.json'));
for (const f of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'])
  if (existsSync(join(coreDir, f))) cpSync(join(coreDir, f), join(out, 'ocr', 'core', f));
const langDir = dirname(require.resolve('@tesseract.js-data/por/package.json'));
cpSync(join(langDir, '4.0.0_best_int', 'por.traineddata.gz'), join(out, 'ocr', 'lang', 'por.traineddata.gz'));

const pdfDir = dirname(require.resolve('pdfjs-dist/package.json'));
cpSync(join(pdfDir, 'standard_fonts'), join(out, 'pdf', 'standard_fonts'), { recursive: true });
console.log('assets copied to public/vendor');
