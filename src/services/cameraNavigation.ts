/**
 * Camera Navigation Service
 * Interprets camera commands and executes camera movements using Forma CameraApi
 */

import { Forma } from "forma-embedded-view-sdk/auto";
import { CameraCommand } from "./llmService";

export interface GeometryInfo {
    center: [number, number, number];
    bounds?: {
        min: [number, number, number];
        max: [number, number, number];
    };
}

class CameraNavigationService {
    /**
     * Execute a camera command by moving/zooming the camera
     */
    async executeCommand(
        command: CameraCommand,
        geometryContext: {
            buildingPaths: string[];
            roadPaths: string[];
        }
    ): Promise<{ success: boolean; message: string }> {
        try {
            const currentCamera = await Forma.camera.getCurrent();

            switch (command.action) {
                case 'move':
                    return await this.handleMove(command, currentCamera);
                
                case 'zoom':
                    return await this.handleZoom(command, currentCamera);
                
                case 'focus':
                    return await this.handleFocus(command, geometryContext, currentCamera);
                
                case 'unknown':
                    return {
                        success: false,
                        message: command.description || 'Command not understood. Try: "Show me the buildings", "Zoom to roads", "View from above", etc.'
                    };
                
                default:
                    return {
                        success: false,
                        message: 'Unknown camera action'
                    };
            }
        } catch (error) {
            console.error('[Camera Navigation] Error executing command:', error);
            return {
                success: false,
                message: `Error: ${error instanceof Error ? error.message : 'Unknown error'}`
            };
        }
    }

    private async handleMove(
        command: CameraCommand,
        currentCamera: any
    ): Promise<{ success: boolean; message: string }> {
        // Convert array format to object format if needed
        const position = command.position 
            ? { x: command.position[0], y: command.position[1], z: command.position[2] }
            : currentCamera.position;
        const target = command.target
            ? { x: command.target[0], y: command.target[1], z: command.target[2] }
            : currentCamera.target;
        const zoom = command.zoom;

        await Forma.camera.move({
            position: position,
            target: target,
            zoom: zoom,
            transitionTimeMs: 1000 // Smooth 1 second transition
        });

        return {
            success: true,
            message: `Camera moved to view: ${command.description || 'new position'}`
        };
    }

    private async handleZoom(
        command: CameraCommand,
        currentCamera: any
    ): Promise<{ success: boolean; message: string }> {
        const zoomLevel = command.zoom || 50;
        
        await Forma.camera.move({
            position: currentCamera.position,
            target: currentCamera.target,
            zoom: zoomLevel,
            transitionTimeMs: 500 // Smooth 0.5 second transition
        });

        return {
            success: true,
            message: command.description || `Zoomed to ${zoomLevel}%`
        };
    }

    private async handleFocus(
        command: CameraCommand,
        geometryContext: {
            buildingPaths: string[];
            roadPaths: string[];
        },
        currentCamera: any
    ): Promise<{ success: boolean; message: string }> {
        if (!command.entity) {
            return {
                success: false,
                message: 'No entity specified to focus on'
            };
        }

        // Get geometry info for the entity type
        let geometryInfo: GeometryInfo | null = null;
        let pathsToUse: string[] = [];

        if (command.entity === 'building') {
            // Always try to get paths - use context first, then query if needed
            pathsToUse = geometryContext.buildingPaths || [];
            
            // If no paths in context, try to query directly from Forma
            if (pathsToUse.length === 0) {
                console.log('[Camera Navigation] No buildings in context, querying directly from Forma...');
                try {
                    // Try both "buildings" (plural) and "building" (singular) category names
                    try {
                        pathsToUse = await Forma.geometry.getPathsByCategory({category: "buildings"});
                        console.log(`[Camera Navigation] Found ${pathsToUse.length} buildings using "buildings" category`);
                    } catch (err) {
                        console.log('[Camera Navigation] "buildings" category failed, trying "building"...');
                        try {
                            pathsToUse = await Forma.geometry.getPathsByCategory({category: "building"});
                            console.log(`[Camera Navigation] Found ${pathsToUse.length} buildings using "building" category`);
                        } catch (err2) {
                            console.warn('[Camera Navigation] Both category queries failed:', err2);
                            pathsToUse = [];
                        }
                    }
                } catch (error) {
                    console.error('[Camera Navigation] Failed to query buildings:', error);
                    pathsToUse = [];
                }
            } else {
                console.log(`[Camera Navigation] Using ${pathsToUse.length} buildings from context`);
            }
            
            if (pathsToUse.length === 0) {
                return {
                    success: false,
                    message: `No buildings found in the scene. Try creating some buildings first using the building creation buttons.`
                };
            }
            
            geometryInfo = await this.getGeometryCenter(pathsToUse);
        } else if (command.entity === 'road' && geometryContext.roadPaths.length > 0) {
            pathsToUse = geometryContext.roadPaths;
            geometryInfo = await this.getGeometryCenter(pathsToUse);
        } else if (command.entity === 'intersection') {
            // For intersection, try to find where roads meet
            if (geometryContext.roadPaths.length > 0) {
                pathsToUse = geometryContext.roadPaths;
                geometryInfo = await this.getGeometryCenter(pathsToUse);
            }
        }

        if (!geometryInfo) {
            return {
                success: false,
                message: `No ${command.entity}s found in the scene. Try creating some ${command.entity}s first.`
            };
        }

        // Calculate camera position above the center
        const center = geometryInfo.center;
        const height = 200; // Default height above the geometry
        const cameraPosition = {
            x: center[0],
            y: center[1] + height,
            z: center[2]
        };
        const cameraTarget = {
            x: center[0],
            y: center[1],
            z: center[2]
        };

        await Forma.camera.move({
            position: cameraPosition,
            target: cameraTarget,
            zoom: 30, // Medium zoom to show the area
            transitionTimeMs: 1000 // Smooth 1 second transition
        });

        return {
            success: true,
            message: `Focused on ${command.entity}s${command.description ? `: ${command.description}` : ''}`
        };
    }

    /**
     * Get the center point of a collection of geometry paths
     */
    private async getGeometryCenter(paths: string[]): Promise<GeometryInfo> {
        if (paths.length === 0) {
            throw new Error('No paths provided');
        }

        try {
            // Get footprints for all paths to calculate bounds
            const footprints = await Promise.all(
                paths.slice(0, 10).map(async (path) => { // Limit to first 10 for performance
                    try {
                        return await Forma.geometry.getFootprint({ path });
                    } catch (error) {
                        console.warn(`[Camera Navigation] Failed to get footprint for path ${path}:`, error);
                        return null;
                    }
                })
            );

            const validFootprints = footprints.filter(f => f !== null) as any[];

            if (validFootprints.length === 0) {
                // Fallback: return a default center if we can't get footprints
                return {
                    center: [0, 0, 0]
                };
            }

            // Calculate bounding box from all footprints
            let minX = Infinity, minY = Infinity, minZ = Infinity;
            let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

            for (const footprint of validFootprints) {
                if (footprint.positions && footprint.positions.length > 0) {
                    for (let i = 0; i < footprint.positions.length; i += 3) {
                        const x = footprint.positions[i];
                        const y = footprint.positions[i + 1];
                        const z = footprint.positions[i + 2] || 0;

                        minX = Math.min(minX, x);
                        minY = Math.min(minY, y);
                        minZ = Math.min(minZ, z);
                        maxX = Math.max(maxX, x);
                        maxY = Math.max(maxY, y);
                        maxZ = Math.max(maxZ, z);
                    }
                }
            }

            // Calculate center
            const center: [number, number, number] = [
                (minX + maxX) / 2,
                (minY + maxY) / 2,
                (minZ + maxZ) / 2
            ];

            return {
                center,
                bounds: {
                    min: [minX, minY, minZ],
                    max: [maxX, maxY, maxZ]
                }
            };
        } catch (error) {
            console.error('[Camera Navigation] Error calculating geometry center:', error);
            // Fallback to origin
            return {
                center: [0, 0, 0]
            };
        }
    }
}

export const cameraNavigationService = new CameraNavigationService();

