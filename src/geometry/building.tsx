/**
 * Building Creation Service
 * Creates buildings using Forma FloorStack API with random placement
 */

import { Forma } from "forma-embedded-view-sdk/auto";

export interface BuildingConfig {
    width: number;
    depth: number;
    floorHeight: number;
    numFloors: number;
    position: { x: number; y: number; z: number };
    type?: BuildingType;
}

export enum BuildingType {
    LINE_BUILDING = "line_building",
    BASIC_BUILDING = "basic_building",
    SKETCH_3D_BUILDING = "sketch_3d_building",
    HOUSE = "house"
}

/**
 * Building type definitions matching Forma's building creation types
*/
export const BuildingTypeDefinitions = {
    [BuildingType.LINE_BUILDING]: {
        name: "Line Building",
        shortcut: "L",
        minWidth: 10,
        maxWidth: 30,
        minDepth: 10,
        maxDepth: 30,
        floorHeight: 3.0,
        minFloors: 1,
        maxFloors: 5,
        description: "Building created from a line/path (follows a route)"
    },
    [BuildingType.BASIC_BUILDING]: {
        name: "Basic Building",
        shortcut: "B",
        minWidth: 8,
        maxWidth: 25,
        minDepth: 8,
        maxDepth: 25,
        floorHeight: 3.0,
        minFloors: 1,
        maxFloors: 8,
        description: "Simple rectangular building with flat floors"
    },
    [BuildingType.SKETCH_3D_BUILDING]: {
        name: "3D Sketch Building",
        shortcut: "3",
        minWidth: 12,
        maxWidth: 30,
        minDepth: 12,
        maxDepth: 30,
        floorHeight: 3.5,
        minFloors: 2,
        maxFloors: 10,
        description: "Building with custom 3D shape and complex geometry"
    },
    [BuildingType.HOUSE]: {
        name: "House",
        shortcut: "E",
        minWidth: 6,
        maxWidth: 15,
        minDepth: 6,
        maxDepth: 15,
        floorHeight: 2.8,
        minFloors: 1,
        maxFloors: 3,
        description: "Residential house with pitched roof style"
    }
};

/**
 * Helper function to create a basic building using FloorStack API
 */
const createBasicBuilding = async (config: BuildingConfig): Promise<string> => {
    // Create floors from bottom to top
    const floors = [];
    for (let i = 0; i < config.numFloors; i++) {
        floors.push({
            polygon: [
                [0, 0],
                [config.width, 0],
                [config.width, config.depth],
                [0, config.depth],
                [0, 0] // Must be counterclockwise and closed
            ],
            height: config.floorHeight
        });
    }

    console.log(`[Building Creation] Creating floor stack with ${floors.length} floors...`);
    
    // Create the building element
    const { urn } = await Forma.elements.floorStack.createFromFloors({
        floors: [
            {
             polygon: [ [0, 0], [10, 0], [10, 10], [0, 10], [0, 0] ],
             height: 3,
            },
            {
             polygon: [ [0, 0], [10, 0], [10, 10], [0, 10], [0, 0] ],
             height: 2.6,
            },
            {
             polygon: [ [0, 0], [10, 0], [10, 8], [0, 8], [0, 0] ],
             height: 2.6,
            },
        ]
    });

    return urn;
};

/**
 * Create a single building with interactive placement (user clicks to place)
 * Supports different building types based on Forma's building creation methods
 * This matches the Forma sample code pattern where user clicks to place the building
 */
export const createBuildingInteractive = async (
    config: Omit<BuildingConfig, 'position'>,
    useUserClick: boolean = true
): Promise<{ urn: string; path: string } | null> => {
    try {
        const buildingType = config.type || BuildingType.BASIC_BUILDING;
        const typeDef = BuildingTypeDefinitions[buildingType];
        
        console.log(`[Building Creation] Creating ${typeDef.name} with config:`, {
            type: buildingType,
            width: config.width,
            depth: config.depth,
            floors: config.numFloors,
            floorHeight: config.floorHeight
        });

        // Validate config
        if (config.width <= 0 || config.depth <= 0) {
            throw new Error(`Invalid building dimensions: width=${config.width}, depth=${config.depth}`);
        }
        if (config.numFloors <= 0) {
            throw new Error(`Invalid number of floors: ${config.numFloors}`);
        }
        if (config.floorHeight <= 0) {
            throw new Error(`Invalid floor height: ${config.floorHeight}`);
        }

        // Create floors from bottom to top
        const floors = [];
        for (let i = 0; i < config.numFloors; i++) {
            floors.push({
                polygon: [
                    [0, 0],
                    [config.width, 0],
                    [config.width, config.depth],
                    [0, config.depth],
                    [0, 0] // Must be counterclockwise and closed
                ],
                height: config.floorHeight
            });
        }

        console.log(`[Building Creation] Creating floor stack with ${floors.length} floors...`);
        
        // Create the building element
        const { urn } = await Forma.elements.floorStack.createFromFloors({
            floors: floors
        });

        console.log(`[Building Creation] Building element created with URN: ${urn}`);

        // Get user click position to place the building
        let point: { x: number; y: number; z: number } | undefined;
        
        if (useUserClick) {
            console.log(`[Building Creation] Waiting for user to click in scene to place building...`);
            point = await Forma.designTool.getPoint();
            if (!point) {
                console.log(`[Building Creation] User cancelled building placement`);
                return null;
            }
            console.log(`[Building Creation] User clicked at position: (${point.x}, ${point.y}, ${point.z})`);
        } else {
            // Fallback: use provided position or default
            point = { x: 0, y: 0, z: 0 };
        }

        // Create transform matrix to position the building
        // Using row-major format as shown in Forma sample code: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]
        const transform = [
            1, 0, 0, 0,
            0, 1, 0, 0,
            0, 0, 1, 0,
            point.x, point.y, point.z, 1
        ];

        console.log(`[Building Creation] Adding building to proposal at position (${point.x}, ${point.y}, ${point.z})...`);
        console.log(`[Building Creation] Transform matrix:`, transform);

        // Add building to the proposal
        const result = await Forma.proposal.addElement({ urn, transform });
        console.log(`[Building Creation] Building added to proposal at path: ${result.path}`);

        // Wait for proposal to be persisted so the building appears in geometry queries
        try {
            await Forma.proposal.awaitProposalPersisted();
            console.log(`[Building Creation] Proposal persisted, building should now be visible in geometry queries`);
        } catch (err) {
            console.warn(`[Building Creation] Could not wait for proposal persistence (this is OK, building may still be created):`, err);
        }

        console.log(`[Building Creation] ✓ Building successfully created at (${point.x}, ${point.y}, ${point.z}) with URN: ${urn}`);
        return { urn, path: result.path };
    } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        console.error(`[Building Creation] ✗ Failed to create building:`, {
            error: errorMessage,
            config: config,
            fullError: err
        });
        throw new Error(`Building creation failed: ${errorMessage}`);
    }
};

/**
 * Create a single building at a specific position (non-interactive)
 * Supports different building types based on Forma's building creation methods
 */
export const createBuilding = async (config: BuildingConfig): Promise<{ urn: string } | null> => {
    try {
        const buildingType = config.type || BuildingType.BASIC_BUILDING;
        const typeDef = BuildingTypeDefinitions[buildingType];
        
        console.log(`[Building Creation] Creating ${typeDef.name} with config:`, {
            type: buildingType,
            width: config.width,
            depth: config.depth,
            floors: config.numFloors,
            floorHeight: config.floorHeight,
            position: config.position
        });

        // Validate config
        if (config.width <= 0 || config.depth <= 0) {
            throw new Error(`Invalid building dimensions: width=${config.width}, depth=${config.depth}`);
        }
        if (config.numFloors <= 0) {
            throw new Error(`Invalid number of floors: ${config.numFloors}`);
        }
        if (config.floorHeight <= 0) {
            throw new Error(`Invalid floor height: ${config.floorHeight}`);
        }

        let urn: string;

        // Create building based on type
        // Note: Currently all types use FloorStack API (Basic Building method)
        // Line Building, 3D Sketch, and House could be enhanced with specific APIs in the future
        switch (buildingType) {
            case BuildingType.LINE_BUILDING:
                // Line building: Could use Forma.experimental.housing.createFromLine() in the future
                // For now, use basic building method
                console.log(`[Building Creation] Creating line building (using basic building method)...`);
                urn = await createBasicBuilding(config);
                break;

            case BuildingType.BASIC_BUILDING:
                // Basic building: Use FloorStack API (standard rectangular building)
                console.log(`[Building Creation] Creating basic building...`);
                urn = await createBasicBuilding(config);
                break;

            case BuildingType.SKETCH_3D_BUILDING:
                // 3D Sketch building: More complex geometry, for now use basic building
                // In the future, could use design tool or custom geometry
                console.log(`[Building Creation] Creating 3D sketch building (using basic building method)...`);
                urn = await createBasicBuilding(config);
                break;

            case BuildingType.HOUSE:
                // House: Smaller residential building
                console.log(`[Building Creation] Creating house...`);
                urn = await createBasicBuilding(config);
                break;

            default:
                console.log(`[Building Creation] Unknown type, defaulting to basic building...`);
                urn = await createBasicBuilding(config);
        }

        console.log(`[Building Creation] Building element created with URN: ${urn}`);

        // Create transform matrix to position the building
        // Using row-major format as shown in Forma sample code
        const transform = [
            1, 0, 0, 0,
            0, 1, 0, 0,
            0, 0, 1, 0,
            config.position.x, config.position.y, config.position.z, 1
        ];

        console.log(`[Building Creation] Adding building to proposal at position (${config.position.x}, ${config.position.y}, ${config.position.z})...`);
        console.log(`[Building Creation] Transform matrix:`, transform);

        // Add building to the proposal
        const result = await Forma.proposal.addElement({ urn, transform });
        console.log(`[Building Creation] Building added to proposal at path: ${result.path}`);

        // Wait for proposal to be persisted so the building appears in geometry queries
        try {
            await Forma.proposal.awaitProposalPersisted();
            console.log(`[Building Creation] Proposal persisted, building should now be visible in geometry queries`);
        } catch (err) {
            console.warn(`[Building Creation] Could not wait for proposal persistence (this is OK, building may still be created):`, err);
        }

        console.log(`[Building Creation] ✓ Building successfully created at (${config.position.x}, ${config.position.y}, ${config.position.z}) with URN: ${urn}`);
        return { urn };
    } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        console.error(`[Building Creation] ✗ Failed to create building:`, {
            error: errorMessage,
            config: config,
            fullError: err
        });
        throw new Error(`Building creation failed: ${errorMessage}`);
    }
};

/**
 * Generate a random building configuration
 */
export const generateRandomBuildingConfig = (
    bounds: {
        minX: number;
        maxX: number;
        minY: number;
        maxY: number;
        baseZ?: number;
    },
    buildingType?: BuildingType
): BuildingConfig => {
    // If no type specified, randomly select one
    const type = buildingType || Object.values(BuildingType)[Math.floor(Math.random() * Object.values(BuildingType).length)];
    const typeDef = BuildingTypeDefinitions[type];

    // Generate dimensions based on building type
    const width = Math.random() * (typeDef.maxWidth - typeDef.minWidth) + typeDef.minWidth;
    const depth = Math.random() * (typeDef.maxDepth - typeDef.minDepth) + typeDef.minDepth;
    const floorHeight = typeDef.floorHeight;
    const numFloors = Math.floor(Math.random() * (typeDef.maxFloors - typeDef.minFloors + 1)) + typeDef.minFloors;

    // Random position within bounds
    const x = Math.random() * (bounds.maxX - bounds.minX) + bounds.minX;
    const y = Math.random() * (bounds.maxY - bounds.minY) + bounds.minY;
    const z = bounds.baseZ || 0;

    return {
        width,
        depth,
        floorHeight,
        numFloors,
        position: { x, y, z },
        type
    };
};

/**
 * Generate a building configuration for a specific building type
 */
export const generateBuildingConfigForType = (
    bounds: {
        minX: number;
        maxX: number;
        minY: number;
        maxY: number;
        baseZ?: number;
    },
    buildingType: BuildingType
): BuildingConfig => {
    return generateRandomBuildingConfig(bounds, buildingType);
};

/**
 * Create multiple buildings at random positions
 */
export const createRandomBuildings = async (
    count: number = 5,
    bounds?: {
        minX: number;
        maxX: number;
        minY: number;
        maxY: number;
        baseZ?: number;
    },
    buildingType?: BuildingType
): Promise<{ urns: string[]; created: number; failed: number }> => {
    try {
        // Default bounds if not provided (100x100 meter area)
        const defaultBounds = bounds || {
            minX: -50,
            maxX: 50,
            minY: -50,
            maxY: 50,
            baseZ: 0
        };

        const urns: string[] = [];
        let created = 0;
        let failed = 0;

        console.log(`[Building Creation] Creating ${count} buildings at random positions...`);

        // Create buildings one by one (batch API could be used for better performance)
        for (let i = 0; i < count; i++) {
            try {
                const config = generateRandomBuildingConfig(defaultBounds, buildingType);
                const result = await createBuilding(config);
                
                if (result) {
                    urns.push(result.urn);
                    created++;
                } else {
                    failed++;
                }
            } catch (err) {
                console.error(`[Building Creation] Failed to create building ${i + 1}:`, err);
                failed++;
            }
        }

        console.log(`[Building Creation] Completed: ${created} created, ${failed} failed`);
        return { urns, created, failed };
    } catch (err) {
        console.error("[Building Creation] Error creating random buildings:", err);
        throw err;
    }
};

/**
 * Create buildings with spacing to avoid overlaps
 */
export const createRandomBuildingsWithSpacing = async (
    count: number = 5,
    bounds?: {
        minX: number;
        maxX: number;
        minY: number;
        maxY: number;
        baseZ?: number;
    },
    minSpacing: number = 10,
    buildingType?: BuildingType
): Promise<{ urns: string[]; created: number; failed: number }> => {
    try {
        const defaultBounds = bounds || {
            minX: -50,
            maxX: 50,
            minY: -50,
            maxY: 50,
            baseZ: 0
        };

        const urns: string[] = [];
        const placedPositions: Array<{ x: number; y: number; width: number; depth: number }> = [];
        let created = 0;
        let failed = 0;
        let attempts = 0;
        const maxAttempts = count * 10; // Limit attempts to avoid infinite loop

        console.log(`[Building Creation] Creating ${count} buildings with ${minSpacing}m spacing...`);

        while (created < count && attempts < maxAttempts) {
            attempts++;
            
            try {
                const config = generateRandomBuildingConfig(defaultBounds, buildingType);
                
                // Check if position overlaps with existing buildings
                const hasOverlap = placedPositions.some(placed => {
                    const distanceX = Math.abs(placed.x - config.position.x);
                    const distanceY = Math.abs(placed.y - config.position.y);
                    const requiredSpacingX = (placed.width + config.width) / 2 + minSpacing;
                    const requiredSpacingY = (placed.depth + config.depth) / 2 + minSpacing;
                    
                    return distanceX < requiredSpacingX && distanceY < requiredSpacingY;
                });

                if (hasOverlap) {
                    continue; // Try again with a new random position
                }

                // Position is valid, create the building
                const result = await createBuilding(config);
                
                if (result) {
                    urns.push(result.urn);
                    placedPositions.push({
                        x: config.position.x,
                        y: config.position.y,
                        width: config.width,
                        depth: config.depth
                    });
                    created++;
                } else {
                    failed++;
                }
            } catch (err) {
                console.error(`[Building Creation] Failed to create building ${created + 1}:`, err);
                failed++;
            }
        }

        if (created < count) {
            console.warn(`[Building Creation] Only created ${created} out of ${count} buildings (${attempts} attempts)`);
        }

        console.log(`[Building Creation] Completed: ${created} created, ${failed} failed`);
        return { urns, created, failed };
    } catch (err) {
        console.error("[Building Creation] Error creating random buildings with spacing:", err);
        throw err;
    }
};

/**
 * Get current camera view bounds to populate buildings in visible area
 */
export const getCameraViewBounds = async (): Promise<{
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    baseZ: number;
}> => {
    try {
        const cameraState = await Forma.camera.getCurrent();
        const target = cameraState.target;
        
        // Estimate view bounds based on camera position and target
        // This is a simple estimation - you might want to use actual frustum calculation
        const viewSize = 100; // Approximate view size in meters
        
        return {
            minX: target.x - viewSize / 2,
            maxX: target.x + viewSize / 2,
            minY: target.y - viewSize / 2,
            maxY: target.y + viewSize / 2,
            baseZ: target.z
        };
    } catch (err) {
        console.error("[Building Creation] Error getting camera view bounds:", err);
        // Return default bounds
        return {
            minX: -50,
            maxX: 50,
            minY: -50,
            maxY: 50,
            baseZ: 0
        };
    }
};

