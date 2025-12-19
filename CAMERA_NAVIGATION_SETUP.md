# Natural Language Camera Navigation Setup

This feature allows users to control the Forma camera using natural language commands powered by LLM (Large Language Model) integration.

## Features

- 🎥 **Natural Language Control**: Control camera movements using plain English
- 🤖 **LLM-Powered**: Uses OpenAI or Anthropic Claude to understand user intent
- 🏗️ **Smart Geometry Awareness**: Automatically focuses on buildings, roads, and intersections
- 🔄 **Fallback Parser**: Works even without LLM API key (using keyword-based parsing)

## Setup Instructions

### 1. Environment Variables

Create a `.env` file in the root directory with the following variables:

```env
# LLM API Configuration
VITE_LLM_API_KEY=your_api_key_here
VITE_LLM_API_TYPE=openai  # or "anthropic"

# Existing Forma Extension Variables
VITE_FORMA_EXTENSION_CLIENT_ID=your_client_id
VITE_FORMA_EXTENSION_CALLBACK_URL=your_callback_url
```

### 2. Get an LLM API Key

#### Option A: OpenAI (Recommended for cost efficiency)
1. Go to https://platform.openai.com/
2. Create an account or sign in
3. Navigate to API Keys section
4. Create a new API key
5. Set `VITE_LLM_API_TYPE=openai` in your `.env` file
6. Uses `gpt-4o-mini` model (cost-effective)

#### Option B: Anthropic Claude
1. Go to https://console.anthropic.com/
2. Create an account or sign in
3. Navigate to API Keys section
4. Create a new API key
5. Set `VITE_LLM_API_TYPE=anthropic` in your `.env` file
6. Uses `claude-3-haiku-20240307` model

### 3. Fallback Mode (No API Key Required)

If you don't provide an API key, the extension will use a simple keyword-based parser that supports:
- "Show me the buildings" / "building"
- "Zoom to the roads" / "road"
- "Zoom in" / "closer"
- "Zoom out" / "farther"
- "View from above" / "above" / "top"

## Usage Examples

Once set up, you can use natural language commands like:

- **"Show me the buildings"** - Focuses camera on all buildings
- **"Zoom to the roads"** - Focuses camera on road network
- **"View from above"** - Moves camera to top-down view
- **"Focus on the intersection"** - Centers on road intersections
- **"Zoom in"** - Increases zoom level
- **"Zoom out"** - Decreases zoom level

## How It Works

1. **User Input**: User types a natural language command
2. **LLM Parsing**: Command is sent to LLM API to extract intent and parameters
3. **Geometry Query**: System queries Forma geometry to find relevant elements (buildings, roads)
4. **Camera Movement**: Camera is moved using `Forma.camera.move()` with calculated positions
5. **Feedback**: User receives confirmation message about the camera movement

## Architecture

- **`src/services/llmService.ts`**: Handles LLM API calls and command parsing
- **`src/services/cameraNavigation.ts`**: Executes camera movements based on parsed commands
- **`src/components/CameraNavigation.tsx`**: UI component with chat interface

## Troubleshooting

### "No API key provided" Warning
- This is normal if you haven't set up an API key
- The extension will use fallback keyword-based parsing
- For better results, add an API key to your `.env` file

### Camera Not Moving
- Check browser console for errors
- Ensure you have buildings or roads in your Forma project
- Verify camera permissions in Forma extension

### LLM API Errors
- Verify your API key is correct
- Check API quota/limits on your provider's dashboard
- Ensure `VITE_LLM_API_TYPE` matches your API key provider

## Security Notes

- API keys are stored in environment variables (never commit `.env` to version control)
- API calls are made directly from the browser (consider using a backend proxy for production)
- No sensitive data is sent to the LLM (only user commands and geometry counts)

