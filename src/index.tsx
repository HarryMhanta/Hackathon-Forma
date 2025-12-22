import {render} from 'preact';
import './style.css';
import {Forma} from "forma-embedded-view-sdk/auto";
import {useState, useEffect} from "preact/hooks";
import drawLine from "./geometry/line";
import drawRectangle from "./geometry/rectangle";
import {SunAnalysisPrompt} from "./sun-analysis/SunAnalysisPrompt";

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


function App() {
    const [buildingPaths, setBuildingPaths] = useState<string[]>([]);
    const [roadPaths, setRoadPaths] = useState<string[]>([]);

    useEffect(() => {
        const fetchData = async () => {
            Forma.geometry
                .getPathsByCategory({category: "building"})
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
            <SunAnalysisPrompt onResult={(result) => {
                console.log('[Sun Analysis Result]', result);
            }} />
            <div class="iwopt-fcs-project"></div>
        </>
    );
}

render(<App/>, document.getElementById('app'));