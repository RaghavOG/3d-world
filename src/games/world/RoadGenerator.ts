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

      // Record directed lanes for traffic AI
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
        // Skip center if intersection
        if (isIntersection && Math.abs(lx) < avenueWidth / 2 + 2) continue;
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.16), this.stripeYellowMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(lx, 0.035, 0);
        group.add(dash);
      }

      // Record cross street lanes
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

    // 3. 4-Way Intersection Markings & Crosswalks
    if (isIntersection) {
      intersections.push({
        id: `inter-${cx}-${cz}`,
        center: new THREE.Vector3(0, 0, 0),
        radius: Math.max(avenueWidth, streetWidth) / 2 + 2,
      });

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
    }

    return { group, lanes, intersections };
  }
}
