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
        
        // Wait for proposal to be persisted before querying
        try {
            await Forma.proposal.awaitProposalPersisted();
            console.log(`[Building Population] Proposal persisted, querying buildings...`);
        } catch (err) {
            console.warn(`[Building Population] Could not wait for persistence:`, err);
        }
        
        // Small delay to ensure buildings are available in geometry queries
        await new Promise(resolve => setTimeout(resolve, 500));
        
        // Refresh building paths after creation - use "buildings" (plural) as per Forma API
        const buildingPaths = await Forma.geometry.getPathsByCategory({category: "buildings"});
        console.log(`[Building Population] Total buildings in scene: ${buildingPaths.length}`);
        
        return result;
    } catch (err) {
        console.error('[Building Population] Failed:', err);
        const errorMessage = err instanceof Error ? err.message : String(err);
        throw new Error(errorMessage);
    }
}



function App() {
    const [buildingPaths, setBuildingPaths] = useState<string[]>([]);
    const [roadPaths, setRoadPaths] = useState<string[]>([]);
    const [isPopulatingBuildings, setIsPopulatingBuildings] = useState(false);
    const [buildingError, setBuildingError] = useState<string | null>(null);
    const [buildingSuccess, setBuildingSuccess] = useState<string | null>(null);
    const [selectedBuildingType, setSelectedBuildingType] = useState<BuildingType | undefined>(undefined);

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
            
            // Wait a bit and then refresh building paths
            await new Promise(resolve => setTimeout(resolve, 500));
            const paths = await Forma.geometry.getPathsByCategory({category: "buildings"});
            setBuildingPaths(paths);
            
            return result;
        } catch (err) {
            console.error(`[Building Creation] Failed to create ${buildingType} building:`, err);
            throw err;
        }
    };

    useEffect(() => {
        const fetchData = async () => {
            Forma.geometry
                .getPathsByCategory({category: "buildings"})
                .then(setBuildingPaths);
            Forma.geometry
            .getPathsByCategory({category: "road"})
            .then(setRoadPaths);
        };
        fetchData();

        Forma.proposal.subscribe(async () => {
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
                                        const paths = await Forma.geometry.getPathsByCategory({category: "buildings"});
                                        setBuildingPaths(paths);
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
                                    const paths = await Forma.geometry.getPathsByCategory({category: "buildings"});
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
                                    const paths = await Forma.geometry.getPathsByCategory({category: "buildings"});
                                    setBuildingPaths(paths);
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
                                    const paths = await Forma.geometry.getPathsByCategory({category: "buildings"});
                                    setBuildingPaths(paths);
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
                                    const paths = await Forma.geometry.getPathsByCategory({category: "buildings"});
                                    setBuildingPaths(paths);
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