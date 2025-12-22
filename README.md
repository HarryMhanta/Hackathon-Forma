# Sun Analysis - MCP-like Prompt-Based Feature

This module implements a Model Context Protocol (MCP)-like feature for sun analysis using the Autodesk Forma Embedded View SDK. It provides a natural language interface for controlling sun position and running sun analyses.

## Features

- **Natural Language Processing**: Parse natural language commands to control sun position
- **Sun Position Control**: Set and get sun position using `Forma.sun` API
- **Sun Analysis**: Run sun analysis operations (placeholder for actual analysis API integration)
- **Interactive UI**: User-friendly prompt-based interface

## Components

### 1. `promptParser.ts`
Parses natural language prompts into structured commands. Supports:
- Date parsing (ISO format, month names, relative dates)
- Time parsing (12/24 hour format)
- Analysis type detection
- Parameter extraction

**Example Commands:**
- "Set sun to June 21, 2024 at 2pm"
- "Get current sun position"
- "Run sun hours analysis"
- "Set sun to today at noon"

### 2. `sunAnalysisService.ts`
Service layer that interacts with the Forma SDK:
- `getCurrentSunDate()`: Gets current sun position
- `setSunDate(date)`: Sets sun position to a specific date
- `runSunAnalysis(type, params)`: Runs sun analysis (placeholder implementation)

### 3. `SunAnalysisPrompt.tsx`
React/Preact component providing the UI:
- Text input for natural language commands
- Command history
- Example commands
- Result display (success/error)

## Usage

The component is integrated into the main App. Users can:

1. Enter natural language commands in the prompt input
2. Click "Execute" or press Enter
3. View results and command history

## API Integration Notes

The `runSunAnalysis` method currently uses a placeholder implementation. To integrate with the actual Forma analysis API:

1. Check the `Forma.analysis` API documentation
2. Update the `executeAnalysis` method in `sunAnalysisService.ts`
3. Use the appropriate analysis methods (e.g., `Forma.analysis.runSunAnalysis()`)

## Supported Command Patterns

### Get Sun Position
- "get current sun position"
- "show sun position"
- "what is the sun position"

### Set Sun Date/Time
- "set sun to June 21, 2024 at 2pm"
- "change sun to 2024-06-21 14:00"
- "set sun to today at noon"
- "move sun to tomorrow"

### Run Analysis
- "run sun hours analysis"
- "perform shadow analysis"
- "execute solar analysis"

## Future Enhancements

- Integration with actual `Forma.analysis` API
- Support for date ranges in analysis
- Time range support for analysis
- Visualization of analysis results
- Export analysis results

