/**
 * browsers-env.mjs: imported first by every script that launches a browser, before playwright,
 * which reads PLAYWRIGHT_BROWSERS_PATH once when it loads. In an installed toolchain (a copy of the
 * engine with its own browsers/ folder beside scripts/, toolchain.mjs --install) the browser is
 * that folder's, the one the install verified, never the machine's shared cache. Anywhere else
 * (the engine's own repository) nothing changes. A path set by the caller wins.
 *
 * It also keeps the installed packages to themselves. Node looks for a package in every folder
 * above, so an optional one they ask for and the lockfile does not hold (ws, inside Playwright, asks
 * for bufferutil) would come from the project the toolchain sits in, and run. Here it is not found.
 */
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const own = fileURLToPath(new URL('../../browsers', import.meta.url));
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync(own)) process.env.PLAYWRIGHT_BROWSERS_PATH = own;

const modules = fileURLToPath(new URL('../node_modules', import.meta.url));
if (existsSync(modules)) {
  const packages = `${pathToFileURL(modules).href}/`;
  const ours = (url) => url?.startsWith(packages);
  registerHooks({
    resolve(specifier, context, next) {
      const found = next(specifier, context);
      if (ours(context.parentURL) && found.url.startsWith('file:') && !ours(found.url))
        throw Object.assign(new Error(`${specifier} is not one of the toolchain's packages: ${found.url}`), { code: 'MODULE_NOT_FOUND' });
      return found;
    },
  });
}
