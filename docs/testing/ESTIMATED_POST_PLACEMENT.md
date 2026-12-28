# 3D post markers: where each one sits and why

The markers on the 3D viewer are **inferred** from public exterior photos, the model geometry and each post's name and floor. None has been surveyed or confirmed by the building owner. The screen does not say this, so this file is the record. The rules are in `src/components/building/postPlacements.js`.

No floor plans, security layouts, CCTV-room locations or residence details were searched for.

Confidence: **medium** means the named entrance is visible in a photo or clearly modeled; **low** means the place is an assumption.

| Building | Post | Chosen place | Reason | Photo pages opened | Confidence |
| --- | --- | --- | --- | --- | --- |
| DJM | Pos Lobi Utama | Front of the central three-arch porch | The porch and grand stairs are the visible public entrance | [1], [2] | Medium |
| DJM | Pos Bilik Kawalan CCTV | Ground floor, front, between porch and right tower | A control room cannot be seen from outside; placed near the lobby | [1] | Low |
| DJM | Pos Tingkat 3 Pejabat SUK | Front facade, third storey, left of the porch | Storey height from the five-storey facade; left side for SUK is assumed | [1], [2] | Low |
| DJM | Pos Tingkat 4 Hadapan Pejabat MB | Front facade, fourth storey, right of the porch | Floor and "front" come from the post name; right side for MB is assumed | [1], [2] | Low |
| DJM | Pos Tingkat 4 Belakang Pejabat MB | Rear facade, fourth storey, same side | Floor and "rear" come from the post name | [1] | Low |
| DJM | Pos Lif LG Pejabat SUK | Foot of the left tower | Lift cores are not visible; the tower is the likely core | [1] | Low |
| DJM | Pos Lif LG Pejabat MB | Foot of the right tower | As above, mirrored | [1] | Low |
| BDARA | Pos BDARA | Front of the central gabled portico | The projecting portico is the visible main entrance | [1] | Medium |
| BDMSP | Pos BDMSP | Entrance under the A-frame porch | The porch is the only modeled ground entrance; the photo confirms the building form | [2], [3] | Low |
| BDMIM | Pos BDMIM | Same place on the shared model | BDMIM uses the BDMSP model | [2] | Low |
| BSI | Pos Pejabat Jurutulis | Right side of the entrance gallery | An office post beside the way in; the office itself is not visible | [1] | Low |
| BSI | Pos Dewan Undangan Negeri (DUN) | Main entrance at the foot of the tower, top of the steps | The visible public entrance of the assembly building | [1] | Medium |
| Rumah SS | Pos Rumah SS | Compound entrance gate | A residence guard post is usually at the gate; no guardhouse is visible | None searched; the model's supplied images only | Low |
| Rumah VIP | Pos Rumah VIP | Same place on the shared model | Shares the residence model | None searched | Low |
| UTC Johor | Pos UTC | Street entrance under the west canopy | The post is an indoor counter (UTC is mostly on level 3); this is the way in | [4], [5] | Low |

1. https://www.penang-traveltips.com/malaysia/johor/iskandar-puteri/kota-iskandar.htm
2. https://en.wikipedia.org/wiki/Kota_Iskandar
3. https://commons.wikimedia.org/wiki/File:Johor_State_Government_Offices_(East_Wing)_@_Nusajaya.jpg
4. https://www.penang-traveltips.com/malaysia/johor/johor-bahru/galleria-at-kotaraya.htm
5. https://www.utc.my/cawangan/utc-johor

## Viewer behaviour

Markers carry the same numbers as the **Pos keselamatan** list. Selecting one selects the post without scrolling the page; selecting in the list also moves focus to **Maklumat Lokasi**. A marker is dimmed when the surface it sits on faces away from the camera, and hidden while its point is off screen.

Run `npm run test:building` for the placement and model checks, and `tests/building/post-navigation.spec.mjs` for markers and layout.
