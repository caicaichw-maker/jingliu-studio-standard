import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { load } from 'js-yaml';
import { declaredSkillResources, loadRequiredSkillResources } from '../src/bridge/skill-preload.ts';

const root = path.resolve('skills');
const documents = [];
async function visit(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) await visit(target);
    else if (entry.name === 'SKILL.md') {
      const text = await readFile(target, 'utf8');
      const id = path.relative(root, directory).split(path.sep).join('/');
      const result = { id, topLevel: path.dirname(directory) === root, chars: text.length, issues: [], resources: [] };
      try {
        const lines = text.split(/\r?\n/u), end = lines.indexOf('---', 1);
        if (lines[0] !== '---' || end < 0) throw new Error('Missing frontmatter');
        const metadata = load(lines.slice(1, end).join('\n'));
        if (!metadata || typeof metadata.name !== 'string' || !metadata.name.trim() || typeof metadata.description !== 'string' || !metadata.description.trim()) throw new Error('Missing name/description');
        result.name = metadata.name; result.description = metadata.description;
        const artifacts = metadata.metadata?.['artifact-preload'];
        for (const artifactType of [undefined, ...Object.keys(artifacts ?? {})]) {
          const resources = declaredSkillResources(text, artifactType);
          for (const resource of resources) {
            const resourcePath = path.resolve(directory, resource);
            if (path.relative(directory, resourcePath).startsWith('..')) throw new Error('Resource escapes Skill');
            if (!(await stat(resourcePath)).isFile() || !(await readFile(resourcePath, 'utf8')).trim()) throw new Error(`Missing or empty resource ${resource}`);
          }
          if (result.topLevel) await loadRequiredSkillResources({ directory: root, requiredSkills: [id], artifactType });
          result.resources.push({ artifactType: artifactType ?? null, paths: resources });
        }
      } catch (error) { result.issues.push(error instanceof Error ? error.message : String(error)); }
      documents.push(result);
    }
  }
}
await visit(root);
documents.sort((a,b) => a.id.localeCompare(b.id));
process.stdout.write(JSON.stringify({ mainSkills: documents.filter(item => item.topLevel).length,
  nestedModules: documents.filter(item => !item.topLevel).length, failed: documents.filter(item => item.issues.length).length, documents }, null, 2));
