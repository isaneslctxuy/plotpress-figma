/**
 * Zero-dependency bundler for PlotPress for Figma.
 * Copies src/code.js -> dist/code.js and inlines the shared pure-JS PlotPress engine
 * (from ../plotpress-studio/engine/* + ../plotpress-studio/src/presets.js) directly into
 * dist/ui.html so the Figma plugin iframe loads instantaneously with zero external requests.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const engineDir = path.resolve(__dirname, '..', 'plotpress-studio', 'engine');
const studioSrcDir = path.resolve(__dirname, '..', 'plotpress-studio', 'src');
const distDir = path.join(__dirname, 'dist');
fs.mkdirSync(distDir, { recursive: true });

// 1. Copy sandbox controller
fs.copyFileSync(path.join(__dirname, 'src', 'code.js'), path.join(distDir, 'code.js'));

// 2. Strip ES import/export syntax cleanly to inline our shared zero-dep engine modules
function stripModuleSyntax(code) {
  return code
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+(?=(function|const|let|var|class)\b)/gm, '');
}

const bundleParts = [
  stripModuleSyntax(fs.readFileSync(path.join(engineDir, 'stats.js'), 'utf8')),
  stripModuleSyntax(fs.readFileSync(path.join(engineDir, 'layout.js'), 'utf8')),
  stripModuleSyntax(fs.readFileSync(path.join(engineDir, 'themes.js'), 'utf8')),
  stripModuleSyntax(fs.readFileSync(path.join(engineDir, 'svgRenderer.js'), 'utf8')),
  stripModuleSyntax(fs.readFileSync(path.join(studioSrcDir, 'presets.js'), 'utf8'))
];

const uiTemplate = fs.readFileSync(path.join(__dirname, 'src', 'ui.template.html'), 'utf8');
const bundleCode = bundleParts.join('\n\n').replace(/<\/script/gi, '<\\/script');
const finalHtml = uiTemplate.replace('/*__PLOTPRESS_ENGINE_BUNDLE__*/', () => bundleCode);
fs.writeFileSync(path.join(distDir, 'ui.html'), finalHtml, 'utf8');

console.log('Built dist/code.js:', fs.statSync(path.join(distDir, 'code.js')).size, 'bytes');
console.log('Built dist/ui.html:', fs.statSync(path.join(distDir, 'ui.html')).size, 'bytes');
