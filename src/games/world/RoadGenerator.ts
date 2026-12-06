import * as THREE from 'three';

export interface RoadLane {
  id: string;
  start: THREE.Vector3;
  end: THREE.Vector3;
  direction: THREE.Vector3;
  speedLimit: number;
}

export interface RoadIntersection {
  id: string;
  center: THREE.Vector3;
  radius: number;
}

export function getTrafficSignal(timeSeconds: number = Date.now() / 1000): {
  nsColor: 'GREEN' | 'YELLOW' | 'RED';
  ewColor: 'GREEN' | 'YELLOW' | 'RED';
} {
  const cycle = timeSeconds % 20; // 20-second cycle
  if (cycle < 8.0) {
    return { nsColor: 'GREEN', ewColor: 'RED' };
  } else if (cycle < 10.0) {
    return { nsColor: 'YELLOW', ewColor: 'RED' };
  } else if (cycle < 18.0) {
    return { nsColor: 'RED', ewColor: 'GREEN' };
  } else {
    return { nsColor: 'RED', ewColor: 'YELLOW' };
  }
}

export interface ChunkRoadData {
  group: THREE.Group;
  lanes: RoadLane[];
  intersections: RoadIntersection[];
}

export class RoadGenerator {
  private roadMaterial: THREE.MeshStandardMaterial;
  private stripeYellowMat: THREE.MeshBasicMaterial;
  private stripeWhiteMat: THREE.MeshBasicMaterial;
  private sidewalkMaterial: THREE.MeshStandardMaterial;

  constructor() {
    this.roadMaterial = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.75,
      metalness: 0.15,
    });

    this.sidewalkMaterial = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.65,
      metalness: 0.2,
    });

    this.stripeYellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    this.stripeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  }

  /**
   * Generates roads, lanes, and markings for a 2D chunk cell
   * @param cx Chunk coordinate X
   * @param cz Chunk coordinate Z
   * @param chunkSize Size of chunk (80m)
   */
  public generateRoadsForChunk(cx: number, cz: number, chunkSize: number = 80): ChunkRoadData {
    const group = new THREE.Group();
    const lanes: RoadLane[] = [];
    const intersections: RoadIntersection[] = [];

    const hasNorthSouthRoad = cx % 2 === 0;
    const hasEastWestRoad = cz % 2 === 0;
    const isIntersection = hasNorthSouthRoad && hasEastWestRoad;

    const halfSize = chunkSize / 2;
    const avenueWidth = 18.0; // 4-lane avenue width
    const streetWidth = 14.0; // 2-lane cross street width

    // 1. North-South Road Segment
    if (hasNorthSouthRoad) {
      const nsRoad = new THREE.Mesh(
        new THREE.PlaneGeometry(avenueWidth, chunkSize),
        this.roadMaterial
      );
      nsRoad.rotation.x = -Math.PI / 2;
      nsRoad.position.set(0, 0.02, 0);
      nsRoad.receiveShadow = true;
      group.add(nsRoad);

      // Yellow double center lines
      const addYellow = (offsetX: number) => {
        const line = new THREE.Mesh(
          new THREE.PlaneGeometry(0.18, chunkSize),
          this.stripeYellowMat
        );
        line.rotation.x = -Math.PI / 2;
        line.position.set(offsetX, 0.035, 0);
        group.add(line);
      };
      addYellow(-0.16);
      addYellow(0.16);

      // White lane dividers
      for (let lz = -halfSize + 4; lz < halfSize; lz += 8) {
        const dashL = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 3.8), this.stripeWhiteMat);
        dashL.rotation.x = -Math.PI / 2;
        dashL.position.set(-4.4, 0.035, lz);

        const dashR = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 3.8), this.stripeWhiteMat);
        dashR.rotation.x = -Math.PI / 2;
        dashR.position.set(4.4, 0.035, lz);

        group.add(dashL, dashR);
      }

      if (isIntersection) {
        // Split straight lanes at intersection approach (-12 / +12) so curved turn lanes branch cleanly
        const pushSeg = (id: string, x1: number, z1: number, x2: number, z2: number, dirZ: number) => {
          lanes.push({
            id,
            start: new THREE.Vector3(x1, 0.02, z1),
            end: new THREE.Vector3(x2, 0.02, z2),
            direction: new THREE.Vector3(0, 0, dirZ),
            speedLimit: 25,
          });
        };
        pushSeg(`ns-south-in-${cx}-${cz}`, 4.4, -halfSize, 4.4, -12, 1);
        pushSeg(`ns-south-mid-${cx}-${cz}`, 4.4, -12, 4.4, 12, 1);
        pushSeg(`ns-south-out-${cx}-${cz}`, 4.4, 12, 4.4, halfSize, 1);

        pushSeg(`ns-north-in-${cx}-${cz}`, -4.4, halfSize, -4.4, 12, -1);
        pushSeg(`ns-north-mid-${cx}-${cz}`, -4.4, 12, -4.4, -12, -1);
        pushSeg(`ns-north-out-${cx}-${cz}`, -4.4, -12, -4.4, -halfSize, -1);
      } else {
        lanes.push({
          id: `ns-south-${cx}-${cz}`,
          start: new THREE.Vector3(4.4, 0.02, -halfSize),
          end: new THREE.Vector3(4.4, 0.02, halfSize),
          direction: new THREE.Vector3(0, 0, 1),
          speedLimit: 25,
        });
        lanes.push({
          id: `ns-north-${cx}-${cz}`,
          start: new THREE.Vector3(-4.4, 0.02, halfSize),
          end: new THREE.Vector3(-4.4, 0.02, -halfSize),
          direction: new THREE.Vector3(0, 0, -1),
          speedLimit: 25,
        });
      }
    }

    // 2. East-West Cross-Street Segment
    if (hasEastWestRoad) {
      const ewRoad = new THREE.Mesh(
        new THREE.PlaneGeometry(chunkSize, streetWidth),
        this.roadMaterial
      );
      ewRoad.rotation.x = -Math.PI / 2;
      ewRoad.position.set(0, 0.022, 0);
      ewRoad.receiveShadow = true;
      group.add(ewRoad);

      // Yellow dashed center line for cross-streets
      for (let lx = -halfSize + 4; lx < halfSize; lx += 8) {
        if (isIntersection && Math.abs(lx) < avenueWidth / 2 + 2) continue;
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.16), this.stripeYellowMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(lx, 0.035, 0);
        group.add(dash);
      }

      if (isIntersection) {
        const pushEW = (id: string, x1: number, z1: number, x2: number, z2: number, dirX: number) => {
          lanes.push({
            id,
            start: new THREE.Vector3(x1, 0.02, z1),
            end: new THREE.Vector3(x2, 0.02, z2),
            direction: new THREE.Vector3(dirX, 0, 0),
            speedLimit: 20,
          });
        };
        pushEW(`ew-east-in-${cx}-${cz}`, -halfSize, 3.5, -12, 3.5, 1);
        pushEW(`ew-east-mid-${cx}-${cz}`, -12, 3.5, 12, 3.5, 1);
        pushEW(`ew-east-out-${cx}-${cz}`, 12, 3.5, halfSize, 3.5, 1);

        pushEW(`ew-west-in-${cx}-${cz}`, halfSize, -3.5, 12, -3.5, -1);
        pushEW(`ew-west-mid-${cx}-${cz}`, 12, -3.5, -12, -3.5, -1);
        pushEW(`ew-west-out-${cx}-${cz}`, -12, -3.5, -halfSize, -3.5, -1);
      } else {
        lanes.push({
          id: `ew-east-${cx}-${cz}`,
          start: new THREE.Vector3(-halfSize, 0.02, 3.5),
          end: new THREE.Vector3(halfSize, 0.02, 3.5),
          direction: new THREE.Vector3(1, 0, 0),
          speedLimit: 20,
        });
        lanes.push({
          id: `ew-west-${cx}-${cz}`,
          start: new THREE.Vector3(halfSize, 0.02, -3.5),
          end: new THREE.Vector3(-halfSize, 0.02, -3.5),
          direction: new THREE.Vector3(-1, 0, 0),
          speedLimit: 20,
        });
      }
    }

    // 2b. Organic Curved S-Curve Connector Parkway in interior chunks (adds curved roads outside downtown)
    const isCentralOrHighway = (Math.abs(cx) <= 1 && Math.abs(cz) <= 1) || (cz >= 2 && Math.abs(cx) <= 1);
    if (!hasNorthSouthRoad && !hasEastWestRoad && !isCentralOrHighway && (cx + cz) % 2 === 0) {
      this.addCurvedParkway(group, lanes, cx, cz, halfSize);
    }

    // 3. 4-Way Intersection Markings, Curved Turn Arcs, Roundabout & Crosswalks
    if (isIntersection) {
      intersections.push({
        id: `inter-${cx}-${cz}`,
        center: new THREE.Vector3(0, 0, 0),
        radius: Math.max(avenueWidth, streetWidth) / 2 + 2,
      });

      // Decorative glowing roundabout ring in the center of the intersection
      const roundaboutRing = new THREE.Mesh(
        new THREE.RingGeometry(2.6, 3.1, 24),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
      );
      roundaboutRing.rotation.x = -Math.PI / 2;
      roundaboutRing.position.y = 0.038;
      group.add(roundaboutRing);

      // Add smooth Bezier curved turning lanes connecting N/S & E/W approaches
      this.addBezierLane(lanes, `turn-sw-${cx}-${cz}`, new THREE.Vector3(4.4, 0.02, -12), new THREE.Vector3(4.4, 0.02, -3.5), new THREE.Vector3(-12, 0.02, -3.5), 4, 18);
      this.addBezierLane(lanes, `turn-wn-${cx}-${cz}`, new THREE.Vector3(12, 0.02, -3.5), new THREE.Vector3(-4.4, 0.02, -3.5), new THREE.Vector3(-4.4, 0.02, -12), 4, 18);
      this.addBezierLane(lanes, `turn-ne-${cx}-${cz}`, new THREE.Vector3(-4.4, 0.02, 12), new THREE.Vector3(-4.4, 0.02, 3.5), new THREE.Vector3(12, 0.02, 3.5), 4, 18);
      this.addBezierLane(lanes, `turn-es-${cx}-${cz}`, new THREE.Vector3(-12, 0.02, 3.5), new THREE.Vector3(4.4, 0.02, 3.5), new THREE.Vector3(4.4, 0.02, 12), 4, 18);

      // Pedestrian Zebra Crosswalks at 4 intersection approaches
      const zebraOffsets = [-7, -5, -3, -1, 1, 3, 5, 7];

      // North & South zebra bars
      const addZebraNS = (zPos: number) => {
        zebraOffsets.forEach((zx) => {
          const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.8), this.stripeWhiteMat);
          bar.rotation.x = -Math.PI / 2;
          bar.position.set(zx, 0.036, zPos);
          group.add(bar);
        });
      };
      addZebraNS(-streetWidth / 2 - 2);
      addZebraNS(streetWidth / 2 + 2);

      // East & West zebra bars
      const ewZebraOffsets = [-5, -3, -1, 1, 3, 5];
      const addZebraEW = (xPos: number) => {
        ewZebraOffsets.forEach((zy) => {
          const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.2), this.stripeWhiteMat);
          bar.rotation.x = -Math.PI / 2;
          bar.position.set(xPos, 0.036, zy);
          group.add(bar);
        });
      };
      addZebraEW(-avenueWidth / 2 - 2);
      addZebraEW(avenueWidth / 2 + 2);

      // 4-Way Traffic Light Signal Towers
      const addTrafficLight = (x: number, z: number, facingY: number) => {
        const tlGroup = new THREE.Group();
        tlGroup.position.set(x, 0, z);
        tlGroup.rotation.y = facingY;

        // Vertical steel mast
        const mastGeo = new THREE.CylinderGeometry(0.12, 0.14, 5.0, 8);
        const mastMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
        const mast = new THREE.Mesh(mastGeo, mastMat);
        mast.position.y = 2.5;
        tlGroup.add(mast);

        // Cantilever arm extending towards roadway
        const armGeo = new THREE.BoxGeometry(0.1, 0.1, 2.4);
        const arm = new THREE.Mesh(armGeo, mastMat);
        arm.position.set(0, 4.8, 1.2);
        tlGroup.add(arm);

        // Signal Housing Box
        const boxGeo = new THREE.BoxGeometry(0.4, 1.2, 0.35);
        const boxMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
        const box = new THREE.Mesh(boxGeo, boxMat);
        box.position.set(0, 4.3, 2.2);
        tlGroup.add(box);

        // Lenses: Red, Yellow, Green
        const lensGeo = new THREE.SphereGeometry(0.11, 8, 8);
        const redLens = new THREE.Mesh(lensGeo, new THREE.MeshBasicMaterial({ color: 0xef4444 }));
        redLens.position.set(0, 4.65, 2.38);

        const yellowLens = new THREE.Mesh(lensGeo, new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
        yellowLens.position.set(0, 4.3, 2.38);

        const greenLens = new THREE.Mesh(lensGeo, new THREE.MeshBasicMaterial({ color: 0x10b981 }));
        greenLens.position.set(0, 3.95, 2.38);

        tlGroup.add(redLens, yellowLens, greenLens);
        group.add(tlGroup);
      };

      const cornerX = avenueWidth / 2 + 1.2;
      const cornerZ = streetWidth / 2 + 1.2;
      addTrafficLight(-cornerX, -cornerZ, 0);
      addTrafficLight(cornerX, -cornerZ, -Math.PI / 2);
      addTrafficLight(cornerX, cornerZ, Math.PI);
      addTrafficLight(-cornerX, cornerZ, Math.PI / 2);
    }

    return { group, lanes, intersections };
  }

  /**
   * Samples a quadratic Bezier curve into chained RoadLane segments so traffic AI
   * and Pure Pursuit autodrive smoothly follow curved arcs.
   */
  private addBezierLane(
    lanes: RoadLane[],
    idPrefix: string,
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    segments: number,
    speedLimit: number
  ) {
    const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
    const pts = curve.getPoints(segments);
    for (let i = 0; i < pts.length - 1; i++) {
      const start = pts[i];
      const end = pts[i + 1];
      const dir = new THREE.Vector3().subVectors(end, start).normalize();
      lanes.push({
        id: `${idPrefix}-${i}`,
        start,
        end,
        direction: dir,
        speedLimit,
      });
    }
  }

  /**
   * Generates a sweeping S-curve parkway with asphalt segments and curved lane waypoints.
   */
  private addCurvedParkway(
    group: THREE.Group,
    lanes: RoadLane[],
    cx: number,
    cz: number,
    halfSize: number
  ) {
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(-halfSize, 0.024, -14),
      new THREE.Vector3(-12, 0.024, -14),
      new THREE.Vector3(12, 0.024, 14),
      new THREE.Vector3(halfSize, 0.024, 14)
    );
    const steps = 10;
    const pts = curve.getPoints(steps);
    const roadWidth = 11.0;

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const segVec = new THREE.Vector3().subVectors(b, a);
      const len = segVec.length();
      const dir = segVec.clone().normalize();
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      const yaw = Math.atan2(dir.x, dir.z);

      const segMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(roadWidth, len + 0.6),
        this.roadMaterial
      );
      segMesh.rotation.order = 'YXZ';
      segMesh.rotation.y = yaw;
      segMesh.rotation.x = -Math.PI / 2;
      segMesh.position.set(mid.x, 0.024, mid.z);
      segMesh.receiveShadow = true;
      group.add(segMesh);

      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(0.18, len * 0.65),
        this.stripeYellowMat
      );
      stripe.rotation.order = 'YXZ';
      stripe.rotation.y = yaw;
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(mid.x, 0.038, mid.z);
      group.add(stripe);

      // Right-hand & opposing curved lanes offset perpendicularly
      const perp = new THREE.Vector3(dir.z, 0, -dir.x);
      lanes.push({
        id: `scurve-fwd-${cx}-${cz}-${i}`,
        start: a.clone().addScaledVector(perp, 2.6),
        end: b.clone().addScaledVector(perp, 2.6),
        direction: dir.clone(),
        speedLimit: 22,
      });
      lanes.push({
        id: `scurve-rev-${cx}-${cz}-${i}`,
        start: b.clone().addScaledVector(perp, -2.6),
        end: a.clone().addScaledVector(perp, -2.6),
        direction: dir.clone().negate(),
        speedLimit: 22,
      });
    }
  }
}
