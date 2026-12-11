/* FormAC 3D: interactive Kratky container (Three.js, procedural).
   Drag to turn. Day slider: plant grows, roots grow down,
   water level falls — correct Kratky behaviour. No CDN =
   the fallback panel shows and the 2D diagram below still teaches. */
import * as THREE from "three";

var wrap = document.getElementById("model3d-view");
var slider = document.getElementById("model3d-day-range");
var dayLabel = document.getElementById("model3d-day-label");
if (!wrap) throw new Error("no viewer mount");

var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
wrap.appendChild(renderer.domElement);

var scene = new THREE.Scene();
var camera = new THREE.PerspectiveCamera(40, 1.6, 0.1, 100);
camera.position.set(4.4, 3.1, 5.2);

/* Cinematic-warm light: one warm key with shadow, cool rim, soft fill */
var key = new THREE.DirectionalLight(0xffe3b3, 2.6);
key.position.set(5, 8, 4);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
scene.add(key);
var rim = new THREE.DirectionalLight(0xbfe3ff, 1.1);
rim.position.set(-6, 4, -5);
scene.add(rim);
scene.add(new THREE.HemisphereLight(0xfff6e0, 0x5a7a5a, 0.85));

function mat(color, roughness, metalness, extra) {
  var m = new THREE.MeshStandardMaterial({ color: color, roughness: roughness, metalness: metalness || 0 });
  if (extra) Object.assign(m, extra);
  return m;
}
var tankMat = mat(0x8a5a33, 0.62);          /* brown plastic tank */
var lidMat = mat(0xf3ead8, 0.8);            /* pale lid */
var potMat = mat(0x2e3438, 0.55);           /* black net pot */
var spongeMat = mat(0xe8dcc0, 0.95);        /* sponge cube */
var rootMat = mat(0xf7f3e8, 0.7);           /* white roots */
var waterMat = mat(0x5fb6cf, 0.15, 0, { transparent: true, opacity: 0.72 });
var glassMat = mat(0xdff2f7, 0.08, 0, { transparent: true, opacity: 0.16, side: THREE.DoubleSide });
var leafMats = [mat(0x3da34a, 0.5), mat(0x55bd5e, 0.45), mat(0x74cf74, 0.4)];

var model = new THREE.Group();
scene.add(model);

/* Ground shadow catcher */
var ground = new THREE.Mesh(new THREE.CircleGeometry(4.2, 40), new THREE.ShadowMaterial({ opacity: 0.18 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

/* Tank: opaque back/sides/bottom, clear front so water + roots show.
   True size: 32 x 16 x 20 (cm scale used as units/10). */
function panel(w, h, d, x, y, z, m) {
  var p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  p.position.set(x, y, z);
  p.castShadow = true; p.receiveShadow = true;
  model.add(p);
  return p;
}
panel(3.2, 1.6, 0.08, 0, 0.8, -1.0, tankMat);          /* back */
panel(0.08, 1.6, 2.0, -1.56, 0.8, 0, tankMat);         /* left */
panel(0.08, 1.6, 2.0, 1.56, 0.8, 0, tankMat);          /* right */
panel(3.2, 0.08, 2.0, 0, 0.04, 0, tankMat);            /* bottom */
panel(3.2, 1.6, 0.04, 0, 0.8, 1.0, glassMat);          /* clear front */
panel(3.3, 0.09, 2.1, 0, 1.64, 0, lidMat);             /* lid */

/* Water (height set by day) */
var water = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1, 1.8), waterMat);
water.position.set(0, 0.5, 0);
model.add(water);

/* Two plants */
function makePlant(x) {
  var g = new THREE.Group();
  g.position.set(x, 1.68, 0);
  var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.16, 0.28, 20), potMat);
  pot.position.y = 0.05; pot.castShadow = true;
  g.add(pot);
  var sponge = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.3), spongeMat);
  sponge.position.y = 0.22;
  g.add(sponge);

  var leaves = new THREE.Group();
  leaves.position.y = 0.28;
  g.add(leaves);
  var leafGeo = new THREE.SphereGeometry(1, 18, 12);
  for (var i = 0; i < 7; i++) {
    var leaf = new THREE.Mesh(leafGeo, leafMats[i % 3]);
    leaf.castShadow = true;
    var holder = new THREE.Group();
    holder.rotation.y = (i / 7) * Math.PI * 2;
    leaf.position.set(0.34, 0.1, 0);
    leaf.scale.set(0.42, 0.07, 0.22);
    leaf.rotation.z = 0.35;
    holder.add(leaf);
    leaves.add(holder);
  }
  var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.3, 10), leafMats[1]);
  stem.position.y = 0.12;
  leaves.add(stem);

  var roots = new THREE.Group();
  roots.position.y = -0.05;
  g.add(roots);
  var rootGeo = new THREE.CylinderGeometry(0.016, 0.01, 1, 6);
  rootGeo.translate(0, -0.5, 0); /* origin at top so scale.y grows downward */
  for (var j = 0; j < 6; j++) {
    var r = new THREE.Mesh(rootGeo, rootMat);
    var a = (j / 6) * Math.PI * 2;
    r.position.set(Math.cos(a) * 0.09, 0, Math.sin(a) * 0.09);
    r.rotation.z = Math.cos(a) * 0.18;
    r.rotation.x = -Math.sin(a) * 0.18;
    roots.add(r);
  }
  model.add(g);
  return { group: g, leaves: leaves, roots: roots };
}
var plants = [makePlant(-0.8), makePlant(0.8)];

function setDay(day) {
  var t = day / 30;
  /* Water falls as the plant drinks — Kratky behaviour, do not refill. */
  var waterTop = 1.28 - t * 0.52;
  water.scale.y = waterTop - 0.08;
  water.position.y = 0.08 + (waterTop - 0.08) / 2;
  var leafScale = 0.35 + t * 0.85;
  var rootLen = 0.25 + t * 0.95;
  plants.forEach(function (p) {
    p.leaves.scale.setScalar(leafScale);
    p.roots.children.forEach(function (r) { r.scale.y = rootLen; });
  });
  if (dayLabel) {
    dayLabel.firstChild.textContent = "Day " + day + " ";
    var ms = dayLabel.querySelector(".ms");
    if (ms) ms.textContent = "Hari " + day;
  }
}
setDay(0);
if (slider) {
  slider.addEventListener("input", function () { setDay(Number(slider.value)); });
}

/* Drag to turn (pointer + touch). Auto-rotate slowly until first drag. */
var yaw = -0.5, pitch = 0.42, dragging = false, lastX = 0, lastY = 0, interacted = false;
function applyCam() {
  var r = 7.2;
  camera.position.set(
    Math.sin(yaw) * Math.cos(pitch) * r,
    Math.sin(pitch) * r + 1.2,
    Math.cos(yaw) * Math.cos(pitch) * r
  );
  camera.lookAt(0, 1.0, 0);
}
wrap.addEventListener("pointerdown", function (e) {
  dragging = true; interacted = true;
  lastX = e.clientX; lastY = e.clientY;
  wrap.setPointerCapture(e.pointerId);
});
wrap.addEventListener("pointermove", function (e) {
  if (!dragging) return;
  yaw -= (e.clientX - lastX) * 0.008;
  pitch += (e.clientY - lastY) * 0.006;
  pitch = Math.max(0.08, Math.min(1.15, pitch));
  lastX = e.clientX; lastY = e.clientY;
});
["pointerup", "pointercancel"].forEach(function (ev) {
  wrap.addEventListener(ev, function () { dragging = false; });
});

function resize() {
  var w = wrap.clientWidth, h = Math.max(320, Math.round(w * 0.55));
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
if ("ResizeObserver" in window) new ResizeObserver(resize).observe(wrap);
window.addEventListener("resize", resize);
resize();

var visible = true;
if ("IntersectionObserver" in window) {
  new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }).observe(wrap);
}
function loop() {
  requestAnimationFrame(loop);
  if (!visible) return;
  if (!interacted && !reduced) yaw += 0.0022;
  applyCam();
  renderer.render(scene, camera);
}
window.__kratky3dReady = true;
loop();
