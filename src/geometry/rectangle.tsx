import {Forma} from "forma-embedded-view-sdk/auto";
import { GeometryData, Transform } from "forma-embedded-view-sdk/render";
import rectangleDataRaw from "./rectangle.aps.json?raw";

const rectangleData = JSON.parse(rectangleDataRaw);

const drawRectangle = async () => {
    try {
        // Extract data from the APS.JSON format
        // The structure is: $value -> rectangle -> $value -> vertices/faces/material
        const rectangleValue = rectangleData.$value.rectangle.$value;
        const vertices = rectangleValue.vertices;
        const faces = rectangleValue.faces;
        const materialColor = rectangleValue.material.$value.color;

        console.log("Parsed rectangle data:", {
            vertices,
            faces,
            materialColor
        });

        // Convert vertices to Float32Array for position data
        // Each face defines a triangle, so we need to expand the vertices
        const positions: number[] = [];
        
        for (const face of faces) {
            // Each face is a triangle with 3 vertex indices
            for (const vertexIndex of face) {
                const vertex = vertices[vertexIndex];
                positions.push(vertex[0], vertex[1], vertex[2]);
            }
        }
        
        // Convert material color from [0-1] range to [0-255] range for RGBA
        const color = new Uint8Array([
            Math.floor(materialColor[0] * 255),
            Math.floor(materialColor[1] * 255),
            Math.floor(materialColor[2] * 255),
            Math.floor(materialColor[3] * 255)
        ]);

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
        console.log(`Rectangle drawn with ID: ${id}`);
        console.log(`Rectangle color: RGBA(${color[0]}, ${color[1]}, ${color[2]}, ${color[3]})`);
        console.log(`Rectangle vertices: ${positions.length / 3} vertices`);
        
        return id;
    } catch (err) {
        console.error("Failed to draw rectangle:", err);
        throw err;
    }
};

export default drawRectangle;
