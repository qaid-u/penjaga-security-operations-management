# 3D viewer camera and post selection

The 3D viewer opens in **Keseluruhan** and fits the building model to the viewport. Select a post in **Pos keselamatan** to view its floor label and operational records. **Kawasan model** frames the associated exterior feature, such as an entrance, tower, hall, or façade. When that feature is missing, the viewer uses the overview. Post records remain accessible while the model loads or when WebGL is unavailable.

Run `npm run test:building` to verify model geometry and camera framing. The browser tests in `tests/building/post-navigation.spec.mjs` cover post selection, deep links, keyboard focus, and camera fallbacks.
