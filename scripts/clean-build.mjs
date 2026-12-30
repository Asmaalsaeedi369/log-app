// Removes the previous production build before a new one.
// The project folder is inside OneDrive, which can lock old build folders so
// that "next build" fails to clean them up itself. The dev server's own
// folder (.next/dev) and the cache are left alone.
import { rmSync } from "node:fs";

for (const name of ["server", "static", "diagnostics", "trace", "trace-build", "build", "types"]) {
  rmSync(`.next/${name}`, { recursive: true, force: true });
}
