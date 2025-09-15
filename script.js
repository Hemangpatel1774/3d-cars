import * as THREE from 'https://cdn.skypack.dev/three@0.128.0/build/three.module.js';
import { GLTFLoader } from 'https://cdn.skypack.dev/three@0.128.0/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'https://cdn.skypack.dev/three@0.128.0/examples/jsm/loaders/DRACOLoader.js';
import { FontLoader } from 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.module.js';
import { TextGeometry } from 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.module.js';



// Scene
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x202020);

// Camera
const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 0, 0);

// Renderer
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); // performance tweak
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('viewer').appendChild(renderer.domElement);

// Hemisphere Light: softer ambient light with subtle ground reflection
const hemiLight = new THREE.HemisphereLight(0xffffff, 0x888888, 1.5);
hemiLight.position.set(0, 50, 0);
scene.add(hemiLight);

// Ambient Light: subtle but brighter global fill light
const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
scene.add(ambientLight);

// Main directional light (key light)
const dirLight1 = new THREE.DirectionalLight(0xffffff, 2.0);
dirLight1.position.set(-10, 20, 10);
dirLight1.castShadow = true;
dirLight1.shadow.mapSize.set(2048, 2048);
dirLight1.shadow.camera.left = -15;
dirLight1.shadow.camera.right = 15;
dirLight1.shadow.camera.top = 15;
dirLight1.shadow.camera.bottom = -15;
dirLight1.shadow.camera.near = 1;
dirLight1.shadow.camera.far = 50;
dirLight1.shadow.radius = 4; // soft shadow edges
scene.add(dirLight1);

// Secondary directional light (fill light) - no shadows for soft fill
const dirLight2 = new THREE.DirectionalLight(0xffffff, 1.2);
dirLight2.position.set(10, 15, -10);
scene.add(dirLight2);

// Additional rim/back light to highlight edges and separate from background
const rimLight = new THREE.DirectionalLight(0xffffff, 1.0);
rimLight.position.set(0, 25, -20);
scene.add(rimLight);

// Optional: add a subtle PointLight near the car for a little extra highlight
const pointLight = new THREE.PointLight(0xffffff, 0.8, 30);
pointLight.position.set(0, 5, 5);
scene.add(pointLight);

// Floor
const floorGeometry = new THREE.PlaneGeometry(20, 20);
const floorMaterial = new THREE.ShadowMaterial({ opacity: 0.4 });
const floor = new THREE.Mesh(floorGeometry, floorMaterial);
floor.rotation.x = -Math.PI / 2;
floor.position.y = 0;
floor.receiveShadow = true;
scene.add(floor);

// Cars array
const cars = [];
let selectedCarIndex = null;

// Camera smooth targets
const wideView = { position: new THREE.Vector3(3, 2, 12), target: new THREE.Vector3(2, 1, 0) };
let camTarget = wideView.target.clone();
let camPos = wideView.position.clone();

// Mouse drag variables for per-car rotation
let isDragging = false;
let previousMouseX = 0;

// DRACOLoader setup
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.4.3/');

const loader = new GLTFLoader();
loader.setDRACOLoader(dracoLoader);

// Load car function
function loadCarModel(path, position, rotationY = 0, scaleFactor = 4) {
  loader.load(path, (gltf) => {
    const car = gltf.scene;

    const box = new THREE.Box3().setFromObject(car);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    car.position.sub(center);
    car.position.add(position);
    car.scale.setScalar(scaleFactor / Math.max(size.x, size.y, size.z));
    car.rotation.y = rotationY;

    car.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        // Optional performance tweak
        child.frustumCulled = false; // if cars are always in view
      }
    });

    scene.add(car);
    cars.push(car);
  });
}

const numCars = 4;

// Spacing between cars
const spacing = 4.5;

// Starting X so that cars are centered
const startX = -((numCars - 2) * spacing) / 2;

// Load cars in a line
const carModels = [
  './models/porsche_991_gt2.glb',
  './models/ferrari_sf90_xx__www.vecarz.com.glb',
  './models/lamborghini_huracan_trofeo__www.vecarz.com.glb',
  './models/bmw_m8_gte__www.vecarz.com.glb'
];

const rotations = [Math.PI / 4, Math.PI / 4, -Math.PI / 4, -Math.PI / 4];

for (let i = 0; i < numCars; i++) {
  const posX = startX + i * spacing;
  loadCarModel(carModels[i], new THREE.Vector3(posX, 0, 0), rotations[i]);
}
// Raycaster
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

function getParentCar(object) {
  while (object) {
    if (cars.includes(object)) return object;
    object = object.parent;
  }
  return null;
}

function selectCar(carIndex) {
  selectedCarIndex = carIndex;

  if (selectedCarIndex !== null) {
    const selectedCar = cars[selectedCarIndex];
    camTarget.copy(selectedCar.position);
    camPos.copy(selectedCar.position).add(new THREE.Vector3(0, 1.5, 5));
  } else {
    camTarget.copy(wideView.target);
    camPos.copy(wideView.position);
  }
}

// Mouse click
function onMouseClick(event) {
  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

  raycaster.setFromCamera(mouse, camera);
  const intersects = raycaster.intersectObjects(cars, true);

  if (intersects.length > 0) {
    const clickedCar = getParentCar(intersects[0].object);
    if (clickedCar) {
      const index = cars.indexOf(clickedCar);
      selectCar(index);
    }
  } else {
    selectCar(null);
  }
}

// Mouse drag for car rotation
function onMouseDown(event) {
  if (selectedCarIndex === null) return;
  isDragging = true;
  previousMouseX = event.clientX;
}

let lastMoveTime = 0;
function onMouseMove(event) {
  if (!isDragging || selectedCarIndex === null) return;

  const now = Date.now();
  if (now - lastMoveTime < 16) return; // Throttle to ~60fps
  lastMoveTime = now;

  const deltaX = event.clientX - previousMouseX;
  previousMouseX = event.clientX;
  cars[selectedCarIndex].rotation.y += deltaX * 0.01;
}

function onMouseUp() {
  isDragging = false;
}

window.addEventListener('click', onMouseClick, false);
window.addEventListener('mousedown', onMouseDown, false);
window.addEventListener('mousemove', onMouseMove, false);
window.addEventListener('mouseup', onMouseUp, false);

// Animate
function animate() {
  requestAnimationFrame(animate);

  camera.position.lerp(camPos, 0.04);
  camera.lookAt(camTarget);

  renderer.render(scene, camera);
}

// Responsive
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();

function add3DText() {
  const fontLoader = new FontLoader();

  fontLoader.load(
    'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r128/examples/fonts/helvetiker_regular.typeface.json',
    (font) => {
      const text = "HEMANG";
      const letterSpacing = 0.2; // space between letters
      let offsetX = -2;

      text.split("").forEach(char => {
        const geometry = new TextGeometry(char, {
          font: font,
          size: 1,
          height: 0.4,
          curveSegments: 1,
          bevelEnabled: true,
          bevelThickness: 0.03,
          bevelSize:0.08,
          bevelOffset: 0,
          bevelSegments: 1,
        });

        

        // Center geometry
        geometry.computeBoundingBox();
        const charWidth = geometry.boundingBox.max.x - geometry.boundingBox.min.x;

        const material = new THREE.MeshStandardMaterial({ color: 0xff5733 });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.x = offsetX;
        mesh.position.y = 2;
        mesh.position.z = -5;
        scene.add(mesh);

        offsetX += charWidth + letterSpacing; // update position for next letter
      });
    },
    undefined,
    (error) => {
      console.error('Failed to load font:', error);
    }
  );
}

add3DText();
// Scroll rotation for selected car
window.addEventListener('wheel', (event) => {
  if (selectedCarIndex === null) return;

  // event.deltaY > 0 : scroll down → clockwise
  // event.deltaY < 0 : scroll up → anticlockwise
  const rotationSpeed = 0.2;
  if (event.deltaY > 0) {
    cars[selectedCarIndex].rotation.y += rotationSpeed;
  } else {
    cars[selectedCarIndex].rotation.y -= rotationSpeed;
  }
});
