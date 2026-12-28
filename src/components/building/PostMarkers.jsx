import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { createMarkerLayout } from './markerLayout';
import { markerPosition, resolvePostPlacements } from './postPlacements';

function Marker({ post, layout, selected, onSelect, onEscape }) {
  const button = useRef(null);
  const line = useRef(null);
  const dot = useRef(null);
  const invalidate = useThree((state) => state.invalidate);
  const calculatePosition = (_object, camera, size) => {
    const { anchor, position } = layout(camera, size).get(post.id);
    const node = button.current;
    if (node) {
      const [x, y, z] = markerPosition(post);
      const [fx, fy, fz] = post.placement.facing;
      // Dimmed when the surface it sits on faces away from the camera.
      node.dataset.behind = (camera.position.x - x) * fx + (camera.position.y - y) * fy + (camera.position.z - z) * fz < 0;
      node.dataset.side = position.x < size.width * .3 ? 'left' : position.x > size.width * .7 ? 'right' : 'middle';
      // Off screen markers leave the tab order, so focusing one can never scroll the canvas.
      node.parentElement.style.visibility = anchor.x >= 0 && anchor.x <= size.width && anchor.y >= 0 && anchor.y <= size.height ? '' : 'hidden';
      for (const element of [line.current, dot.current]) {
        element.setAttribute(element === dot.current ? 'cx' : 'x2', anchor.x - position.x);
        element.setAttribute(element === dot.current ? 'cy' : 'y2', anchor.y - position.y);
      }
    }
    return [position.x, position.y];
  };
  // The demand-driven canvas needs one more frame once the button exists.
  const attach = (node) => { button.current = node; if (node) invalidate(); };
  return <Html position={markerPosition(post)} center calculatePosition={calculatePosition} zIndexRange={[20, 1]} style={{ pointerEvents: 'none' }}>
    <div className="building-marker">
      <svg className="building-marker-leader" aria-hidden="true"><line ref={line} x1="0" y1="0" x2="0" y2="0" /><circle ref={dot} r="4" /></svg>
      <button ref={attach} type="button" className="building-hotspot" aria-label={`Penanda ${post.number}: ${post.name}`} aria-pressed={selected}
        onPointerDown={(event) => event.stopPropagation()} onClick={() => onSelect(post.id)}
        onKeyDown={(event) => { if (event.key === 'Escape') onEscape(); }}>
        {post.number}<span className="building-hotspot-label" aria-hidden="true">{post.name}</span>
      </button>
    </div>
  </Html>;
}

export function PostMarkers({ data, building, visible, selected, onSelect, onEscape }) {
  const posts = useMemo(() => resolvePostPlacements(data.scene, building).filter(markerPosition), [data, building]);
  const shown = posts.filter((post) => visible.includes(post.id));
  const ids = shown.map((post) => post.id).join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layout = useMemo(() => createMarkerLayout(shown), [posts, ids]);
  return shown.map((post) => <Marker key={post.id} post={post} layout={layout} selected={selected === post.id} onSelect={onSelect} onEscape={onEscape} />);
}
