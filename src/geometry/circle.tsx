import {Forma} from "forma-embedded-view-sdk/auto";
import { GeometryData, Transform } from "forma-embedded-view-sdk/render";
import circleDataRaw from "./circle.aps.json?raw";

const circleData = JSON.parse(circleDataRaw);

const drawCircle = async () => {
    try {
        // Extract circle data from APS.JSON format
        const profiles = circleData.$value.profiles;
        const profileKey = Object.keys(profiles)[0];
        const profile = profiles[profileKey];
        
        // Get the circle parameters from the profile
        const profileCurve = profile.loops[0].profile_curves[0];
        const centerPoint = profileCurve.center_point;
        const radius = profileCurve.radius;
        
        console.log("Parsed circle data:", {
            center: centerPoint,
            radius: radius
        });

        // Scale and reposition the circle to be visible
        // The original circle is very small, so we'll scale it up by 10x
        // and move it to be near the other geometries (around x=300, y=0)
        const scale = 10;
        const offsetX = 300;
        const offsetY = 0;
        
        // Tessellate the circle into triangles for rendering
        const segments = 64; // Number of segments around the circle
        const positions: number[] = [];
        
        // Create triangles from center to circumference
        const centerX = centerPoint.x * scale + offsetX;
        const centerY = centerPoint.y * scale + offsetY;
        const centerZ = centerPoint.z;
        const scaledRadius = radius * scale;
        
        for (let i = 0; i < segments; i++) {
            const angle1 = (i / segments) * 2 * Math.PI;
            const angle2 = ((i + 1) / segments) * 2 * Math.PI;
            
            // Triangle vertices: center, point1, point2
            // Center point
            positions.push(centerX, centerY, centerZ);
            
            // First point on circumference
            positions.push(
                centerX + scaledRadius * Math.cos(angle1),
                centerY + scaledRadius * Math.sin(angle1),
                centerZ
            );
            
            // Second point on circumference
            positions.push(
                centerX + scaledRadius * Math.cos(angle2),
                centerY + scaledRadius * Math.sin(angle2),
                centerZ
            );
        }

        // Set color (blue for the circle)
        const color = new Uint8Array([0, 120, 255, 200]);

        const geometryData: GeometryData = {
            color: color,
            position: new Float32Array(positions),
        };

        const transform: Transform = [
            1, 0, 0, 0, // Rotation and scale
            0, 1, 0, 0,
            0, 0, 1, 0,
            0, 0, 0, 1  // Translation
        ];

        const {id} = await Forma.render.addMesh({ geometryData, transform });
        console.log(`Circle drawn with ID: ${id}`);
        console.log(`Circle center (scaled): (${centerX}, ${centerY}, ${centerZ})`);
        console.log(`Circle radius (scaled): ${scaledRadius} (original: ${radius})`);
        console.log(`Circle color: RGBA(${color[0]}, ${color[1]}, ${color[2]}, ${color[3]})`);
        console.log(`Circle triangles: ${segments}`);
        
        return id;
    } catch (err) {
        console.error("Failed to draw circle:", err);
        throw err;
    }
};

export default drawCircle;

