import assert from 'node:assert/strict';
import { cp, stat } from 'node:fs/promises';
import { NodeIO, Logger } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { meshopt, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

// Keep Blender exports as the source of truth, outside the served asset set.
const output = '.cardiac-public';
await cp('public', output, { recursive: true, filter: path => !path.endsWith('.glb') });
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

function anatomy(doc) {
  return doc.getRoot().listNodes().map(node => ({
    name: node.getName(),
    structure: node.getExtras().structureId,
    source: node.getExtras().sourceName,
    parts: node.getMesh()?.listPrimitives().map(part => ({
      material: part.getMaterial()?.getName(),
      vertices: part.getAttribute('POSITION').getCount(),
      triangles: part.getIndices().getCount() / 3,
    })),
  }));
}

for (const view of ['cutaway', 'exterior']) {
  const name = `heart-${view}-v7`;
  const doc = await io.read(`public/models/${name}.glb`);
  const original = anatomy(doc);
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  for (const scene of doc.getRoot().listScenes()) {
    if (!scene.listChildren().length) scene.dispose();
  }
  // No simplification or welding. Quantize all parts on one grid so shared
  // vessel junctions and section edges round to identical positions.
  await doc.transform(
    prune({ keepLeaves: true }),
    meshopt({ encoder: MeshoptEncoder, quantizationVolume: 'scene',
      quantizePosition: 16, quantizeColor: 10 }),
  );
  const target = `${output}/models/${name}-meshopt.glb`;
  await io.write(target, doc);
  const { size } = await stat(target);
  assert.ok(size <= 6_000_000, `${view} exceeds the 6 MB model budget`);
  assert.deepEqual(anatomy(await io.read(target)), original, `${view} anatomy changed during compression`);
  console.log(`${view}: ${(size / 1e6).toFixed(2)} MB`);
}
