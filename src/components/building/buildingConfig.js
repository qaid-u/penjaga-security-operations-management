export const buildingConfig = {
  modelUrl: import.meta.env.VITE_BUILDING_MODEL_URL || `${import.meta.env.BASE_URL}models/Bangunan_SUK.glb`,
  // GLB already converts Blender Z-up to glTF Y-up. Do not rotate again.
  pixelRatio: [1, 1.5],
  // Phones and touch devices: fewer pixels and no shadow pass.
  phonePixelRatio: [1, 1.25],
  phoneQuery: '(pointer: coarse), (max-width: 767px)',
  background: '#eef2ed',
  loadTimeoutMs: 60000,
};
