// X40: doctor names this copy. The lines come from the package.json next to the command. No network.
import { readFileSync } from 'node:fs';

export const OFFICIAL_NAME = '@litfamily/litmuse';
export const OFFICIAL_REPO = 'wjgoarxiv/litmuse';

export function repoOf(pkg) {
  const field = pkg?.repository;
  const url = typeof field === 'string' ? field : field?.url ?? '';
  const match = /github\.com[:/]([^/]+)\/([^/#]+)/.exec(String(url));
  return match ? `${match[1]}/${match[2].replace(/\.git$/u, '')}` : null;
}

export function officialBuildLines(pkg = {}) {
  const name = typeof pkg.name === 'string' ? pkg.name : '';
  const version = typeof pkg.version === 'string' ? pkg.version : '';
  const repo = repoOf(pkg);
  const lines = [`OFFICIAL_BUILD: ${OFFICIAL_NAME} from github.com/${OFFICIAL_REPO} (this copy: ${name || 'unnamed'} ${version})`.trim()];
  if (name !== OFFICIAL_NAME || repo !== OFFICIAL_REPO) {
    lines.push(`OFFICIAL_BUILD_WARNING: this copy is ${name || 'unnamed'} from ${repo ?? 'an unknown repository'}`);
  }
  return lines;
}

// A missing or malformed package.json warns instead of taking doctor down.
export function officialBuildLinesForFile(file) {
  try {
    return officialBuildLines(JSON.parse(readFileSync(file, 'utf8')));
  } catch {
    return officialBuildLines({});
  }
}
