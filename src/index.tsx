import {render} from 'preact';
import './style.css';
import {Forma} from "forma-embedded-view-sdk/auto";
import {useState, useEffect} from "preact/hooks";
import drawLine from "./geometry/line";
import drawRectangle from "./geometry/rectangle";
import CameraNavigation from "./components/CameraNavigation";
import { createRandomBuildings, createRandomBuildingsWithSpacing, getCameraViewBounds, BuildingType, BuildingTypeDefinitions, generateBuildingConfigForType, createBuilding, createBuildingInteractive } from "./geometry/building";

// 3 Legged Token
const clientId = import.meta.env.VITE_FORMA_EXTENSION_CLIENT_ID || "";
const callbackUrl = import.meta.env.VITE_FORMA_EXTENSION_CALLBACK_URL || "";
Forma.auth.configure({
    clientId: clientId,
    callbackUrl: callbackUrl,
    scopes: ["data:write", "data:read"],
});

let globalTokenResponse: { accessToken: string } | null = null;
let _resolveAuth: ((val?: any) => void) | null = null;
const authReady = new Promise((resolve) => { _resolveAuth = resolve });
Forma.auth.acquireTokenOverlay().then(async (tokenResponse) => {
    console.log(`[IWOPT-FCS]: Access Token Received`);
    globalTokenResponse = tokenResponse;
    if (_resolveAuth) _resolveAuth(true);
    const projectRes = await fetch(
        `https://developer.api.autodesk.com/forma/project/v1alpha/projects/${encodeURIComponent(Forma.getProjectId())}`,
        {
          headers: {
            authorization: `Bearer ${globalTokenResponse.accessToken}`,
            "x-ads-region": Forma.getRegion(),
            accept: "application/json",
          },
        }
      );
      if (!projectRes.ok) {
        console.error(`Failed to get project data: ${projectRes.status} - ${projectRes.statusText}`);
        return;
      };
      const projectData = await projectRes.json();
      const projectElement = document.createElement("div");
      projectElement.innerText = JSON.stringify(projectData);
      const projectContainer = document.querySelector(".iwopt-fcs-project");
      if (projectContainer) {
          //projectContainer.appendChild(projectElement);
      } else {
          console.error("Project container not found");
      }
});


const drawTheLine = () => {
    (async () => {
        await authReady;
        try {
            await drawLine();
            console.log("Line drawn successfully");
        } catch (err) {
            console.error('drawLine failed:', err);
        }
    })();
}

const drawTheRectangle = () => {
    (async () => {
        await authReady;
        try {
            await drawRectangle();
            console.log("Rectangle drawn successfully");
        } catch (err) {
            console.error('drawRectangle failed:', err);
        }
    })();
}

const populateRandomBuildings = async (count: number = 5, withSpacing: boolean = true, buildingType?: BuildingType) => {
    await authReady;
    try {
        // Check if user has edit permissions
        const canEdit = await Forma.getCanEdit();
        if (!canEdit) {
            throw new Error("You don't have edit permissions for this project. You need collaborator or admin role to create buildings.");
        }

        const typeName = buildingType ? BuildingTypeDefinitions[buildingType].name : "Random";
        console.log(`[Building Population] Starting creation of ${count} ${typeName} buildings...`);
        
        // Get bounds from current camera view
        const bounds = await getCameraViewBounds();
        console.log(`[Building Population] Using bounds:`, bounds);
        
        let result;
        if (withSpacing) {
            result = await createRandomBuildingsWithSpacing(count, bounds, 10, buildingType);
        } else {
            result = await createRandomBuildings(count, bounds, buildingType);
        }
        
        console.log(`[Building Population] Created ${result.created} buildings, ${result.failed} failed`);
        console.log(`[Building Population] Building paths:`, result.paths);
        
        // Wait for proposal to be persisted before querying
        try {
            await Forma.proposal.awaitProposalPersisted();
            console.log(`[Building Population] Proposal persisted, querying buildings...`);
        } catch (err) {
            console.warn(`[Building Population] Could not wait for persistence:`, err);
        }
        
        // Wait longer for proposal to be fully persisted and buildings to be available
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // Use paths from creation result, and also try to query by category as fallback
        let buildingPaths: string[] = result.paths || [];
        
        // Try to query by category to get all buildings (including any that existed before)
        try {
            const categoryPaths = await Forma.geometry.getPathsByCategory({category: "buildings"});
            console.log(`[Building Population] Found ${categoryPaths.length} buildings using "buildings" category`);
            // Merge with created paths, avoiding duplicates
            const allPaths = new Set([...buildingPaths, ...categoryPaths]);
            buildingPaths = Array.from(allPaths);
        } catch (err) {
            console.log(`[Building Population] "buildings" category failed, trying "building"...`);
            try {
                const categoryPaths = await Forma.geometry.getPathsByCategory({category: "building"});
                console.log(`[Building Population] Found ${categoryPaths.length} buildings using "building" category`);
                // Merge with created paths, avoiding duplicates
                const allPaths = new Set([...buildingPaths, ...categoryPaths]);
                buildingPaths = Array.from(allPaths);
            } catch (err2) {
                console.warn(`[Building Population] Could not query by category, using created paths only:`, err2);
            }
        }
        
        console.log(`[Building Population] Total buildings in scene: ${buildingPaths.length}`);
        return { ...result, paths: buildingPaths };
    } catch (err) {
        console.error('[Building Population] Failed:', err);
        const errorMessage = err instanceof Error ? err.message : String(err);
        throw new Error(errorMessage);
    }
}



// Global storage for building paths created in this session
let globalBuildingPaths: string[] = [];

function App() {
    const [buildingPaths, setBuildingPaths] = useState<string[]>([]);
    const [roadPaths, setRoadPaths] = useState<string[]>([]);
    const [isPopulatingBuildings, setIsPopulatingBuildings] = useState(false);
    const [buildingError, setBuildingError] = useState<string | null>(null);
    const [buildingSuccess, setBuildingSuccess] = useState<string | null>(null);
    const [selectedBuildingType, setSelectedBuildingType] = useState<BuildingType | undefined>(undefined);
    
    // Helper function to update building paths and sync with global storage
    const updateBuildingPaths = (newPaths: string[]) => {
        // Merge with global paths and remove duplicates
        const allPaths = Array.from(new Set([...globalBuildingPaths, ...newPaths]));
        globalBuildingPaths = allPaths;
        setBuildingPaths(allPaths);
        console.log(`[App] Updated building paths: ${allPaths.length} total buildings`);
        return allPaths;
    };

    const createSingleBuilding = async (buildingType: BuildingType, interactive: boolean = true) => {
        await authReady;
        try {
            const canEdit = await Forma.getCanEdit();
            if (!canEdit) {
                throw new Error("You don't have edit permissions for this project.");
            }

            const typeDef = BuildingTypeDefinitions[buildingType];
            
            // Generate building config (without position for interactive mode)
            const bounds = await getCameraViewBounds();
            const baseConfig = generateBuildingConfigForType(bounds, buildingType);
            
            let result;
            if (interactive) {
                // Interactive mode: user clicks to place building
                console.log(`[Building Creation] Creating ${typeDef.name} - click in the scene to place it`);
                result = await createBuildingInteractive({
                    width: baseConfig.width,
                    depth: baseConfig.depth,
                    floorHeight: baseConfig.floorHeight,
                    numFloors: baseConfig.numFloors,
                    type: buildingType
                }, true);
                
                if (!result) {
                    // User cancelled
                    return null;
                }
            } else {
                // Non-interactive mode: use random position
                result = await createBuilding(baseConfig);
            }
            
            // Wait longer for proposal to be fully persisted and buildings to be available
            await new Promise(resolve => setTimeout(resolve, 1000));
            
            // Use path from result if available
            let paths: string[] = [];
            if (result && result.path) {
                // Add the new path to existing paths
                paths = updateBuildingPaths([result.path]);
            } else {
                // Fallback: try to query by category and merge with tracked paths
                try {
                    const categoryPaths = await Forma.geometry.getPathsByCategory({category: "buildings"});
                    console.log(`[Building Creation] Found ${categoryPaths.length} buildings using "buildings" category`);
                    paths = updateBuildingPaths(categoryPaths);
                } catch (err) {
                    console.log(`[Building Creation] "buildings" category failed, trying "building"...`);
                    try {
                        const categoryPaths = await Forma.geometry.getPathsByCategory({category: "building"});
                        console.log(`[Building Creation] Found ${categoryPaths.length} buildings using "building" category`);
                        paths = updateBuildingPaths(categoryPaths);
                    } catch (err2) {
                        console.error(`[Building Creation] Failed to query buildings:`, err2);
                        // Keep existing tracked paths
                        paths = updateBuildingPaths([]);
                    }
                }
            }
            
            return result;
        } catch (err) {
            console.error(`[Building Creation] Failed to create ${buildingType} building:`, err);
            throw err;
        }
    };

    useEffect(() => {
        const fetchData = async () => {
            // Start with tracked paths, then try to query by category to find any pre-existing buildings
            let paths: string[] = [...globalBuildingPaths];
            
            // Try both category names for buildings
            try {
                const categoryPaths = await Forma.geometry.getPathsByCategory({category: "buildings"});
                console.log(`[App] Found ${categoryPaths.length} buildings using "buildings" category`);
                paths = Array.from(new Set([...paths, ...categoryPaths]));
            } catch (err) {
                try {
                    const categoryPaths = await Forma.geometry.getPathsByCategory({category: "building"});
                    console.log(`[App] Found ${categoryPaths.length} buildings using "building" category`);
                    paths = Array.from(new Set([...paths, ...categoryPaths]));
                } catch (err2) {
                    console.warn('Failed to fetch buildings by category, using tracked paths only:', err2);
                }
            }
            
            // Update both global and state
            globalBuildingPaths = paths;
            setBuildingPaths(paths);
            
            try {
                const roadPaths = await Forma.geometry.getPathsByCategory({category: "road"});
                setRoadPaths(roadPaths);
            } catch (err) {
                console.error('Failed to fetch roads:', err);
                setRoadPaths([]);
            }
        };
        fetchData();

        Forma.proposal.subscribe(async () => {
            // Wait a bit for proposal to be fully persisted
            await new Promise(resolve => setTimeout(resolve, 500));
            fetchData();
        });
    }, []);

    const getSelectedGeometryData = async () => {
        console.log(globalTokenResponse);
        const selectedPaths = await Forma.selection.getSelection()
        for (let path of selectedPaths) {
            if (buildingPaths.includes(path)) {
                console.log("Selected path:", path);
            }
            if (roadPaths.includes(path)) {
                console.log("Selected path:", path);
            }
        }
    };

    const reset = () => {
        Forma.render.cleanup();
    }

    const roadFootprint = async () => {
        const selectedPaths = await Forma.selection.getSelection();
        if (!selectedPaths.length) {
            console.error("[IW-PW-OPT-FCS]: No selected paths");
            return;
        }
        for (let path of selectedPaths) {
            if (roadPaths.includes(path)) {
                console.log("Selected road path:", path);
                console.log("Selected road footprint:", (await Forma.geometry.getFootprint({path})));
            }
        };
    }

    async function fetchById(inputValue: string) {
        console.log("Input value:", inputValue);
        //if (roadPaths.includes(inputValue))
        {
            //console.log("Selected road footprint:", (await Forma.geometry.getFootprint({path: inputValue})));
            console.log("Deleted road footprint:", (await Forma.render.remove({ id: inputValue })));
        }
    }

    return   (
        <>
            <div class="section">
                <p>Total number of buildings: {buildingPaths?.length}</p>
                <p>Total number of roads: {roadPaths?.length}</p>
            </div>
            <div class="section">
                <button onClick={getSelectedGeometryData} disabled={!buildingPaths}>Get Geometry Data</button>
                <button onClick={reset}>Reset</button>
                <button onClick={roadFootprint}>Road Footprint</button>
                <input type="text" id="inputId" placeholder="Enter ID" />
                <button onClick={() => {
                    const inputElement = document.getElementById('inputId') as HTMLInputElement;
                    const inputValue = inputElement?.value;
                    if (inputValue) {
                        fetchById(inputValue);
                    } else {
                        console.error("Input field is empty");
                    }
                }}>Fetch by ID</button>
                <button onClick={drawTheLine}>Draw Line</button>
                <button onClick={drawTheRectangle}>Draw Rectangle</button>
            </div>
            <div class="section">
                <h3>🏗️ Building Creation</h3>
                {buildingError && (
                    <div style="background: #fee; border: 1px solid #fcc; border-radius: 4px; padding: 0.75rem; margin-bottom: 1rem; color: #c33;">
                        <strong>Error:</strong> {buildingError}
                    </div>
                )}
                {buildingSuccess && (
                    <div style="background: #efe; border: 1px solid #cfc; border-radius: 4px; padding: 0.75rem; margin-bottom: 1rem; color: #3c3;">
                        <strong>Success:</strong> {buildingSuccess}
                    </div>
                )}
                
                <div style="margin-bottom: 1rem;">
                    <label style="display: block; margin-bottom: 0.5rem; font-weight: bold;">Building Type:</label>
                    <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.5rem;">
                        {Object.values(BuildingType).map((type) => {
                            const typeDef = BuildingTypeDefinitions[type];
                            return (
                                <button
                                    key={type}
                                    onClick={() => setSelectedBuildingType(type)}
                                    style={{
                                        padding: "0.75rem",
                                        border: selectedBuildingType === type ? "2px solid #2196f3" : "1px solid #ddd",
                                        borderRadius: "4px",
                                        background: selectedBuildingType === type ? "#e3f2fd" : "white",
                                        cursor: "pointer",
                                        textAlign: "left"
                                    }}
                                >
                                    <strong>{typeDef.name}</strong>
                                    <br />
                                    <span style="font-size: 0.85rem; color: #666;">{typeDef.description}</span>
                                </button>
                            );
                        })}
                    </div>
                    <button
                        onClick={() => setSelectedBuildingType(undefined)}
                        style={{
                            marginTop: "0.5rem",
                            padding: "0.5rem 1rem",
                            border: "1px solid #ddd",
                            borderRadius: "4px",
                            background: selectedBuildingType === undefined ? "#e3f2fd" : "white",
                            cursor: "pointer"
                        }}
                    >
                        Random Types
                    </button>
                </div>

                <div style="margin-bottom: 1rem;">
                    <label style="display: block; margin-bottom: 0.5rem; font-weight: bold;">Create Single Building:</label>
                    <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                        <button
                            onClick={async () => {
                                if (!selectedBuildingType) {
                                    setBuildingError("Please select a building type first");
                                    return;
                                }
                                setIsPopulatingBuildings(true);
                                setBuildingError(null);
                                setBuildingSuccess(null);
                                try {
                                    const result = await createSingleBuilding(selectedBuildingType, true);
                                    if (result) {
                                        // Paths are already updated in createSingleBuilding
                                        const paths = buildingPaths;
                                        setBuildingSuccess(`Successfully created ${BuildingTypeDefinitions[selectedBuildingType].name} building! Click in the scene to place it. Total buildings: ${paths.length}`);
                                    } else {
                                        setBuildingSuccess("Building creation cancelled");
                                    }
                                } catch (err) {
                                    const errorMsg = err instanceof Error ? err.message : 'Failed to create building. Check console for details.';
                                    setBuildingError(errorMsg);
                                    console.error('Failed to create building:', err);
                                } finally {
                                    setIsPopulatingBuildings(false);
                                }
                            }}
                            disabled={isPopulatingBuildings || !selectedBuildingType}
                            style={{
                                padding: "0.75rem 1.5rem",
                                background: selectedBuildingType ? "#2196f3" : "#ccc",
                                color: "white",
                                border: "none",
                                borderRadius: "4px",
                                cursor: selectedBuildingType ? "pointer" : "not-allowed"
                            }}
                        >
                            {isPopulatingBuildings ? 'Click in scene...' : `Create ${selectedBuildingType ? BuildingTypeDefinitions[selectedBuildingType].name : 'Building'} (Click to Place)`}
                        </button>
                        <button
                            onClick={async () => {
                                if (!selectedBuildingType) {
                                    setBuildingError("Please select a building type first");
                                    return;
                                }
                                setIsPopulatingBuildings(true);
                                setBuildingError(null);
                                setBuildingSuccess(null);
                                try {
                                    await createSingleBuilding(selectedBuildingType, false);
                                    // Get updated paths after a short delay
                                    await new Promise(resolve => setTimeout(resolve, 500));
                                    let paths: string[] = [];
                                    try {
                                        paths = await Forma.geometry.getPathsByCategory({category: "buildings"});
                                    } catch (err) {
                                        try {
                                            paths = await Forma.geometry.getPathsByCategory({category: "building"});
                                        } catch (err2) {
                                            // Use current state as fallback
                                            paths = buildingPaths;
                                        }
                                    }
                                    setBuildingPaths(paths);
                                    setBuildingSuccess(`Successfully created ${BuildingTypeDefinitions[selectedBuildingType].name} building at random position! Total buildings: ${paths.length}`);
                                } catch (err) {
                                    const errorMsg = err instanceof Error ? err.message : 'Failed to create building. Check console for details.';
                                    setBuildingError(errorMsg);
                                    console.error('Failed to create building:', err);
                                } finally {
                                    setIsPopulatingBuildings(false);
                                }
                            }}
                            disabled={isPopulatingBuildings || !selectedBuildingType}
                            style={{
                                padding: "0.75rem 1.5rem",
                                background: selectedBuildingType ? "#4caf50" : "#ccc",
                                color: "white",
                                border: "none",
                                borderRadius: "4px",
                                cursor: selectedBuildingType ? "pointer" : "not-allowed"
                            }}
                        >
                            {isPopulatingBuildings ? 'Creating...' : `Create ${selectedBuildingType ? BuildingTypeDefinitions[selectedBuildingType].name : 'Building'} (Auto Place)`}
                        </button>
                    </div>
                    <p style="font-size: 0.85rem; color: #666; margin-top: 0.5rem;">
                        <strong>Click to Place:</strong> Click in the 3D scene to place the building where you want it.
                        <br />
                        <strong>Auto Place:</strong> Building will be placed at a random position in the current view.
                    </p>
                </div>

                <div style="margin-bottom: 1rem;">
                    <label style="display: block; margin-bottom: 0.5rem; font-weight: bold;">Populate Multiple Buildings:</label>
                    <div style="display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center;">
                        <button 
                            onClick={async () => {
                                setIsPopulatingBuildings(true);
                                setBuildingError(null);
                                setBuildingSuccess(null);
                                try {
                                    const result = await populateRandomBuildings(5, true, selectedBuildingType);
                                    // Use paths from result and update state
                                    const paths = updateBuildingPaths(result.paths || []);
                                    const typeName = selectedBuildingType ? BuildingTypeDefinitions[selectedBuildingType].name : "random";
                                    setBuildingSuccess(`Successfully created ${result.created} ${typeName} building(s)! Total buildings: ${paths.length}`);
                                } catch (err) {
                                    const errorMsg = err instanceof Error ? err.message : 'Failed to populate buildings. Check console for details.';
                                    setBuildingError(errorMsg);
                                    console.error('Failed to populate buildings:', err);
                                } finally {
                                    setIsPopulatingBuildings(false);
                                }
                            }}
                            disabled={isPopulatingBuildings}
                        >
                            {isPopulatingBuildings ? 'Creating...' : 'Populate 5'}
                        </button>
                        <button 
                            onClick={async () => {
                                setIsPopulatingBuildings(true);
                                setBuildingError(null);
                                setBuildingSuccess(null);
                                try {
                                    const result = await populateRandomBuildings(10, true, selectedBuildingType);
                                    // Use paths from result and update state
                                    const paths = updateBuildingPaths(result.paths || []);
                                    const typeName = selectedBuildingType ? BuildingTypeDefinitions[selectedBuildingType].name : "random";
                                    setBuildingSuccess(`Successfully created ${result.created} ${typeName} building(s)! Total buildings: ${paths.length}`);
                                } catch (err) {
                                    const errorMsg = err instanceof Error ? err.message : 'Failed to populate buildings. Check console for details.';
                                    setBuildingError(errorMsg);
                                    console.error('Failed to populate buildings:', err);
                                } finally {
                                    setIsPopulatingBuildings(false);
                                }
                            }}
                            disabled={isPopulatingBuildings}
                        >
                            {isPopulatingBuildings ? 'Creating...' : 'Populate 10'}
                        </button>
                        <button 
                            onClick={async () => {
                                setIsPopulatingBuildings(true);
                                setBuildingError(null);
                                setBuildingSuccess(null);
                                try {
                                    const result = await populateRandomBuildings(20, true, selectedBuildingType);
                                    // Use paths from result and update state
                                    const paths = updateBuildingPaths(result.paths || []);
                                    const typeName = selectedBuildingType ? BuildingTypeDefinitions[selectedBuildingType].name : "random";
                                    setBuildingSuccess(`Successfully created ${result.created} ${typeName} building(s)! Total buildings: ${paths.length}`);
                                } catch (err) {
                                    const errorMsg = err instanceof Error ? err.message : 'Failed to populate buildings. Check console for details.';
                                    setBuildingError(errorMsg);
                                    console.error('Failed to populate buildings:', err);
                                } finally {
                                    setIsPopulatingBuildings(false);
                                }
                            }}
                            disabled={isPopulatingBuildings}
                        >
                            {isPopulatingBuildings ? 'Creating...' : 'Populate 20'}
                        </button>
                    </div>
                </div>
                <p style="font-size: 0.85rem; color: #666; margin-top: 0.5rem;">
                    Select a building type to create specific buildings, or leave as "Random Types" for variety.
                    Buildings will be placed randomly in the current camera view area with spacing to avoid overlaps.
                    <br />
                    <strong>Note:</strong> You need edit permissions (collaborator or admin role) to create buildings.
                </p>
            </div>
            <CameraNavigation buildingPaths={buildingPaths} roadPaths={roadPaths} />
            <div class="iwopt-fcs-project"></div>
        </>
    );
}

render(<App/>, document.getElementById('app'));