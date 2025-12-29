
export interface Expense {
  id: string;
  name: string;
  amount: number;
  inflation: number;
  type: 'monthly' | 'yearly';
}

export interface LifeEvent {
  id:string;
  name: string;
  amount: number;
  age: number;
  inflation: number;
}

// Renamed and expanded to include ID/Name for list management
export interface Loan {
  id: string;
  name: string;
  emi: number;
  endAge: number;
}

export interface FinancialParams {
  currency: string;
  currentAge: number;
  retirementAge: number;
  lifeExpectancy: number; 
  currentCorpus: number;
  currentMonthlySavings: number;
  
  equityAllocation: number; // %
  equityReturn: number; // %
  equityStdDev: number; // %
  debtReturn: number; // %
  debtStdDev: number; // %

  generalInflationRate: number;
  expenses: Expense[];
  lifeEvents: LifeEvent[];
  loans: Loan[]; // Changed from optional single object to array
}

export interface DepletionDetail {
  year: number;
  age: number;
  startingCorpus: number;
  contribution: number; // Annual savings added
  annualExpense: number; // Withdrawals (Living expenses or Life Events)
  corpusGrowth: number;
  endCorpus: number;
}

export interface GoalAnalysis {
    eventId: string;
    name: string;
    age: number;
    costAtEvent: number;
    projectedCorpusAtEvent: number;
    isFunded: boolean;
    shortfall: number;
}

export interface WealthBreakdown {
    existingAssetsContribution: number;
    newSavingsContribution: number;
    totalTarget: number;
}

export interface CalculationResult {
  targetCorpusAtRetirement: number;
  requiredMonthlySavings: number;
  corpusLongevityYears: number;
  corpusEndAge: number;
  corpusGrowthProjection: { year: number; age: number; corpus: number }[]; // The "Ideal" path
  currentPathProjection: { year: number; age: number; corpus: number }[]; // The "Actual" path
  depletionDetails: DepletionDetail[];
  goalAnalysis: GoalAnalysis[];
  wealthBreakdown: WealthBreakdown;
}

export interface MonteCarloResult {
  successProbability: number;
  finalCorpusValues: number[];
  percentiles: { [key: number]: number };
}

export interface OptimizationResult {
  optimalAllocation: number;
  maxProbability: number;
  results: { allocation: number; probability: number }[];
}

export interface StressTestYearDetail {
  year: number;
  age: number;
  remark: string;
  startingCorpus: number;
  annualExpense: number;
  corpusGrowthRate: number;
  endCorpus: number;
}

export interface StressTestResult {
  corpusEndAgeUnderStress: number;
  summary: string;
  recommendations: string[];
  details: StressTestYearDetail[];
}

export interface SimulationAnalysis {
    summary: string;
    recommendations: string[];
}

export interface EarliestRetirementResult {
    isFeasible: boolean;
    earliestAge?: number;
    requiredCorpus?: number;
    finalCorpus?: number;
    depletionSummary?: { age: number; corpus: number }[];
    recommendation?: string;
    adjustedExpenses?: string[];
    failureReason?: string;
}

export interface SimpleEarliestRetirementResult {
    isFeasible: boolean;
    earliestAge?: number;
    requiredCorpus?: number;
    finalCorpus?: number;
    depletionSummary?: { age: number; corpus: number }[];
}

export interface ChatMessage {
  role: 'user' | 'model';
  content: string;
}
