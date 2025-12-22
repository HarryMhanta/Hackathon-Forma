/**
 * Prompt parser for natural language sun analysis commands
 * Supports MCP-like prompt-based interaction
 */

export interface ParsedSunCommand {
    action: 'setDate' | 'getDate' | 'runAnalysis' | 'getCurrentSun';
    date?: Date;
    time?: string;
    analysisType?: 'sunHours' | 'shadow' | 'solar';
    parameters?: {
        startDate?: Date;
        endDate?: Date;
        timeRange?: { start: string; end: string };
    };
}

/**
 * Parses natural language prompts into structured sun analysis commands
 */
export function parseSunPrompt(prompt: string): ParsedSunCommand | null {
    const lowerPrompt = prompt.toLowerCase().trim();

    // Get current sun position
    if (lowerPrompt.match(/get|show|current|what.*sun|sun.*position/i)) {
        return { action: 'getCurrentSun' };
    }

    // Set sun date/time
    const dateMatch = lowerPrompt.match(/(?:set|change|update|move).*sun.*(?:to|at|on)?\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2})/i);
    const timeMatch = lowerPrompt.match(/(\d{1,2}):?(\d{2})?\s*(am|pm)?/i);
    const monthDayMatch = lowerPrompt.match(/(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})/i);
    const relativeMatch = lowerPrompt.match(/(today|tomorrow|yesterday|now|noon|midday|midnight|sunrise|sunset)/i);

    if (dateMatch || timeMatch || monthDayMatch || relativeMatch) {
        const date = parseDateFromPrompt(lowerPrompt);
        return { action: 'setDate', date };
    }

    // Run sun analysis
    if (lowerPrompt.match(/run|perform|execute|start|analyze|analysis/i)) {
        const analysisType = detectAnalysisType(lowerPrompt);
        const parameters = extractAnalysisParameters(lowerPrompt);
        return { action: 'runAnalysis', analysisType, parameters };
    }

    // Default: try to set date if any date-like pattern found
    const anyDateMatch = lowerPrompt.match(/\d{4}[-/]\d{1,2}[-/]\d{1,2}/);
    if (anyDateMatch) {
        const date = parseDateFromPrompt(lowerPrompt);
        if (date) {
            return { action: 'setDate', date };
        }
    }

    return null;
}

/**
 * Parses date from natural language prompt
 */
function parseDateFromPrompt(prompt: string): Date | undefined {
    const now = new Date();
    
    // ISO date format: YYYY-MM-DD or YYYY/MM/DD
    const isoMatch = prompt.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
        const [, year, month, day] = isoMatch;
        const date = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
        // Extract time if present
        const timeMatch = prompt.match(/(\d{1,2}):?(\d{2})?\s*(am|pm)?/i);
        if (timeMatch) {
            let hours = parseInt(timeMatch[1]);
            const minutes = timeMatch[2] ? parseInt(timeMatch[2]) : 0;
            const period = timeMatch[3]?.toLowerCase();
            
            if (period === 'pm' && hours !== 12) hours += 12;
            if (period === 'am' && hours === 12) hours = 0;
            
            date.setHours(hours, minutes, 0, 0);
        } else {
            date.setHours(12, 0, 0, 0); // Default to noon
        }
        return date;
    }

    // Month name format: "June 21" or "June 21, 2024"
    const monthNames = ['january', 'february', 'march', 'april', 'may', 'june',
        'july', 'august', 'september', 'october', 'november', 'december'];
    const monthMatch = prompt.match(/(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:,\s*(\d{4}))?/i);
    if (monthMatch) {
        const monthName = monthMatch[1].toLowerCase();
        const monthIndex = monthNames.indexOf(monthName);
        const day = parseInt(monthMatch[2]);
        const year = monthMatch[3] ? parseInt(monthMatch[3]) : now.getFullYear();
        
        const date = new Date(year, monthIndex, day);
        const timeMatch = prompt.match(/(\d{1,2}):?(\d{2})?\s*(am|pm)?/i);
        if (timeMatch) {
            let hours = parseInt(timeMatch[1]);
            const minutes = timeMatch[2] ? parseInt(timeMatch[2]) : 0;
            const period = timeMatch[3]?.toLowerCase();
            
            if (period === 'pm' && hours !== 12) hours += 12;
            if (period === 'am' && hours === 12) hours = 0;
            
            date.setHours(hours, minutes, 0, 0);
        } else {
            date.setHours(12, 0, 0, 0);
        }
        return date;
    }

    // Relative dates
    if (prompt.includes('today')) {
        const date = new Date(now);
        const timeMatch = prompt.match(/(\d{1,2}):?(\d{2})?\s*(am|pm)?/i);
        if (timeMatch) {
            let hours = parseInt(timeMatch[1]);
            const minutes = timeMatch[2] ? parseInt(timeMatch[2]) : 0;
            const period = timeMatch[3]?.toLowerCase();
            
            if (period === 'pm' && hours !== 12) hours += 12;
            if (period === 'am' && hours === 12) hours = 0;
            
            date.setHours(hours, minutes, 0, 0);
        }
        return date;
    }
    
    if (prompt.includes('tomorrow')) {
        const date = new Date(now);
        date.setDate(date.getDate() + 1);
        return date;
    }
    
    if (prompt.includes('yesterday')) {
        const date = new Date(now);
        date.setDate(date.getDate() - 1);
        return date;
    }

    // Time keywords
    if (prompt.includes('noon') || prompt.includes('midday')) {
        const date = new Date(now);
        date.setHours(12, 0, 0, 0);
        return date;
    }
    
    if (prompt.includes('midnight')) {
        const date = new Date(now);
        date.setHours(0, 0, 0, 0);
        return date;
    }

    return undefined;
}

/**
 * Detects the type of analysis from prompt
 */
function detectAnalysisType(prompt: string): 'sunHours' | 'shadow' | 'solar' {
    if (prompt.includes('sun hour') || prompt.includes('sunhour')) {
        return 'sunHours';
    }
    if (prompt.includes('shadow')) {
        return 'shadow';
    }
    if (prompt.includes('solar')) {
        return 'solar';
    }
    // Default to sun hours
    return 'sunHours';
}

/**
 * Extracts analysis parameters from prompt
 */
function extractAnalysisParameters(prompt: string): ParsedSunCommand['parameters'] {
    const parameters: ParsedSunCommand['parameters'] = {};
    
    // Extract date range
    const dateRangeMatch = prompt.match(/(?:from|between)\s+(\d{4}[-/]\d{1,2}[-/]\d{1,2})\s+(?:to|and)\s+(\d{4}[-/]\d{1,2}[-/]\d{1,2})/i);
    if (dateRangeMatch) {
        parameters.startDate = new Date(dateRangeMatch[1]);
        parameters.endDate = new Date(dateRangeMatch[2]);
    }

    // Extract time range
    const timeRangeMatch = prompt.match(/(?:from|between)\s+(\d{1,2}):?(\d{2})?\s*(am|pm)?\s+(?:to|and)\s+(\d{1,2}):?(\d{2})?\s*(am|pm)?/i);
    if (timeRangeMatch) {
        let startHours = parseInt(timeRangeMatch[1]);
        const startMinutes = timeRangeMatch[2] ? parseInt(timeRangeMatch[2]) : 0;
        const startPeriod = timeRangeMatch[3]?.toLowerCase();
        
        let endHours = parseInt(timeRangeMatch[4]);
        const endMinutes = timeRangeMatch[5] ? parseInt(timeRangeMatch[5]) : 0;
        const endPeriod = timeRangeMatch[6]?.toLowerCase();
        
        if (startPeriod === 'pm' && startHours !== 12) startHours += 12;
        if (startPeriod === 'am' && startHours === 12) startHours = 0;
        if (endPeriod === 'pm' && endHours !== 12) endHours += 12;
        if (endPeriod === 'am' && endHours === 12) endHours = 0;
        
        parameters.timeRange = {
            start: `${startHours.toString().padStart(2, '0')}:${startMinutes.toString().padStart(2, '0')}`,
            end: `${endHours.toString().padStart(2, '0')}:${endMinutes.toString().padStart(2, '0')}`
        };
    }

    return Object.keys(parameters).length > 0 ? parameters : undefined;
}

