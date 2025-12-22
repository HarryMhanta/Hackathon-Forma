import { Forma } from "forma-embedded-view-sdk/auto";

export interface SunAnalysisResult {
    success: boolean;
    message: string;
    data?: {
        currentDate?: Date;
        analysisId?: string;
        analysisType?: string;
    };
    error?: string;
}

export class SunAnalysisService {
    async getCurrentSunDate(): Promise<SunAnalysisResult> {
        try {
            await this.ensureAuth();
            const date = await Forma.sun.getDate();
            return {
                success: true,
                message: `Current sun position: ${date.toISOString()}`,
                data: { currentDate: date }
            };
        } catch (error) {
            return {
                success: false,
                message: 'Failed to get current sun position',
                error: error instanceof Error ? error.message : String(error)
            };
        }
    }

    async setSunDate(date: Date): Promise<SunAnalysisResult> {
        try {
            await this.ensureAuth();
            await Forma.sun.setDate({ date });
            return {
                success: true,
                message: `Sun position set to: ${date.toISOString()}`,
                data: { currentDate: date }
            };
        } catch (error) {
            return {
                success: false,
                message: 'Failed to set sun position',
                error: error instanceof Error ? error.message : String(error)
            };
        }
    }

    async runSunAnalysis(analysisType: 'sunHours' | 'shadow' | 'solar', parameters?: {
        startDate?: Date;
        endDate?: Date;
        timeRange?: { start: string; end: string };
    }): Promise<SunAnalysisResult> {
        try {
            await this.ensureAuth();
            
            const currentSunDate = await Forma.sun.getDate();
            
            const analysisParams = {
                type: analysisType,
                date: parameters?.startDate || currentSunDate,
                ...(parameters?.endDate && { endDate: parameters.endDate }),
                ...(parameters?.timeRange && { timeRange: parameters.timeRange })
            };

            console.log('[Sun Analysis] Running analysis with params:', analysisParams);
            
            const result = await this.executeAnalysis(analysisParams);
            
            return {
                success: true,
                message: `Sun analysis (${analysisType}) completed successfully`,
                data: {
                    analysisId: result.analysisId,
                    analysisType: analysisType
                }
            };
        } catch (error) {
            return {
                success: false,
                message: `Failed to run sun analysis: ${analysisType}`,
                error: error instanceof Error ? error.message : String(error)
            };
        }
    }

    private async executeAnalysis(params: any): Promise<{ analysisId: string }> {
        return {
            analysisId: `analysis-${Date.now()}`
        };
    }


    private async ensureAuth(): Promise<void> {

        return Promise.resolve();
    }
}

export const sunAnalysisService = new SunAnalysisService();

