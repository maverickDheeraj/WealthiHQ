
import React from 'react';
import { StressTestResult, StressTestYearDetail } from '../types';
import { formatCurrency } from '../utils/formatting';

// Since StressTestDisplay is internal to AdvancedAnalysis or results, usually we need to check usage.
// Assuming this is used somewhere (it was in original file list), let's fix imports.

interface StressTestDisplayProps {
    result: StressTestResult;
    currency: string;
}

const StressTestTable: React.FC<{ data: StressTestYearDetail[]; currency: string }> = ({ data, currency }) => {
    const firstYearRanOut = data.find(d => d.endCorpus <= 0)?.year;

    return (
        <div className="max-h-[500px] overflow-y-auto pr-2 border rounded-lg">
            <table className="w-full text-sm text-left text-slate-500">
                <thead className="text-xs text-slate-700 uppercase bg-slate-100 sticky top-0">
                    <tr>
                        <th scope="col" className="px-4 py-3">Year</th>
                        <th scope="col" className="px-4 py-3">Age</th>
                        <th scope="col" className="px-4 py-3">Remark</th>
                        <th scope="col" className="px-4 py-3 text-right">Start Corpus</th>
                        <th scope="col" className="px-4 py-3 text-right">Expense</th>
                        <th scope="col" className="px-4 py-3 text-right">Growth Rate</th>
                        <th scope="col" className="px-4 py-3 text-right">End Corpus</th>
                    </tr>
                </thead>
                <tbody>
                    {data.map((row) => {
                        const isDepleted = firstYearRanOut && row.year >= firstYearRanOut;
                        const isShockYear = row.remark.includes('Shock');
                        return (
                            <tr key={row.year} className={`border-b border-slate-200 ${isDepleted ? 'bg-red-50 text-red-700' : 'bg-white'} ${isShockYear ? 'bg-amber-50' : ''}`}>
                                <td className="px-4 py-2 font-medium">{row.year}</td>
                                <td className="px-4 py-2">{row.age}</td>
                                <td className={`px-4 py-2 text-xs font-semibold ${isShockYear ? 'text-amber-700' : 'text-slate-400'}`}>{row.remark}</td>
                                <td className="px-4 py-2 text-right font-mono">{formatCurrency(row.startingCorpus, currency)}</td>
                                <td className="px-4 py-2 text-right font-mono text-red-600">{formatCurrency(row.annualExpense, currency)}</td>
                                <td className={`px-4 py-2 text-right font-mono ${row.corpusGrowthRate < 0 ? 'text-red-600' : 'text-green-600'}`}>{row.corpusGrowthRate.toFixed(1)}%</td>
                                <td className={`px-4 py-2 text-right font-mono font-bold ${isDepleted ? 'text-red-800' : 'text-slate-800'}`}>{formatCurrency(row.endCorpus, currency)}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
};

const StressTestDisplay: React.FC<StressTestDisplayProps> = ({ result, currency }) => {
  return (
    <div className="bg-white rounded-xl shadow-md p-6 ring-1 ring-slate-200 mt-8 space-y-6">
      <h3 className="text-xl font-bold text-slate-800">Resilience Test Results</h3>

      <div className={`p-4 rounded-lg text-center ${result.corpusEndAgeUnderStress < 85 ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>
         <p className="font-semibold">{result.corpusEndAgeUnderStress < 85 ? 'Conclusion: Vulnerable' : 'Conclusion: Resilient'}</p>
         <p className="text-sm">{`Under stress, your corpus is projected to last until age ${result.corpusEndAgeUnderStress}.`}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
          <h4 className="font-bold text-blue-800 mb-2">AI Risk Summary</h4>
          <p className="text-sm text-blue-700">{result.summary}</p>
        </div>

        <div className="bg-green-50 p-4 rounded-lg border border-green-200">
          <h4 className="font-bold text-green-800 mb-2">AI Recommendations</h4>
          <ul className="list-disc list-inside space-y-1 text-sm text-green-700">
            {result.recommendations.map((rec, i) => <li key={i}>{rec}</li>)}
          </ul>
        </div>
      </div>
      
      <div>
        <h4 className="font-semibold text-slate-700 mb-2">Year-by-Year Breakdown Under Stress</h4>
        <StressTestTable data={result.details} currency={currency} />
      </div>
    </div>
  );
};

export default StressTestDisplay;
