import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function generatePointCloud(numPoints: number): { positions: number[]; colors: number[] } {
  const positions: number[] = [];
  const colors: number[] = [];

  const shapes = [
    { cx: 0, cy: 0, cz: 0, r: 5 },
    { cx: 8, cy: 3, cz: 2, r: 3 },
    { cx: -7, cy: -2, cz: -3, r: 4 },
    { cx: 2, cy: -6, cz: 5, r: 2.5 },
    { cx: -5, cy: 5, cz: -5, r: 3.5 },
  ];

  for (let i = 0; i < numPoints; i++) {
    const shapeIndex = Math.floor(Math.random() * shapes.length);
    const shape = shapes[shapeIndex];

    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const r = shape.r * Math.cbrt(Math.random());

    const x = shape.cx + r * Math.sin(phi) * Math.cos(theta) + (Math.random() - 0.5) * 0.5;
    const y = shape.cy + r * Math.sin(phi) * Math.sin(theta) + (Math.random() - 0.5) * 0.5;
    const z = shape.cz + r * Math.cos(phi) + (Math.random() - 0.5) * 0.5;

    positions.push(x, y, z);

    const distFromCenter = Math.sqrt(x * x + y * y + z * z);
    const maxDist = 15;
    const t = Math.min(distFromCenter / maxDist, 1);

    const rColor = Math.floor(100 + t * 155);
    const gColor = Math.floor(150 + (1 - t) * 105);
    const bColor = Math.floor(200 + (0.5 - Math.abs(t - 0.5)) * 55);

    colors.push(
      Math.max(0, Math.min(255, rColor + Math.floor(Math.random() * 30 - 15))),
      Math.max(0, Math.min(255, gColor + Math.floor(Math.random() * 30 - 15))),
      Math.max(0, Math.min(255, bColor + Math.floor(Math.random() * 30 - 15)))
    );
  }

  const planePoints = Math.floor(numPoints * 0.3);
  for (let i = 0; i < planePoints; i++) {
    const x = (Math.random() - 0.5) * 30;
    const y = -8 + Math.random() * 0.5;
    const z = (Math.random() - 0.5) * 30;

    positions.push(x, y, z);
    colors.push(
      139, 119, 101
    );
  }

  return { positions, colors };
}

function writePLY(filename: string, positions: number[], colors: number[]): void {
  const numPoints = positions.length / 3;
  const header = [
    'ply',
    'format ascii 1.0',
    `element vertex ${numPoints}`,
    'property float x',
    'property float y',
    'property float z',
    'property uchar red',
    'property uchar green',
    'property uchar blue',
    'end_header',
  ].join('\n');

  const lines: string[] = [header];

  for (let i = 0; i < numPoints; i++) {
    const pi = i * 3;
    const x = positions[pi].toFixed(6);
    const y = positions[pi + 1].toFixed(6);
    const z = positions[pi + 2].toFixed(6);
    const r = Math.floor(colors[pi]);
    const g = Math.floor(colors[pi + 1]);
    const b = Math.floor(colors[pi + 2]);
    lines.push(`${x} ${y} ${z} ${r} ${g} ${b}`);
  }

  const content = lines.join('\n');
  const outputPath = path.join(__dirname, '..', 'public', 'models', filename);
  fs.writeFileSync(outputPath, content);
  console.log(`Generated ${filename} with ${numPoints} points`);
  console.log(`File size: ${(fs.statSync(outputPath).size / 1024 / 1024).toFixed(2)} MB`);
}

const numPoints = 600000;
console.log(`Generating ${numPoints} points...`);
const { positions, colors } = generatePointCloud(numPoints);
writePLY('pointcloud.ply', positions, colors);
console.log('Done!');
