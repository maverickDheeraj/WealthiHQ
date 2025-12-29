
import { GoogleGenAI } from "@google/genai";
import { FinancialParams, MonteCarloResult, OptimizationResult, SimulationAnalysis, EarliestRetirementResult, CalculationResult, ChatMessage } from '../types';
import { formatCurrency, CURRENCIES, CurrencyCode } from '../utils/formatting';

const stringifyFinancialData = (params: FinancialParams, result: CalculationResult | null): string => {
    const currencyConfig = CURRENCIES[params.currency as CurrencyCode] || CURRENCIES.INR;
    const expensesList = params.expenses.map(e => `- ${e.name}: ${formatCurrency(e.amount, params.currency)} (${e.type})`).join('\n');
    const loansList = params.loans.length > 0 ? params.loans.map(l => `- ${l.name}: EMI ${formatCurrency(l.emi, params.currency)} until age ${l.endAge}`).join('\n') : '- No active loans.';
    
    // Detailed Goal Analysis string for AI
    let goalsStatus = "No calculation run yet.";
    if (result && result.goalAnalysis) {
        goalsStatus = result.goalAnalysis.map(g => 
            `- ${g.name} at age ${g.age}: Cost ${formatCurrency(g.costAtEvent, params.currency)}. Status: ${g.isFunded ? "✅ Fully Funded" : `⚠️ At Risk (Shortfall: ${formatCurrency(g.shortfall, params.currency)}). Suggest checking loan options.`}`
        ).join('\n');
    } else {
        goalsStatus = params.lifeEvents.map(e => `- ${e.name}: ${formatCurrency(e.amount, params.currency)} at age ${e.age}`).join('\n');
    }
    
    let resultSummary = "No calculation has been run yet.";
    if (result) {
        resultSummary = `
- Required Monthly Savings: ${formatCurrency(result.requiredMonthlySavings, params.currency)}
- Target Corpus at Retirement: ${formatCurrency(result.targetCorpusAtRetirement, params.currency)}
- Projected Corpus End Age (with current savings): ${result.corpusEndAge}
- Savings Gap: Your current savings are ${formatCurrency(params.currentMonthlySavings, params.currency)}, which is ${params.currentMonthlySavings >= result.requiredMonthlySavings ? 'sufficient' : `a shortfall of ${formatCurrency(result.requiredMonthlySavings - params.currentMonthlySavings, params.currency)}`}.
        `;
    }

    return `
## User's Financial Profile:
- Currency: ${currencyConfig.name} (${params.currency})
- Current Age: ${params.currentAge}
- Planned Retirement Age: ${params.retirementAge}
- Life Expectancy (End of Plan): ${params.lifeExpectancy}
- Current Corpus: ${formatCurrency(params.currentCorpus, params.currency)}
- Current Monthly Savings: ${formatCurrency(params.currentMonthlySavings, params.currency)}
- Asset Allocation: ${params.equityAllocation}% Equity / ${100 - params.equityAllocation}% Debt
- Equity Return Assumption: ${params.equityReturn}%
- Debt Return Assumption: ${params.debtReturn}%
- General Inflation Assumption: ${params.generalInflationRate}%

## Active Loans:
${loansList}

## Expenses:
${expensesList}

## Life Goals & Feasibility Status:
${goalsStatus}

## Latest Calculation Summary:
${resultSummary}
    `;
};


export const getChatbotResponse = async (
    params: FinancialParams,
    result: CalculationResult | null,
    history: ChatMessage[],
    newMessage: string
): Promise<string> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const financialContext = stringifyFinancialData(params, result);

    const conversationHistory = history.map(msg => `${msg.role}: ${msg.content}`).join('\n');

    const prompt = `
        You are an advanced financial planning chatbot for the ${params.currency} market, acting as a hyper-personalized coach. 
        Your goal is to assist users with comprehensive financial planning by leveraging their provided data.
        Provide accurate, actionable answers. Your tone should be encouraging and helpful.
        If vital information is missing for a calculation, ask for it. 
        Use markdown for formatting (e.g., **bold** for emphasis, lists with * or -).
        
        IMPORTANT: All monetary values must be formatted in ${params.currency} (e.g., ${CURRENCIES[params.currency as CurrencyCode]?.symbol}10,000).

        Here is the user's complete financial data and the latest calculation summary:
        ${financialContext}

        Below is the conversation history so far:
        ${conversationHistory}

        User's New Question:
        user: ${newMessage}

        Your Task:
        Based on all the information above (financial data, calculation results, and conversation history), provide a helpful and accurate response to the user's new question. Address the user directly.
    `;

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-3-pro-preview',
            contents: prompt,
        });
        return response.text.trim();
    } catch (error) {
        console.error("Error calling Gemini API for chatbot:", error);
        return "I'm sorry, I encountered an issue while processing your request. Please try again in a moment.";
    }
}


export const getSimulationAnalysis = async (
    params: FinancialParams,
    monteCarloResult: MonteCarloResult,
    optimizationResult: OptimizationResult | null
): Promise<SimulationAnalysis> => {
    
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

    let optimizationText = "Asset allocation optimization was not run.";
    if (optimizationResult) {
        optimizationText = `An asset allocation optimization analysis found that a mix of ${optimizationResult.optimalAllocation}% Equity / ${100 - optimizationResult.optimalAllocation}% Debt yields the highest success probability of ${optimizationResult.maxProbability.toFixed(0)}%. Your current allocation is ${params.equityAllocation}% Equity.`;
    }

    const prompt = `
        Analyze the following retirement plan Monte Carlo simulation results.

        User's Financial Profile:
        - Currency: ${params.currency}
        - Current Age: ${params.currentAge}
        - Planned Retirement Age: ${params.retirementAge}
        - Life Expectancy: ${params.lifeExpectancy}
        - Current Asset Allocation: ${params.equityAllocation}% Equity / ${100 - params.equityAllocation}% Debt.

        Monte Carlo Simulation Results (200 scenarios):
        - Probability of Success (corpus not depleted by age ${params.lifeExpectancy}): ${monteCarloResult.successProbability.toFixed(0)}%
        - Median Outcome (50th percentile corpus at age ${params.lifeExpectancy}): ${formatCurrency(monteCarloResult.percentiles[50], params.currency)}
        - Pessimistic Outcome (10th percentile corpus at age ${params.lifeExpectancy}): ${formatCurrency(monteCarloResult.percentiles[10], params.currency)}
        - Optimistic Outcome (90th percentile corpus at age ${params.lifeExpectancy}): ${formatCurrency(monteCarloResult.percentiles[90], params.currency)}

        Optimization Analysis:
        - ${optimizationText}

        Task:
        Provide a concise risk summary and a list of actionable recommendations based on all the provided data.
        - The summary should interpret the probability of success in a friendly and encouraging tone. A probability > 85% is strong, 70-85% is acceptable, and < 70% indicates significant risk.
        - The recommendations must be actionable and tailored. If the success rate is low, suggest specific actions. If the pessimistic outcome is negative, highlight the risk of debt. If their current allocation is far from optimal, strongly recommend rebalancing.

        Format the output as a valid JSON object with two keys: "summary" (a string) and "recommendations" (an array of strings).
    `;

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-3-pro-preview',
            contents: prompt,
            config: {
                responseMimeType: 'application/json',
            }
        });

        const text = response.text.trim();
        const parsed = JSON.parse(text);
        
        return {
            summary: parsed.summary || "Could not generate summary.",
            recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : ["Could not generate recommendations."]
        };
    } catch (error) {
        console.error("Error calling Gemini API:", error);
        return {
            summary: "An error occurred while analyzing the simulation results. Your plan's resilience could not be determined.",
            recommendations: ["Please check your setup and try again. Standard recommendations include building an emergency fund, diversifying investments, and ensuring adequate insurance coverage."]
        };
    }
};

export const getEarlyRetirementAnalysis = async (
    result: EarliestRetirementResult,
    currency: string
): Promise<string> => {
    if (!result.isFeasible) {
        return "Based on the stress-tested simulation, early retirement does not appear feasible with the current savings and market assumptions. The corpus is depleted before the target end age under the required stress conditions. Consider increasing savings or revisiting retirement age goals.";
    }

    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

    const prompt = `
        A user ran an analysis to find their earliest possible retirement age. The analysis found a viable age by running a simulation that included market shocks and periods of high inflation.

        Analysis Results:
        - Earliest Possible Retirement Age: ${result.earliestAge}
        - Corpus required at this age: ${formatCurrency(result.requiredCorpus || 0, currency)}
        - This plan was stress-tested and found to be sustainable.
        - The final corpus left was ${formatCurrency(result.finalCorpus || 0, currency)}, which is less than 5% of the starting corpus, indicating an optimized plan.
        - The plan included additional, temporary child-related expenses.

        Task:
        Write a single paragraph recommendation for the user. Congratulate them on the feasibility. Briefly state that the plan is robust as it survived stress testing. Advise them to be mindful of the higher expenses in the initial years of retirement. Keep it concise and encouraging.
    `;

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-3-pro-preview',
            contents: prompt,
        });
        return response.text.trim();
    } catch (error) {
        console.error("Error calling Gemini API for early retirement:", error);
        return "Could not generate a recommendation. However, the simulation shows that retiring at age ${result.earliestAge} is numerically feasible and sustainable under stress.";
    }
};
