/**
 * LLM Service for parsing natural language camera navigation commands
 * Supports OpenAI API and Anthropic Claude API
 */

export interface CameraCommand {
    action: 'move' | 'zoom' | 'rotate' | 'focus' | 'unknown';
    position?: [number, number, number];
    target?: [number, number, number];
    zoom?: number;
    description?: string;
    entity?: string; // e.g., "building", "road", "intersection"
}

export interface LLMResponse {
    command: CameraCommand;
    confidence: number;
    reasoning?: string;
}

class LLMService {
    private apiKey: string;
    private apiType: 'openai' | 'anthropic';
    private baseUrl: string;

    constructor() {
        // Get API key from environment variable
        this.apiKey = import.meta.env.VITE_LLM_API_KEY || '';
        this.apiType = (import.meta.env.VITE_LLM_API_TYPE || 'openai') as 'openai' | 'anthropic';
        
        if (this.apiType === 'anthropic') {
            this.baseUrl = 'https://api.anthropic.com/v1/messages';
        } else {
            this.baseUrl = 'https://api.openai.com/v1/chat/completions';
        }
    }

    /**
     * Parse natural language command into camera navigation instructions
     */
    async parseCameraCommand(
        userInput: string,
        context: {
            buildingPaths: string[];
            roadPaths: string[];
            currentCameraState?: any;
        }
    ): Promise<LLMResponse> {
        if (!this.apiKey) {
            console.warn('[LLM Service] No API key provided. Using fallback parser.');
            return this.fallbackParser(userInput, context);
        }

        try {
            const prompt = this.buildPrompt(userInput, context);
            const response = await this.callLLM(prompt);
            return this.parseLLMResponse(response);
        } catch (error) {
            console.error('[LLM Service] Error calling LLM:', error);
            return this.fallbackParser(userInput, context);
        }
    }

    private buildPrompt(userInput: string, context: any): string {
        return `You are a camera navigation assistant for a 3D urban design application (Autodesk Forma).

The user wants to navigate the camera using natural language. Parse their command and return a JSON response.

Available entities in the scene:
- Buildings: ${context.buildingPaths.length} buildings
- Roads: ${context.roadPaths.length} roads

User command: "${userInput}"

Return a JSON object with this structure:
{
    "action": "move" | "zoom" | "focus" | "unknown",
    "position": [x, y, z] or null,
    "target": [x, y, z] or null,
    "zoom": number (0-100) or null,
    "entity": "building" | "road" | "intersection" | null,
    "description": "brief description of the intended view",
    "reasoning": "why you chose this action"
}

Common commands:
- "Show me the buildings" -> focus on buildings, action: "focus", entity: "building"
- "Zoom to the roads" -> focus on roads, action: "focus", entity: "road"
- "View from above" -> move camera up, action: "move", position: [current_x, current_y + 100, current_z]
- "Look at the intersection" -> focus on intersection, action: "focus", entity: "intersection"
- "Zoom in" -> increase zoom, action: "zoom", zoom: 50
- "Zoom out" -> decrease zoom, action: "zoom", zoom: 10

If the command is unclear, set action to "unknown" and provide a description.

Return ONLY valid JSON, no other text.`;
    }

    private async callLLM(prompt: string): Promise<string> {
        if (this.apiType === 'anthropic') {
            return this.callAnthropic(prompt);
        } else {
            return this.callOpenAI(prompt);
        }
    }

    private async callOpenAI(prompt: string): Promise<string> {
        const response = await fetch(this.baseUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${this.apiKey}`
            },
            body: JSON.stringify({
                model: 'gpt-4o-mini', // Using cheaper model for cost efficiency
                messages: [
                    {
                        role: 'system',
                        content: 'You are a helpful assistant that returns only valid JSON responses.'
                    },
                    {
                        role: 'user',
                        content: prompt
                    }
                ],
                temperature: 0.3,
                response_format: { type: 'json_object' }
            })
        });

        if (!response.ok) {
            throw new Error(`OpenAI API error: ${response.statusText}`);
        }

        const data = await response.json();
        return data.choices[0].message.content;
    }

    private async callAnthropic(prompt: string): Promise<string> {
        const response = await fetch(this.baseUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': this.apiKey,
                'anthropic-version': '2023-06-01'
            },
            body: JSON.stringify({
                model: 'claude-3-haiku-20240307',
                max_tokens: 1024,
                messages: [
                    {
                        role: 'user',
                        content: prompt
                    }
                ]
            })
        });

        if (!response.ok) {
            throw new Error(`Anthropic API error: ${response.statusText}`);
        }

        const data = await response.json();
        return data.content[0].text;
    }

    private parseLLMResponse(response: string): LLMResponse {
        try {
            // Extract JSON from response (in case there's extra text)
            const jsonMatch = response.match(/\{[\s\S]*\}/);
            if (!jsonMatch) {
                throw new Error('No JSON found in response');
            }

            const parsed = JSON.parse(jsonMatch[0]);
            
            // Validate and convert position/target arrays
            let position: [number, number, number] | undefined;
            let target: [number, number, number] | undefined;
            
            if (parsed.position && Array.isArray(parsed.position) && parsed.position.length === 3) {
                position = [parsed.position[0], parsed.position[1], parsed.position[2]];
            }
            
            if (parsed.target && Array.isArray(parsed.target) && parsed.target.length === 3) {
                target = [parsed.target[0], parsed.target[1], parsed.target[2]];
            }
            
            return {
                command: {
                    action: parsed.action || 'unknown',
                    position: position,
                    target: target,
                    zoom: parsed.zoom || undefined,
                    entity: parsed.entity || undefined,
                    description: parsed.description || undefined
                },
                confidence: 0.8,
                reasoning: parsed.reasoning
            };
        } catch (error) {
            console.error('[LLM Service] Error parsing LLM response:', error);
            throw error;
        }
    }

    /**
     * Fallback parser for when LLM is not available
     */
    private fallbackParser(userInput: string, context: any): LLMResponse {
        const lowerInput = userInput.toLowerCase();

        // Simple keyword-based parsing
        if (lowerInput.includes('building')) {
            return {
                command: {
                    action: 'focus',
                    entity: 'building',
                    description: 'Focus on buildings'
                },
                confidence: 0.6
            };
        }

        if (lowerInput.includes('road')) {
            return {
                command: {
                    action: 'focus',
                    entity: 'road',
                    description: 'Focus on roads'
                },
                confidence: 0.6
            };
        }

        if (lowerInput.includes('zoom in') || lowerInput.includes('closer')) {
            return {
                command: {
                    action: 'zoom',
                    zoom: 50,
                    description: 'Zoom in'
                },
                confidence: 0.7
            };
        }

        if (lowerInput.includes('zoom out') || lowerInput.includes('farther')) {
            return {
                command: {
                    action: 'zoom',
                    zoom: 10,
                    description: 'Zoom out'
                },
                confidence: 0.7
            };
        }

        if (lowerInput.includes('above') || lowerInput.includes('top') || lowerInput.includes('from above')) {
            return {
                command: {
                    action: 'move',
                    description: 'View from above'
                },
                confidence: 0.6
            };
        }

        return {
            command: {
                action: 'unknown',
                description: 'Command not understood'
            },
            confidence: 0.3
        };
    }
}

export const llmService = new LLMService();

