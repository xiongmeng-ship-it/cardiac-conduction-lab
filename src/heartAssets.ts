const models = `${import.meta.env.BASE_URL}models/`;
export const cutawayUrl = `${models}heart-cutaway-v7-meshopt.glb`;
export const exteriorUrl = `${models}heart-exterior-v7-meshopt.glb`;
export const conductionUrl = `${models}conduction-surface.json`;

export function supportsWebGL() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
