// Vérifications du dépôt (CI) : syntaxe de chaque fichier JavaScript, fichiers JSON lisibles, aucune dépendance npm.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const racine = path.resolve(import.meta.dirname, '..');
const fichiers = [];
(function parcourir(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    if (['node_modules', '.git'].includes(f.name)) continue;
    const p = path.join(d, f.name);
    if (f.isDirectory()) parcourir(p); else fichiers.push(p);
  }
})(racine);

let erreurs = 0;
for (const f of fichiers.filter((x) => /\.(mjs|js)$/.test(x))) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) { erreurs++; console.error('Syntaxe :', path.relative(racine, f), String(e.stderr)); }
}
for (const f of fichiers.filter((x) => x.endsWith('.json'))) {
  try { JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { erreurs++; console.error('JSON :', path.relative(racine, f), e.message); }
}
const pkg = JSON.parse(fs.readFileSync(path.join(racine, 'package.json'), 'utf8'));
if (pkg.dependencies || pkg.devDependencies) { erreurs++; console.error('package.json : aucune dépendance npm autorisée'); }
console.log(erreurs ? `${erreurs} erreur(s)` : `OK : ${fichiers.length} fichiers vérifiés`);
process.exit(erreurs ? 1 : 0);
