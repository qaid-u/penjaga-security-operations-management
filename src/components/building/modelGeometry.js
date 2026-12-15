import { Box3, Ray, Vector3 } from 'three';
import { buildingHotspots, exteriorLandmarks } from './buildingHotspots.js';
import { inspectZones } from './buildingZones.js';
import { getBuilding } from './buildingModels.js';

const modelEntrances = {
  DJM: 'Entrance_Platform',
  BDARA: 'BDARA_EntryPlatform',
  BDMSP: 'BDMSP_EntryTiledRoof',
  BSI_KOTA_ISKANDAR: 'BSI_AxialEntryGallery',
  RUMAH_SS_VIP: 'RUMAH_EntrancePavilion_Floor',
  UTC_JOHOR: 'UTC_StreetEntranceCanopy',
};

const postFacades = {
  POST_DJM_MB_LEVEL_4_REAR: 'rear',
  POST_BSI_CLERK: 'right',
  POST_BSI_DUN: 'right',
};

// Use named exterior geometry to frame model areas for official posts.
const postFeatures = {
  POST_DJM_MAIN_LOBBY: ['Entrance_Platform'],
  POST_DJM_CCTV_CONTROL: ['SUK_Main_Body'],
  POST_DJM_SS_LEVEL_3: ['SUK_Main_Body'],
  POST_DJM_MB_LEVEL_4_FRONT: ['SUK_Main_Body'],
  POST_DJM_MB_LEVEL_4_REAR: ['SUK_Main_Body'],
  POST_DJM_SS_LG_LIFT: ['SUK_Left_Tower'],
  POST_DJM_MB_LG_LIFT: ['SUK_Right_Tower'],
  POST_BDARA: ['BDARA_EntryPlatform', 'BDARA_MainEntry_GlassDoors'],
  POST_BDMSP: ['BDMSP_EntryTiledRoof'],
  POST_BDMIM: ['BDMSP_EntryTiledRoof'],
  POST_BSI_CLERK: ['BSI_AxialEntryGallery'],
  POST_BSI_DUN: ['BSI_MainHall'],
  POST_RUMAH_SS: ['RUMAH_EntrancePavilion_Floor'],
  POST_RUMAH_VIP: ['RUMAH_EntrancePavilion_Floor'],
  POST_UTC: ['UTC_StreetEntranceCanopy'],
};

export function inspectBuilding(scene, building = getBuilding()) {
  scene.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(scene);
  const size = bounds.getSize(new Vector3());
  if (bounds.isEmpty() || !size.toArray().every(Number.isFinite) || size.length() === 0) throw new Error('Model tidak mempunyai geometri yang sah.');
  const landmarks = (building.id === 'DJM' ? exteriorLandmarks : []).map((location) => {
    const anchor = scene.getObjectByName(location.id);
    return { ...location, position: anchor?.getWorldPosition(new Vector3()).toArray() ?? null };
  });
  const hotspots = building.hotspots || buildingHotspots;
  let hasGround = false;
  scene.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
    if (/(?:_Ground$|_SiteBase$|_SitePlinth$)/u.test(object.name)) hasGround = true;
  });
  const zones = inspectZones(scene, landmarks);
  const entrance = scene.getObjectByName(modelEntrances[building.modelId]);
  const front = new Vector3(0, 0, 1);
  if (entrance) {
    const entranceBounds = new Box3().setFromObject(entrance);
    if (!entranceBounds.isEmpty()) {
      const approach = entranceBounds.getCenter(new Vector3()).sub(bounds.getCenter(new Vector3()));
      if (Math.abs(approach.x) > Math.abs(approach.z)) front.set(Math.sign(approach.x), 0, 0);
      else if (approach.z < 0) front.z = -1;
    }
  }
  const cameraFeatures = new Map();
  for (const post of hotspots) {
    for (const name of postFeatures[post.id] || []) {
      const feature = scene.getObjectByName(name);
      if (!feature) continue;
      const featureBounds = new Box3().setFromObject(feature);
      if (featureBounds.isEmpty()) continue;
      cameraFeatures.set(post.id, featureBounds);
      break;
    }
  }
  return { scene, bounds, size, hotspots, landmarks, hasGround, zones, cameraFeatures, front, buildingId: building.id, viewDirection: building.viewDirection };
}

export function overviewPose(bounds, aspect = 1, direction = [.75, .65, 1]) {
  const target = bounds.getCenter(new Vector3());
  // The estate's visual weight is near the ground, below the box's empty upper corners.
  target.y = bounds.min.y + (bounds.max.y - bounds.min.y) * .22;
  const eye = new Vector3(...direction).normalize();
  const distance = framingDistance(bounds, target, eye, aspect);
  return { target, position: target.clone().addScaledVector(eye, distance) };
}

function framingDistance(bounds, target, eye, aspect) {
  const vFov = 40 * Math.PI / 180;
  const vertical = Math.tan(vFov / 2);
  const horizontal = vertical * aspect;
  const right = new Vector3(0,1,0).cross(eye).normalize();
  const up = eye.clone().cross(right).normalize();
  let distance = 1;
  for (const x of [bounds.min.x,bounds.max.x]) for (const y of [bounds.min.y,bounds.max.y]) for (const z of [bounds.min.z,bounds.max.z]) {
    const corner = new Vector3(x,y,z).sub(target);
    distance = Math.max(distance, corner.dot(eye) + Math.abs(corner.dot(right))/horizontal*1.12,
      corner.dot(eye) + Math.abs(corner.dot(up))/vertical*1.12);
  }
  return distance;
}

function facadeDirection(front, side, elevation) {
  const horizontal = front.clone();
  const right = new Vector3(0, 1, 0).cross(front);
  if (side === 'rear') horizontal.negate();
  if (side === 'left') horizontal.multiplyScalar(.3).sub(right);
  if (side === 'right') horizontal.multiplyScalar(.3).add(right);
  horizontal.y = elevation;
  return horizontal;
}

export function focusPose(data, postId, aspect) {
  const feature = data.cameraFeatures.get(postId);
  if (!feature) return presetPose(data.bounds, aspect, 'overview', data.viewDirection, data.front);

  const target = feature.getCenter(new Vector3());
  const eye = facadeDirection(data.front, postFacades[postId], .42).normalize();
  const exit = new Ray(target, eye).intersectBox(data.bounds, new Vector3());
  const clearance = exit.distanceTo(target) + Math.max(1, data.size.length() * .02);
  const distance = Math.max(clearance, framingDistance(feature, target, eye, aspect));
  return { target, position: target.clone().addScaledVector(eye, distance) };
}

export function presetPose(bounds, aspect, preset, overviewDirection, front = new Vector3(0, 0, 1)) {
  const directions = {
    front: () => facadeDirection(front, 'front', .2),
    left: () => facadeDirection(front, 'left', .4),
    right: () => facadeDirection(front, 'right', .4),
    top: () => front.clone().multiplyScalar(.01).setY(1),
  };
  return overviewPose(bounds, aspect, directions[preset]?.().toArray() || overviewDirection);
}

export function disposeModel(scene) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  scene.traverse((o) => {
    if (o.geometry) geometries.add(o.geometry);
    for (const material of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
      materials.add(material);
      Object.values(material).forEach((value) => { if (value?.isTexture) textures.add(value); });
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  textures.forEach((t) => { t.dispose(); t.source?.data?.close?.(); });
}
