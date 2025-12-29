
import React from 'react';
import { EarliestRetirementResult } from '../types';
import { formatCurrency } from '../utils/formatting';

interface EarlyRetirementDisplayProps {
    result: EarliestRetirementResult;
    currency: string;
    lifeExpectancy: number;
}

const EarlyRetirementDisplay: React.FC<EarlyRetirementDisplayProps> = ({ result, currency, lifeExpectancy }) => {
    if (!result.isFeasible) {
        return (
            <div className="bg-white rounded-xl shadow-md p-6 ring-1 ring-amber-200 space-y-4">
                <div className="text-center">
                    <h3 className="text-xl font-bold text-amber-800">Early Retirement Not Currently Feasible</h3>
                    <p className="text-amber-700 font-semibold bg-amber-100 p-3 rounded-md mt-2">
                       {result.failureReason || `Based on a rigorous simulation, retiring earlier is not feasible. The model shows the corpus would be depleted before age ${lifeExpectancy} under the required market shock and inflation scenarios.`}
                    </p>
                </div>
                <div className="bg-amber-50 p-4 rounded-lg border border-amber-200 text-left">
                    <h4 className="font-semibold text-amber-900 mb-2">Stress Conditions Applied</h4>
                    <p className="text-xs text-amber-700 mb-2">The simulation failed because the plan was not resilient enough to survive the following demanding conditions:</p>
                     <ul className="list-disc list-inside space-y-1 text-sm text-amber-800">
                        {result.adjustedExpenses?.map((exp, i) => <li key={i}>{exp}</li>)}
                    </ul>
                </div>
            </div>
        );
    }

    return (
        <div className="bg-white rounded-xl shadow-md p-6 ring-1 ring-slate-200 space-y-6">
            <div className="text-center">
                <h3 className="text-xl font-bold text-slate-800">Earliest Viable Retirement Age Found!</h3>
                <p className="text-5xl font-bold text-teal-600 my-2">{result.earliestAge}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-center">
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                    <p className="text-sm font-medium text-slate-500">Required Corpus at Retirement</p>
                    <p className="text-2xl font-bold text-slate-700">{formatCurrency(result.requiredCorpus || 0, currency)}</p>
                </div>
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                    <p className="text-sm font-medium text-slate-500">Projected Corpus at Age {lifeExpectancy}</p>
                    <p className="text-2xl font-bold text-slate-700">{formatCurrency(result.finalCorpus || 0, currency)}</p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
                    <h4 className="font-bold text-blue-800 mb-2">AI Recommendation</h4>
                    <p className="text-sm text-blue-700">{result.recommendation}</p>
                </div>
                <div className="bg-green-50 p-4 rounded-lg border border-green-200">
                    <h4 className="font-bold text-green-800 mb-2">Stress Conditions Applied</h4>
                    <p className="text-xs text-green-700 mb-2">This plan is considered robust as it survived the following simulated conditions:</p>
                    <ul className="list-disc list-inside space-y-1 text-sm text-green-700">
                       {result.adjustedExpenses?.map((exp, i) => <li key={i}>{exp}</li>)}
                    </ul>
                </div>
            </div>
            
            <div>
                <h4 className="font-semibold text-slate-700 mb-2 text-center">Corpus Depletion Summary (Under Stress)</h4>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left text-slate-500">
                        <thead className="text-xs text-slate-700 uppercase bg-slate-100">
                            <tr>
                                <th scope="col" className="px-4 py-3">Age</th>
                                <th scope="col" className="px-4 py-3 text-right">Corpus Value</th>
                            </tr>
                        </thead>
                        <tbody>
                            {result.depletionSummary?.map((row, index) => (
                                <tr key={index} className="border-b border-slate-200 bg-white">
                                    <td className="px-4 py-2 font-medium">{row.age}</td>
                                    <td className="px-4 py-2 text-right font-mono font-bold text-slate-800">{formatCurrency(row.corpus, currency)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default EarlyRetirementDisplay;
