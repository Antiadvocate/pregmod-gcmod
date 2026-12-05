/** Can this device draw the 3D bodies at all? No WebGL: the game falls back to the drawn figures.
 *  Kept apart from lib/portraits so asking doesn't load three.js. */
let gl: boolean | undefined;
export function canDraw3D(): boolean {
  if (gl !== undefined) return gl;
  try { const c = document.createElement("canvas"); gl = !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { gl = false; }
  return gl;
}
