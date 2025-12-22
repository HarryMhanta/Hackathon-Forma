/**
 * Natural Language Camera Navigation Component
 * Allows users to control the camera using natural language commands
 */

import { useState, useRef, useEffect } from "preact/hooks";
import { llmService, LLMResponse } from "../services/llmService";
import { cameraNavigationService } from "../services/cameraNavigation";

interface CameraNavigationProps {
    buildingPaths: string[];
    roadPaths: string[];
}

interface Message {
    type: 'user' | 'assistant' | 'system';
    content: string;
    timestamp: Date;
}

export default function CameraNavigation({ buildingPaths, roadPaths }: CameraNavigationProps) {
    const [messages, setMessages] = useState<Message[]>([
        {
            type: 'system',
            content: 'Welcome! I can help you navigate the camera. Try commands like:\n• "Show me the buildings"\n• "Zoom to the roads"\n• "View from above"\n• "Focus on the intersection"',
            timestamp: new Date()
        }
    ]);
    const [inputValue, setInputValue] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        // Auto-scroll to bottom when new messages arrive
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const handleSubmit = async (e: Event) => {
        e.preventDefault();
        
        if (!inputValue.trim() || isProcessing) {
            return;
        }

        const userMessage: Message = {
            type: 'user',
            content: inputValue.trim(),
            timestamp: new Date()
        };

        setMessages(prev => [...prev, userMessage]);
        setInputValue('');
        setIsProcessing(true);

        try {
            // Parse command with LLM
            const llmResponse: LLMResponse = await llmService.parseCameraCommand(
                userMessage.content,
                {
                    buildingPaths,
                    roadPaths
                }
            );

            // Execute camera command
            const result = await cameraNavigationService.executeCommand(
                llmResponse.command,
                {
                    buildingPaths,
                    roadPaths
                }
            );

            // Add assistant response
            const assistantMessage: Message = {
                type: 'assistant',
                content: result.message + (llmResponse.reasoning ? `\n\nReasoning: ${llmResponse.reasoning}` : ''),
                timestamp: new Date()
            };

            setMessages(prev => [...prev, assistantMessage]);
        } catch (error) {
            console.error('[Camera Navigation] Error:', error);
            const errorMessage: Message = {
                type: 'assistant',
                content: `Error: ${error instanceof Error ? error.message : 'Unknown error occurred'}`,
                timestamp: new Date()
            };
            setMessages(prev => [...prev, errorMessage]);
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <div class="camera-navigation">
            <div class="camera-navigation-header">
                <h3>🎥 Natural Language Camera Control</h3>
                <p class="camera-navigation-subtitle">
                    Tell me where you want to look!
                </p>
            </div>

            <div class="camera-navigation-messages">
                {messages.map((msg, index) => (
                    <div key={index} class={`message message-${msg.type}`}>
                        <div class="message-content">
                            {msg.content.split('\n').map((line, i) => (
                                <div key={i}>{line}</div>
                            ))}
                        </div>
                        <div class="message-timestamp">
                            {msg.timestamp.toLocaleTimeString()}
                        </div>
                    </div>
                ))}
                {isProcessing && (
                    <div class="message message-assistant">
                        <div class="message-content">
                            <div class="loading-spinner">Processing...</div>
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            <form class="camera-navigation-input" onSubmit={handleSubmit}>
                <input
                    type="text"
                    value={inputValue}
                    onInput={(e) => setInputValue((e.target as HTMLInputElement).value)}
                    placeholder="Try: 'Show me the buildings' or 'Zoom to roads'..."
                    disabled={isProcessing}
                    class="camera-input-field"
                />
                <button
                    type="submit"
                    disabled={!inputValue.trim() || isProcessing}
                    class="camera-submit-button"
                >
                    {isProcessing ? 'processing...' : 'Send'}
                </button>
            </form>

            <div class="camera-navigation-hints">
                <strong>Quick commands:</strong>
                <div class="hint-buttons">
                    <button
                        onClick={() => setInputValue('Show me the buildings')}
                        disabled={isProcessing}
                        class="hint-button"
                    >
                        Show buildings
                    </button>
                    <button
                        onClick={() => setInputValue('Zoom to the roads')}
                        disabled={isProcessing}
                        class="hint-button"
                    >
                        Show roads
                    </button>
                    <button
                        onClick={() => setInputValue('View from above')}
                        disabled={isProcessing}
                        class="hint-button"
                    >
                        View from above
                    </button>
                </div>
            </div>
        </div>
    );
}

