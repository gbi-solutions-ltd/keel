/**
 * direction-lists.mjs: the lists of a design direction, for direction.mjs and inventory.mjs.
 * Imports nothing, so direction.mjs, which imports no package, can read it before a project's
 * toolchain is installed. RECIPES and LAYOUT_TYPES are held equal, by test/config-schema.test.mjs,
 * to the enums of project.direction.recipe and project.direction.layoutType in
 * mockup-config.schema.json.
 */

// The CSS generic font families
export const GENERIC_FONTS = ['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'math', 'emoji', 'fangsong'];

// The construction recipes, in the order of skills/mockup/references/directions.md
export const RECIPES = ['ledger', 'workbench', 'editorial', 'inbox', 'query', 'portal'];

// The layout types
export const LAYOUT_TYPES = ['sidebar', 'top-bar', 'rail', 'split'];
