
import React from 'react';
import { CalculationResult, FinancialParams, GoalAnalysis } from '../types';
import CorpusChart from './CorpusChart';
import DepletionTable from './DepletionTable';
import { formatCurrency } from '../utils/formatting';
import AdvancedAnalysis from './AdvancedAnalysis';

interface ResultsDisplayProps {
  result: CalculationResult;
  params: FinancialParams;
}

const ResultCard: React.FC<{ title: string; value: string; subtext?: string; isPrimary?: boolean; breakdown?: { label: string; amount: string; color: string }[] }> = ({ title, value, subtext, isPrimary, breakdown }) => (
  <div className={`p-6 rounded-xl ${isPrimary ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-800'}`}>
    <p className={`text-sm font-medium ${isPrimary ? 'text-blue-200' : 'text-slate-500'}`}>{title}</p>
    <p className={`text-3xl lg:text-4xl font-bold ${isPrimary ? 'text-white' : 'text-blue-600'}`}>{value}</p>
    {subtext && <p className={`text-xs mt-1 ${isPrimary ? 'text-blue-100' : 'text-slate-400'}`}>{subtext}</p>}
    
    {breakdown && (
        <div className="mt-4 pt-4 border-t border-slate-200">
            <p className="text-xs font-semibold text-slate-500 mb-2">Contribution Breakdown:</p>
            <div className="space-y-1">
                {breakdown.map((item, idx) => (
                    <div key={idx} className="flex justify-between text-xs">
                        <span className="text-slate-500 flex items-center">
                            <span className={`w-2 h-2 rounded-full mr-2 ${item.color}`}></span>
                            {item.label}
                        </span>
                        <span className="font-mono font-medium text-slate-700">{item.amount}</span>
                    </div>
                ))}
            </div>
        </div>
    )}
  </div>
);

const PlanHealthAnalysis: React.FC<{ result: CalculationResult, params: FinancialParams }> = ({ result, params }) => {
    const savingsGap = result.requiredMonthlySavings - params.currentMonthlySavings;

    if (savingsGap <= 0) {
        return (
            <div className="p-4 rounded-lg bg-green-100 text-green-800">
                <p className="font-bold">🎉 On Track!</p>
                <p className="text-sm">Your current monthly savings of {formatCurrency(params.currentMonthlySavings, params.currency)} meet or exceed the required amount. Keep up the great work!</p>
            </div>
        );
    }

    return (
        <div className="p-4 rounded-lg bg-amber-100 text-amber-800">
            <p className="font-bold">⚠️ Gap Analysis</p>
            <p className="text-sm">
                Your current savings of <strong>{formatCurrency(params.currentMonthlySavings, params.currency)}/mo</strong> are below the required <strong>{formatCurrency(result.requiredMonthlySavings, params.currency)}/mo</strong>.
                There is a shortfall of <strong>{formatCurrency(savingsGap, params.currency)}/mo</strong>.
            </p>
            <p className="text-sm mt-2">
                <strong>Impact:</strong> At your current savings rate, your corpus is projected to be depleted by age <strong>{result.corpusEndAge}</strong>. See the "Current Trajectory" chart below.
            </p>
        </div>
    );
};

const GoalAnalysisCard: React.FC<{ goals: GoalAnalysis[], currency: string }> = ({ goals, currency }) => {
    if (!goals || goals.length === 0) return null;

    return (
        <div className="bg-white rounded-xl shadow-md p-6 ring-1 ring-slate-200 mt-6">
            <h3 className="text-xl font-bold text-slate-800 mb-4">Life Goals Feasibility Report</h3>
            <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                    <thead className="text-xs text-slate-700 uppercase bg-slate-50 border-b">
                        <tr>
                            <th className="px-4 py-3">Goal Name</th>
                            <th className="px-4 py-3">Age</th>
                            <th className="px-4 py-3 text-right">Estimated Cost (FV)</th>
                            <th className="px-4 py-3 text-center">Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {goals.map((goal) => (
                            <tr key={goal.eventId} className="border-b last:border-0 hover:bg-slate-50">
                                <td className="px-4 py-3 font-medium text-slate-900">{goal.name}</td>
                                <td className="px-4 py-3 text-slate-500">{goal.age}</td>
                                <td className="px-4 py-3 text-right font-mono text-slate-700">{formatCurrency(goal.costAtEvent, currency)}</td>
                                <td className="px-4 py-3 text-center">
                                    {goal.isFunded ? (
                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                            ✅ Fully Funded
                                        </span>
                                    ) : (
                                        <div className="flex flex-col items-center">
                                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                                                ⚠️ Shortfall
                                            </span>
                                            <span className="text-[10px] text-red-600 mt-1 font-semibold">
                                                Gap: {formatCurrency(goal.shortfall, currency)}
                                            </span>
                                        </div>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <p className="text-xs text-slate-500 mt-3 italic bg-slate-50 p-2 rounded border border-slate-200">
                *Status checks if your <strong>Current Monthly Savings</strong> (accumulated over time) covers this cost. It does NOT account for your Living Expenses entered above, as 'Savings' is assumed to be your net surplus.
            </p>
        </div>
    );
}


const ResultsDisplay: React.FC<ResultsDisplayProps> = ({ result, params }) => {
  return (
    <div className="w-full space-y-8 mt-8">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-6">
        <ResultCard
          title="Required Monthly Savings"
          value={formatCurrency(result.requiredMonthlySavings, params.currency)}
          subtext={`to ensure your corpus lasts until age ${params.lifeExpectancy}`}
          isPrimary
        />
        <ResultCard
          title="Target Corpus at Retirement"
          value={formatCurrency(result.targetCorpusAtRetirement, params.currency)}
          subtext={`at age ${params.retirementAge}`}
          breakdown={[
              { label: 'Existing Assets (Growth)', amount: formatCurrency(result.wealthBreakdown.existingAssetsContribution, params.currency), color: 'bg-green-500' },
              { label: 'New Savings Needed', amount: formatCurrency(result.wealthBreakdown.newSavingsContribution, params.currency), color: 'bg-blue-500' }
          ]}
        />
      </div>

      <PlanHealthAnalysis result={result} params={params} />

      <GoalAnalysisCard goals={result.goalAnalysis} currency={params.currency} />

      {/* Comparison Grid */}
      <div>
        <h3 className="text-2xl font-bold text-slate-800 mb-4">The Financial Outlook</h3>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
            
            {/* Chart 1: Current Reality */}
            <div className="space-y-2">
                <div className="flex items-center space-x-2 mb-2">
                     <span className="w-3 h-3 rounded-full bg-orange-500"></span>
                     <h4 className="text-lg font-bold text-slate-700">Current Trajectory (Reality Check)</h4>
                </div>
                <p className="text-xs text-slate-500 mb-2">Based on your <strong>actual</strong> savings. If this line goes below zero (red), it indicates debt/bankruptcy.</p>
                <CorpusChart 
                    idealData={result.corpusGrowthProjection} 
                    currentData={result.currentPathProjection}
                    retirementAge={params.retirementAge} 
                    currency={params.currency}
                    variant="current" 
                />
            </div>

            {/* Chart 2: Ideal Plan */}
            <div className="space-y-2">
                 <div className="flex items-center space-x-2 mb-2">
                     <span className="w-3 h-3 rounded-full bg-blue-600"></span>
                     <h4 className="text-lg font-bold text-slate-700">Recommended Plan (Target)</h4>
                </div>
                <p className="text-xs text-slate-500 mb-2">The path if you save the <strong>required</strong> amount. This ensures you stay wealthy until age {params.lifeExpectancy}.</p>
                <CorpusChart 
                    idealData={result.corpusGrowthProjection} 
                    currentData={result.currentPathProjection}
                    retirementAge={params.retirementAge} 
                    currency={params.currency}
                    variant="ideal" 
                />
            </div>
        </div>
      </div>

      <div className="space-y-4">
        <DepletionTable data={result.depletionDetails} currency={params.currency} />
      </div>
      
      <div className="border-t-2 border-dashed pt-8">
        <AdvancedAnalysis params={params} requiredMonthlySavings={result.requiredMonthlySavings} />
      </div>

    </div>
  );
};

export default ResultsDisplay;
