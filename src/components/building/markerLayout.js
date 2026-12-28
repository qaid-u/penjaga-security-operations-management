import { Vector3 } from 'three';
import { markerPosition } from './postPlacements.js';

// Screen-space only: keeps 44px markers apart, with a leader line back to the model point.
export function spreadMarkerPoints(points, width, height) {
  const padX = 31, top = 56, bottom = height - 88, gapX = 50, gapY = 50;
  const placed = [];
  return points.map((point) => {
    if (!(point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height) || bottom < top || width < padX * 2) return { ...point };
    const origin = { x: Math.max(padX, Math.min(width - padX, point.x)), y: Math.max(top, Math.min(bottom, point.y)) };
    let position = null, bestDistance = Infinity;
    const rings = Math.ceil(Math.max(width / gapX, height / gapY));
    for (let row = -rings; row <= rings; row++) for (let col = -rings; col <= rings; col++) {
      const x = Math.max(padX, Math.min(width - padX, origin.x + col * gapX));
      const y = Math.max(top, Math.min(bottom, origin.y + row * gapY));
      const distance = (x - point.x) ** 2 + (y - point.y) ** 2;
      if (distance < bestDistance && placed.every((other) => Math.abs(x - other.x) >= gapX - 1 || Math.abs(y - other.y) >= gapY - 1)) {
        position = { x, y }; bestDistance = distance;
      }
    }
    position ||= origin;
    placed.push(position);
    return { ...point, ...position };
  });
}

// drei calls calculatePosition once per marker on each frame; one camera pose shares one layout.
export function createMarkerLayout(posts) {
  let key = '', layout = new Map();
  const vector = new Vector3();
  return (camera, { width, height }) => {
    const next = [width, height, ...camera.matrixWorldInverse.elements, ...camera.projectionMatrix.elements].join();
    if (next === key) return layout;
    key = next;
    const anchors = posts.map((post) => {
      vector.fromArray(markerPosition(post)).project(camera);
      return { id: post.id, x: (vector.x + 1) * width / 2, y: (1 - vector.y) * height / 2 };
    });
    layout = new Map(spreadMarkerPoints(anchors, width, height).map((point, index) => [point.id, { anchor: anchors[index], position: point }]));
    return layout;
  };
}
