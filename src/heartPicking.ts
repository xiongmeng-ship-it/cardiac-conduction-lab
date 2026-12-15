import { Box3, Matrix4, Mesh, Ray, Vector3 } from 'three';

interface Region {
  bounds: Box3;
  start: number;
  count: number;
  children?: Region[];
}

// The atlas index buffer is spatially ordered by Meshopt. Bound short runs of
// triangles once, including the entire range of both independent morphs.
export function acceleratePicking(mesh: Mesh) {
  const geometry = mesh.geometry;
  const index = geometry.index;
  const morphs = geometry.morphAttributes.position;
  const base = geometry.getAttribute('position');
  if (!index || index.count < 192 || morphs?.length !== 2 || geometry.morphTargetsRelative) return;
  const [atrial, ventricular] = morphs;

  const point = new Vector3(), a = new Vector3(), v = new Vector3();
  let regions: Region[] = [];
  const block = 32 * 3;
  for (let start = 0; start < index.count; start += block) {
    const end = Math.min(start + block, index.count);
    const bounds = new Box3();
    for (let i = start; i < end; i++) {
      const vertex = index.getX(i);
      point.fromBufferAttribute(base, vertex);
      a.fromBufferAttribute(atrial, vertex);
      v.fromBufferAttribute(ventricular, vertex);
      bounds.expandByPoint(point).expandByPoint(a).expandByPoint(v);
      bounds.expandByPoint(a.add(v).sub(point));
    }
    regions.push({ bounds: bounds.expandByScalar(1e-6), start, count: end - start });
  }
  while (regions.length > 1) {
    const parents: Region[] = [];
    for (let i = 0; i < regions.length; i += 8) {
      const children = regions.slice(i, i + 8);
      const bounds = new Box3();
      for (const child of children) bounds.union(child.bounds);
      parents.push({ bounds, start: children[0].start, count: 0, children });
    }
    regions = parents;
  }

  const inverse = new Matrix4(), ray = new Ray();
  const preciseRaycast = mesh.raycast;
  mesh.raycast = (caster, hits) => {
    ray.copy(caster.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
    const { start, count } = geometry.drawRange;
    function visit(region: Region) {
      if (!ray.intersectsBox(region.bounds)) return;
      if (region.children) {
        for (const child of region.children) visit(child);
      } else {
        // Keep Three's exact animated triangle intersections, normals and IDs.
        geometry.setDrawRange(region.start, region.count);
        preciseRaycast.call(mesh, caster, hits);
      }
    }
    try {
      visit(regions[0]);
    } finally {
      geometry.setDrawRange(start, count);
    }
  };
}
