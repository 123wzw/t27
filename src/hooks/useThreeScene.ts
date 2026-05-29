import { useRef, useEffect, useCallback, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import type { Point3D, PointColor, ColoredPoint } from '../../shared/types';
import { hexToRgb } from '../../shared/types';
import { usePointCloudStore } from '../store/usePointCloudStore';
import { 
  createPointCloudGeometry, 
  createPointCloudMaterial, 
  filterDeletedPoints,
  applyColorsToPoints,
  getPointAtIndex,
  type PointCloudData 
} from '../utils/pointCloud';
import { coordsToHash, pointToHash } from '../utils/hash';

interface UseThreeSceneOptions {
  containerRef: React.RefObject<HTMLDivElement>;
  onPointsDeleted?: () => void;
  onPointsColored?: () => void;
}

export function useThreeScene(options: UseThreeSceneOptions) {
  const { containerRef } = options;
  const { 
    deletedHashes, 
    coloredHashes,
    selectedIndices, 
    selectedColor,
    setTotalPoints, 
    setVisiblePoints,
    setIsLoading,
    addDeletedHashes,
    addColoredPoints,
  } = usePointCloudStore();

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const pointCloudRef = useRef<THREE.Points | null>(null);
  const pointCloudDataRef = useRef<PointCloudData | null>(null);
  const originalColorsRef = useRef<Uint8Array | null>(null);
  const modifiedColorsRef = useRef<Uint8Array | null>(null);

  const [isReady, setIsReady] = useState(false);

  const applyModifiedColors = useCallback(() => {
    if (!pointCloudDataRef.current || !pointCloudRef.current) return;

    const { positions, colors } = pointCloudDataRef.current;
    const pointCount = positions.length / 3;
    
    const updatedColors = new Uint8Array(colors);
    
    for (let i = 0; i < pointCount; i++) {
      const pi = i * 3;
      const hash = coordsToHash(
        positions[pi],
        positions[pi + 1],
        positions[pi + 2]
      );
      
      const customColor = coloredHashes.get(hash);
      if (customColor) {
        updatedColors[pi] = customColor.r;
        updatedColors[pi + 1] = customColor.g;
        updatedColors[pi + 2] = customColor.b;
      }
    }

    pointCloudDataRef.current.colors = updatedColors;
    modifiedColorsRef.current = new Uint8Array(updatedColors);
    originalColorsRef.current = new Uint8Array(updatedColors);

    const geometry = pointCloudRef.current.geometry;
    const colorAttr = new THREE.BufferAttribute(updatedColors, 3, true);
    geometry.setAttribute('color', colorAttr);
    geometry.computeBoundingSphere();
  }, [coloredHashes]);

  const updatePointCloudFromDeletedHashes = useCallback(() => {
    if (!pointCloudDataRef.current || !pointCloudRef.current) return;

    const { originalPositions, originalColors } = pointCloudDataRef.current;
    
    const filtered = filterDeletedPoints(
      originalPositions,
      originalColors,
      deletedHashes
    );

    const withColors = applyColorsToPoints(
      filtered.positions,
      filtered.colors,
      coloredHashes
    );

    const geometry = pointCloudRef.current.geometry;

    const newPositionAttr = new THREE.BufferAttribute(withColors.positions, 3);
    const newColorAttr = new THREE.BufferAttribute(withColors.colors, 3, true);

    geometry.setAttribute('position', newPositionAttr);
    geometry.setAttribute('color', newColorAttr);

    geometry.setDrawRange(0, withColors.visibleCount);
    geometry.computeBoundingSphere();

    pointCloudDataRef.current.positions = withColors.positions;
    pointCloudDataRef.current.colors = withColors.colors;

    setVisiblePoints(withColors.visibleCount);
    originalColorsRef.current = new Uint8Array(withColors.colors);
    modifiedColorsRef.current = new Uint8Array(withColors.colors);
  }, [deletedHashes, coloredHashes, setVisiblePoints]);

  const highlightSelectedPoints = useCallback(() => {
    if (!pointCloudRef.current || !originalColorsRef.current) return;

    const geometry = pointCloudRef.current.geometry;
    const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
    const colors = colorAttr.array as Uint8Array;

    colors.set(originalColorsRef.current);

    selectedIndices.forEach((index) => {
      const ci = index * 3;
      if (ci < colors.length) {
        colors[ci] = 249;
        colors[ci + 1] = 115;
        colors[ci + 2] = 22;
      }
    });

    colorAttr.needsUpdate = true;
  }, [selectedIndices]);

  const deleteSelectedPoints = useCallback((): Point3D[] => {
    if (!pointCloudDataRef.current || selectedIndices.size === 0) return [];

    const { positions } = pointCloudDataRef.current;
    const deletedPoints: Point3D[] = [];
    const newDeletedHashes = new Set<string>();

    selectedIndices.forEach((index) => {
      const point = getPointAtIndex(positions, index);
      deletedPoints.push(point);
      newDeletedHashes.add(pointToHash(point));
    });

    addDeletedHashes(newDeletedHashes);

    return deletedPoints;
  }, [selectedIndices, addDeletedHashes]);

  const colorSelectedPoints = useCallback((): ColoredPoint[] => {
    if (!pointCloudDataRef.current || selectedIndices.size === 0) return [];

    const { positions } = pointCloudDataRef.current;
    const colorRgb = hexToRgb(selectedColor);
    const coloredPoints: ColoredPoint[] = [];
    const newColoredMap = new Map<string, PointColor>();

    selectedIndices.forEach((index) => {
      const point = getPointAtIndex(positions, index);
      const hash = pointToHash(point);
      const cp: ColoredPoint = { point, color: colorRgb };
      coloredPoints.push(cp);
      newColoredMap.set(hash, colorRgb);
    });

    addColoredPoints(coloredPoints);

    return coloredPoints;
  }, [selectedIndices, selectedColor, addColoredPoints]);

  const handleExternalDelete = useCallback((points: Point3D[]) => {
    if (!pointCloudDataRef.current) return;
    
    const hashes = new Set(points.map(p => pointToHash(p)));
    addDeletedHashes(hashes);
  }, [addDeletedHashes]);

  const handleExternalColor = useCallback((coloredPoints: ColoredPoint[]) => {
    if (!pointCloudDataRef.current) return;
    addColoredPoints(coloredPoints);
  }, [addColoredPoints]);

  const resetCamera = useCallback(() => {
    if (!controlsRef.current || !pointCloudDataRef.current) return;
    
    controlsRef.current.reset();
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);
    sceneRef.current = scene;

    const width = container.clientWidth;
    const height = container.clientHeight;

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.5, 500);
    camera.position.set(0, 15, 25);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ 
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.screenSpacePanning = true;
    controls.minDistance = 5;
    controls.maxDistance = 100;
    controlsRef.current = controls;

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(10, 20, 10);
    scene.add(directionalLight);

    const gridHelper = new THREE.GridHelper(50, 50, 0x334155, 0x1e293b);
    gridHelper.position.y = -8;
    scene.add(gridHelper);

    const loader = new PLYLoader();
    loader.load('/models/pointcloud.ply', (geometry) => {
      const positions = geometry.getAttribute('position').array as Float32Array;
      const colors = geometry.getAttribute('color')?.array as Uint8Array || new Uint8Array(positions.length);
      
      pointCloudDataRef.current = {
        positions: new Float32Array(positions),
        colors: new Uint8Array(colors),
        originalPositions: new Float32Array(positions),
        originalColors: new Uint8Array(colors),
        pointCount: positions.length / 3,
      };

      originalColorsRef.current = new Uint8Array(colors);
      modifiedColorsRef.current = new Uint8Array(colors);

      const pcGeometry = createPointCloudGeometry(pointCloudDataRef.current);
      const pcMaterial = createPointCloudMaterial();
      const pointCloud = new THREE.Points(pcGeometry, pcMaterial);
      pointCloud.frustumCulled = true;
      scene.add(pointCloud);
      pointCloudRef.current = pointCloud;

      setTotalPoints(pointCloudDataRef.current.pointCount);
      setVisiblePoints(pointCloudDataRef.current.pointCount);
      setIsLoading(false);
      setIsReady(true);

      geometry.computeBoundingSphere();
      const center = geometry.boundingSphere?.center || new THREE.Vector3();
      const radius = geometry.boundingSphere?.radius || 10;
      camera.position.set(center.x, center.y + radius * 0.8, center.z + radius * 1.5);
      controls.target.copy(center);
      controls.update();
    });

    const animate = () => {
      animationFrameRef.current = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container || !camera || !renderer) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      renderer.dispose();
      container.removeChild(renderer.domElement);
    };
  }, [containerRef, setTotalPoints, setVisiblePoints, setIsLoading]);

  useEffect(() => {
    if (isReady) {
      updatePointCloudFromDeletedHashes();
    }
  }, [isReady, updatePointCloudFromDeletedHashes]);

  useEffect(() => {
    if (isReady && coloredHashes.size > 0) {
      applyModifiedColors();
    }
  }, [isReady, coloredHashes, applyModifiedColors]);

  useEffect(() => {
    if (isReady) {
      highlightSelectedPoints();
    }
  }, [isReady, selectedIndices, highlightSelectedPoints]);

  return {
    camera: cameraRef.current,
    scene: sceneRef.current,
    renderer: rendererRef.current,
    controls: controlsRef.current,
    pointCloud: pointCloudRef.current,
    positions: pointCloudDataRef.current?.positions || null,
    isReady,
    deleteSelectedPoints,
    colorSelectedPoints,
    handleExternalDelete,
    handleExternalColor,
    resetCamera,
  };
}
