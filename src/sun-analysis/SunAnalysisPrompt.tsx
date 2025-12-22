import { useState } from "preact/hooks";
import { parseSunPrompt, ParsedSunCommand } from "./promptParser";
import { sunAnalysisService, SunAnalysisResult } from "./sunAnalysisService";

interface SunAnalysisPromptProps {
    onResult?: (result: SunAnalysisResult) => void;
}

/**
 * Prompt-based Sun Analysis Component
 * Provides MCP-like interface for natural language sun analysis commands
 */
export function SunAnalysisPrompt({ onResult }: SunAnalysisPromptProps) {
    const [prompt, setPrompt] = useState<string>("");
    const [isProcessing, setIsProcessing] = useState<boolean>(false);
    const [lastResult, setLastResult] = useState<SunAnalysisResult | null>(null);
    const [commandHistory, setCommandHistory] = useState<string[]>([]);

    const handleSubmit = async (e: Event) => {
        e.preventDefault();
        if (!prompt.trim() || isProcessing) return;

        setIsProcessing(true);
        setCommandHistory(prev => [...prev, prompt]);

        try {
            // Parse the prompt
            const parsedCommand = parseSunPrompt(prompt);
            
            if (!parsedCommand) {
                const errorResult: SunAnalysisResult = {
                    success: false,
                    message: "Could not understand the command. Try: 'Set sun to June 21, 2024 at 2pm', 'Get current sun position', or 'Run sun hours analysis'",
                    error: "Invalid command format"
                };
                setLastResult(errorResult);
                if (onResult) onResult(errorResult);
                setIsProcessing(false);
                return;
            }

            // Execute the command
            let result: SunAnalysisResult;
            
            switch (parsedCommand.action) {
                case 'getCurrentSun':
                    result = await sunAnalysisService.getCurrentSunDate();
                    break;
                    
                case 'setDate':
                    if (!parsedCommand.date) {
                        result = {
                            success: false,
                            message: "Could not parse date from prompt",
                            error: "Date parsing failed"
                        };
                    } else {
                        result = await sunAnalysisService.setSunDate(parsedCommand.date);
                    }
                    break;
                    
                case 'runAnalysis':
                    if (!parsedCommand.analysisType) {
                        result = {
                            success: false,
                            message: "Could not determine analysis type",
                            error: "Analysis type not specified"
                        };
                    } else {
                        result = await sunAnalysisService.runSunAnalysis(
                            parsedCommand.analysisType,
                            parsedCommand.parameters
                        );
                    }
                    break;
                    
                default:
                    result = {
                        success: false,
                        message: "Unknown command",
                        error: "Unsupported action"
                    };
            }

            setLastResult(result);
            if (onResult) onResult(result);
            
            // Clear prompt on success
            if (result.success) {
                setPrompt("");
            }
        } catch (error) {
            const errorResult: SunAnalysisResult = {
                success: false,
                message: "An error occurred while processing the command",
                error: error instanceof Error ? error.message : String(error)
            };
            setLastResult(errorResult);
            if (onResult) onResult(errorResult);
        } finally {
            setIsProcessing(false);
        }
    };

    const handleKeyPress = (e: KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSubmit(e);
        }
    };

    const examplePrompts = [
        "Set sun to June 21, 2024 at 2pm",
        "Get current sun position",
        "Run sun hours analysis",
        "Set sun to today at noon",
        "Show me the sun position"
    ];

    return (
        <div class="sun-analysis-prompt">
            <div class="section">
                <h3>Sun Analysis (Prompt-Based)</h3>
                <p class="description">
                    Enter natural language commands to control sun position and run analyses.
                    Examples: "Set sun to June 21 at 2pm", "Get current sun position", "Run sun hours analysis"
                </p>
            </div>

            <form onSubmit={handleSubmit} class="prompt-form">
                <div class="input-group">
                    <input
                        type="text"
                        value={prompt}
                        onInput={(e) => setPrompt((e.target as HTMLInputElement).value)}
                        onKeyPress={handleKeyPress}
                        placeholder="Enter a command (e.g., 'Set sun to June 21, 2024 at 2pm')"
                        disabled={isProcessing}
                        class="prompt-input"
                    />
                    <button 
                        type="submit" 
                        disabled={isProcessing || !prompt.trim()}
                        class="submit-button"
                    >
                        {isProcessing ? "Processing..." : "Execute"}
                    </button>
                </div>
            </form>

            {lastResult && (
                <div class={`result ${lastResult.success ? 'success' : 'error'}`}>
                    <div class="result-header">
                        <strong>{lastResult.success ? '✓' : '✗'} {lastResult.success ? 'Success' : 'Error'}</strong>
                    </div>
                    <div class="result-message">{lastResult.message}</div>
                    {lastResult.error && (
                        <div class="result-error">Error: {lastResult.error}</div>
                    )}
                    {lastResult.data?.currentDate && (
                        <div class="result-data">
                            Date: {lastResult.data.currentDate.toISOString()}
                        </div>
                    )}
                </div>
            )}

            {commandHistory.length > 0 && (
                <div class="command-history">
                    <h4>Command History</h4>
                    <ul>
                        {commandHistory.slice(-5).reverse().map((cmd, idx) => (
                            <li key={idx} onClick={() => setPrompt(cmd)} class="history-item">
                                {cmd}
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <div class="examples">
                <h4>Example Commands</h4>
                <ul class="example-list">
                    {examplePrompts.map((example, idx) => (
                        <li key={idx} onClick={() => setPrompt(example)} class="example-item">
                            "{example}"
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}

