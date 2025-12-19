// /*
//  Minimal APS (Autodesk Platform Services) Viewer helper
//  Focus: only viewer initialization and primitive rendering helpers.

//  Usage (example):
//    APSViewer.initViewer('viewer', { getAccessToken: () => fetch('/token').then(r=>r.text()) })
//      .then(v => APSViewer.loadDocumentByUrn('urn:...'));

//  To render primitives from your new file format:
//    - Parse the file into geometry descriptors (positions, indices, normals, uvs, color)
//    - For each primitive, create a THREE.BufferGeometry and call APSViewer.addPrimitiveMesh(name, geometry, materialOptions)

//  This file intentionally avoids UI, AI or export logic from the original project.
// */

// (function (window) {
//     'use strict';

//     let viewer = null;
//     let overlayName = 'primitives-overlay';

//     // Default options
//     const defaultOptions = {
//         env: 'AutodeskProduction',
//         getAccessToken: null, // function that returns a Promise resolving to a token string
//         accessToken: null, // optional static token
//         theme: 'dark-theme'
//     };

//     function ensureAutodesk() {
//         if (typeof Autodesk === 'undefined' || !Autodesk.Viewing) {
//             throw new Error('Autodesk Viewer not found. Ensure viewer scripts are loaded in the page.');
//         }
//     }

//     // Initialize the viewer. options may include accessToken or getAccessToken()
//     function initViewer(containerId, options = {}) {
//         ensureAutodesk();
//         const opts = Object.assign({}, defaultOptions, options);

//         return new Promise((resolve, reject) => {
//             function bootstrap(token) {
//                 const initOptions = {
//                     env: opts.env,
//                     accessToken: token
//                 };

//                 Autodesk.Viewing.Initializer(initOptions, function () {
//                     const container = document.getElementById(containerId);
//                     if (!container) {
//                         reject(new Error('Viewer container element not found: ' + containerId));
//                         return;
//                     }

//                     viewer = new Autodesk.Viewing.GuiViewer3D(container);
//                     const started = viewer.start();
//                     if (!started) {
//                         reject(new Error('Failed to start the viewer')); 
//                         return;
//                     }

//                     viewer.setTheme(opts.theme);

//                     // Create overlay for primitives
//                     try {
//                         viewer.impl.createOverlayScene(overlayName);
//                     } catch (e) {
//                         // ignore if already created
//                     }

//                     resolve(viewer);
//                 });
//             }

//             if (opts.accessToken) {
//                 bootstrap(opts.accessToken);
//             } else if (typeof opts.getAccessToken === 'function') {
//                 opts.getAccessToken().then(token => bootstrap(token)).catch(reject);
//             } else {
//                 reject(new Error('No access token provided. Use accessToken or getAccessToken in options.'));
//             }
//         });
//     }

//     // Load a document by URN (same pattern as original code)
//     function loadDocumentByUrn(urn) {
//         return new Promise((resolve, reject) => {
//             if (!viewer) return reject(new Error('Viewer not initialized'));

//             Autodesk.Viewing.Document.load(urn, function (doc) {
//                 const viewable = doc.getRoot().getDefaultGeometry();
//                 viewer.loadDocumentNode(doc, viewable).then(model => {
//                     // model loaded
//                     resolve(model);
//                 }).catch(err => reject(err));
//             }, function (errCode, errMsg) {
//                 reject(new Error(`Document load error (${errCode}): ${errMsg}`));
//             });
//         });
//     }

//     // Add a THREE mesh (primitive) into the viewer overlay.
//     // geometry: THREE.BufferGeometry, materialOptions: { color, opacity, transparent }
//     function addPrimitiveMesh(name, geometry, materialOptions = {}) {
//         if (!viewer) throw new Error('Viewer not initialized');

//         const color = materialOptions.color || 0x999999;
//         const opacity = typeof materialOptions.opacity === 'number' ? materialOptions.opacity : 1.0;
//         const transparent = materialOptions.transparent || (opacity < 1);

//         const material = new THREE.MeshStandardMaterial({ color, opacity, transparent, side: THREE.DoubleSide });
//         const mesh = new THREE.Mesh(geometry, material);
//         mesh.name = name || 'primitive-' + Date.now();

//         // Add to overlay so it won't interfere with viewer's model fragments
//         viewer.impl.addOverlay(overlayName, mesh);
//         viewer.impl.sceneUpdated(true);

//         return mesh;
//     }

//     // Remove all primitives in overlay
//     function clearPrimitives() {
//         if (!viewer) return;
//         try {
//             const objs = viewer.impl.overlayScenes[overlayName]?.scene?.children || [];
//             // Remove each child
//             objs.slice().forEach(obj => {
//                 viewer.impl.removeOverlay(overlayName, obj);
//             });
//             viewer.impl.sceneUpdated(true);
//         } catch (e) {
//             // fallback: recreate overlay
//             try { viewer.impl.removeOverlayScene(overlayName); } catch (e) {}
//             try { viewer.impl.createOverlayScene(overlayName); } catch (e) {}
//         }
//     }

//     // Convenience: fit viewer to an object or whole scene
//     function fitToView(dbIdOrObject) {
//         if (!viewer) return;
//         try {
//             if (typeof dbIdOrObject === 'number') {
//                 viewer.fitToView([dbIdOrObject]);
//             } else if (dbIdOrObject && dbIdOrObject.getBoundingBox) {
//                 const bbox = new THREE.Box3().setFromObject(dbIdOrObject);
//                 viewer.navigation.fitBounds(true, bbox);
//             } else {
//                 viewer.fitToView();
//             }
//         } catch (e) {
//             // fallback to default camera framing
//             viewer.navigation.fitBounds(true, viewer.model.getBBox());
//         }
//     }

//     // Reset transformations of model fragments (kept for compatibility)
//     function resetAllFragments() {
//         if (!viewer || !viewer.model) return;
//         const tree = viewer.model.getInstanceTree();
//         if (!tree) return;

//         tree.enumNodeChildren(tree.getRootId(), function (dbId) {
//             const fragIds = [];
//             tree.enumNodeFragments(dbId, function (fragId) { fragIds.push(fragId); });
//             fragIds.forEach(fragId => {
//                 const fragProxy = viewer.impl.getFragmentProxy(viewer.model, fragId);
//                 if (fragProxy) {
//                     fragProxy.getAnimTransform();
//                     fragProxy.scale.set(1, 1, 1);
//                     fragProxy.position.set(0, 0, 0);
//                     fragProxy.quaternion.set(0, 0, 0, 1);
//                     fragProxy.updateAnimTransform();
//                 }
//             });
//         }, true);

//         viewer.impl.invalidate(true);
//     }

//     // Simple animation helper for a primitive mesh (not model fragments)
//     function animatePrimitiveMesh(mesh, targetTransform, duration = 1000, easing = t => t) {
//         return new Promise(resolve => {
//             const start = performance.now();
//             const initialPos = mesh.position.clone();
//             const targetPos = targetTransform.position ? new THREE.Vector3().copy(targetTransform.position) : initialPos.clone();

//             function step(now) {
//                 const elapsed = now - start;
//                 let t = Math.min(1, elapsed / duration);
//                 t = easing(t);
//                 mesh.position.lerpVectors(initialPos, targetPos, t);
//                 viewer.impl.sceneUpdated(true);
//                 if (elapsed < duration) requestAnimationFrame(step);
//                 else resolve();
//             }

//             requestAnimationFrame(step);
//         });
//     }

//     // Helper: parse a hypothetical new file format and create primitives.
//     // This is a stub — adapt to your format. The function should return array of THREE.BufferGeometry
//     function parseNewFormatAndCreateGeometries(fileData) {
//         // Example stub: assume fileData is JSON with items: [{positions: [x,y,z,...], indices:[...], color: 0xff0000}, ...]
//         const geometries = [];
//         try {
//             const doc = typeof fileData === 'string' ? JSON.parse(fileData) : fileData;
//             doc.items?.forEach((it, i) => {
//                 const geom = new THREE.BufferGeometry();
//                 if (it.positions) {
//                     const posArray = new Float32Array(it.positions);
//                     geom.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
//                 }
//                 if (it.indices) {
//                     geom.setIndex(it.indices);
//                 }
//                 if (!geom.attributes.position) return;
//                 geom.computeVertexNormals();
//                 geometries.push({ geometry: geom, meta: it });
//             });
//         } catch (e) {
//             console.warn('Failed to parse new format stub:', e);
//         }
//         return geometries;
//     }

//     // Expose API
//     window.APSViewer = {
//         initViewer,
//         loadDocumentByUrn,
//         addPrimitiveMesh,
//         clearPrimitives,
//         fitToView,
//         resetAllFragments,
//         animatePrimitiveMesh,
//         parseNewFormatAndCreateGeometries,
//         getViewer: () => viewer
//     };

// })(window);
