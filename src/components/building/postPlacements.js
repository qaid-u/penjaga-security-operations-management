import { Box3, Vector3 } from 'three';

// Marker positions are inferred from public exterior photos and each post's name and floor.
// They are not surveyed or indoor positions; docs/testing/ESTIMATED_POST_PLACEMENT.md records why.
// Fractions refer to a named mesh's world bounding box; offsets use model units.
// `facing` is the outward direction of the surface (default +z), used to dim markers behind it.
const porch = { anchors:['BDMSP_EntryTiledRoof'], fraction:[.5,0,1], offset:[0,-1.9,0] };
const rules = {
  DJM: {
    POST_DJM_MAIN_LOBBY: { anchors:['Entrance_Platform'], fraction:[.5,1,1], offset:[0,2.6,.8], basis:'Pintu lobi di anjung tiga gerbang di tengah fasad hadapan. Bilik pos sebenar tidak kelihatan.' },
    POST_DJM_CCTV_CONTROL: { anchors:['SUK_Main_Body'], fraction:[.75,.15,1], offset:[0,0,1], basis:'Aras bawah berhampiran lobi. Bilik kawalan CCTV tidak dapat dilihat dari luar; ini andaian.' },
    POST_DJM_SS_LEVEL_3: { anchors:['SUK_Main_Body'], fraction:[.25,.688,1], offset:[0,0,1], basis:'Ketinggian Tingkat 3 pada fasad hadapan. Sisi kiri bagi pejabat SUK ialah andaian.' },
    POST_DJM_MB_LEVEL_4_FRONT: { anchors:['SUK_Main_Body'], fraction:[.75,.889,1], offset:[0,0,1], basis:'Ketinggian Tingkat 4 pada fasad hadapan. Sisi kanan bagi pejabat Menteri Besar ialah andaian.' },
    POST_DJM_MB_LEVEL_4_REAR: { anchors:['SUK_Main_Body'], fraction:[.75,.889,0], offset:[0,0,-1], facing:[0,0,-1], viewDirection:[.5,.45,-1], basis:'Ketinggian Tingkat 4 pada fasad belakang, sisi kanan yang diandaikan.' },
    POST_DJM_SS_LG_LIFT: { anchors:['SUK_Left_Tower'], fraction:[.5,.05,1], offset:[0,0,1], basis:'Kaki menara kiri sebagai teras lif SUK. Lif sebenar tidak kelihatan.' },
    POST_DJM_MB_LG_LIFT: { anchors:['SUK_Right_Tower'], fraction:[.5,.05,1], offset:[0,0,1], basis:'Kaki menara kanan sebagai teras lif Menteri Besar. Lif sebenar tidak kelihatan.' },
  },
  BDARA: {
    POST_BDARA: { anchors:['BDARA_EntryPlatform','BDARA_MainEntry_GlassDoors'], fraction:[.5,1,1], offset:[0,3.5,2], basis:'Anjung pintu masuk utama yang menganjur di tengah fasad.' },
  },
  BDMSP: {
    POST_BDMSP: { ...porch, basis:'Pintu masuk di bawah anjung rangka A.' },
  },
  BDMIM: {
    POST_BDMIM: { ...porch, basis:'Model dikongsi dengan BDMSP; pintu masuk di bawah anjung rangka A.' },
  },
  BSI_KOTA_ISKANDAR: {
    POST_BSI_CLERK: { anchors:['BSI_AxialEntryGallery'], fraction:[1,0,.65], offset:[1,-6.5,0], facing:[1,0,0], basis:'Sisi galeri masuk. Lokasi pejabat jurutulis tidak kelihatan dari luar; ini andaian.' },
    POST_BSI_DUN: { anchors:['BSI_EntryLanding'], fraction:[.5,1,.5], offset:[0,3.5,0], basis:'Pintu masuk utama awam di kaki menara, di atas anak tangga.' },
  },
  RUMAH_SS: {
    POST_RUMAH_SS: { anchors:['RUMAH_EntranceWallPanels'], fraction:[.5,.65,.5], offset:[0,0,0], basis:'Pintu pagar kediaman, tempat pos kawalan lazimnya berada. Pondok pengawal tidak kelihatan.' },
  },
  RUMAH_VIP: {
    POST_RUMAH_VIP: { anchors:['RUMAH_EntranceWallPanels'], fraction:[.5,.65,.5], offset:[0,0,0], basis:'Model dikongsi dengan Rumah SS; pintu pagar kediaman.' },
  },
  UTC_JOHOR: {
    POST_UTC: { anchors:['UTC_StreetEntranceCanopy'], fraction:[0,0,.5], offset:[-.5,-2,0], facing:[-1,0,0], viewDirection:[-1,.30,.25], basis:'Pintu masuk awam di bawah kanopi jalan. Kaunter dalaman tidak kelihatan.' },
  },
};

export function resolvePostPlacements(scene, building) {
  return building.hotspots.map((post) => {
    const rule = rules[building.id]?.[post.id];
    if (!rule) return { ...post, position:null, estimatedPosition:null, placement:{status:'unavailable',confidence:'low',basis:'Tiada asas anggaran untuk pos ini.'} };
    const anchorNode = rule.anchors.map((name) => scene.getObjectByName(name)).find(Boolean);
    if (!anchorNode) return { ...post, position:null, estimatedPosition:null,
      placement:{status:'unavailable',confidence:'low',reason:'reference-feature-missing',
        method:'geometry-heuristic-v1',buildingId:building.id,modelId:building.modelId,
        anchorNode:null,anchorFound:false,anchorCandidates:[...rule.anchors],knownFloor:post.floor || null,
        basis:'Komponen rujukan tidak ditemui dalam model. Penanda anggaran tidak dipaparkan kerana kedudukan tidak dapat diasaskan pada ciri bangunan.',
      },
    };
    const anchorBounds = new Box3().setFromObject(anchorNode);
    const span = anchorBounds.getSize(new Vector3());
    const point = anchorBounds.min.clone().add(span.multiply(new Vector3(...rule.fraction))).add(new Vector3(...rule.offset));
    if (!point.toArray().every(Number.isFinite)) throw new Error('Anggaran kedudukan model tidak sah.');
    return { ...post, position:null, estimatedPosition:point.toArray(),
      placement:{status:'estimated',confidence:'low',method:'geometry-heuristic-v1',
        buildingId:building.id, modelId:building.modelId, anchorNode:anchorNode.name,
        anchorFound:true, knownFloor:post.floor || null,
        viewDirection:rule.viewDirection || building.viewDirection,
        facing:rule.facing || [0,0,1],
        basis:rule.basis,
      },
    };
  });
}

export const markerPosition = (post) => post?.position || post?.estimatedPosition || null;
