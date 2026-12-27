// secure-path.mjs: file and directory identity helpers shared by owner-lock.mjs and team.mjs.
// An identity is the (device, inode, change/birth time) tuple of a stat result. Comparing two identities detects
// a path that was swapped for another file between a check and its use. Node builtins only.

// Windows with an older Node (seen on 22.15): `lstat` answers device 0 where `fstat` answers the volume's number, for one
// and the same file. A 0 there is "not told", so the inode and the times decide.
const equal = (field, left, right) => left === right
  || (field === "dev" && process.platform === "win32" && (left === 0 || right === 0));

export const pathIdentity = (stat) => ({
  dev: stat?.dev,
  ino: stat?.ino,
  ctimeMs: stat?.ctimeMs,
  birthtimeMs: stat?.birthtimeMs,
});

export const samePathIdentity = (left, right) => Boolean(left && right)
  && ["dev", "ino", "ctimeMs", "birthtimeMs"].every((field) => Number.isFinite(left[field])
    && Number.isFinite(right[field]) && equal(field, left[field], right[field]));

export const directoryIdentity = (stat) => ({
  dev: stat?.dev,
  ino: stat?.ino,
  birthtimeMs: stat?.birthtimeMs,
});

export const sameDirectoryIdentity = (left, right) => Boolean(left && right)
  && ["dev", "ino", "birthtimeMs"].every((field) => Number.isFinite(left[field])
    && Number.isFinite(right[field]) && equal(field, left[field], right[field]));
