
import React from 'react';
import { SimpleEarliestRetirementResult } from '../types';
import { formatCurrency } from '../utils/formatting';

interface SimpleEarlyRetirementDisplayProps {
    result: SimpleEarliestRetirementResult;
    currency: string;
    lifeExpectancy: number;
}

const SimpleEarlyRetirementDisplay: React.FC<SimpleEarlyRetirementDisplayProps> = ({ result, currency, lifeExpectancy }) => {
    if (!result.isFeasible) {
        return (
            <div className="bg-white rounded-xl shadow-md p-6 ring-1 ring-slate-200 space-y-4">
                <div className="text-center">
                    <h3 className="text-xl font-bold text-slate-800">Early Retirement Not Feasible</h3>
                    <p className="text-slate-600 bg-slate-100 p-3 rounded-md mt-2">
                       Based on your current savings rate and market assumptions, your corpus is projected to be depleted before age {lifeExpectancy} if you retire earlier than your planned age.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="bg-white rounded-xl shadow-md p-6 ring-1 ring-slate-200 space-y-6">
            <div className="text-center">
                <h3 className="text-xl font-bold text-slate-800">Earliest Viable Retirement Age (Simple Projection)</h3>
                <p className="text-5xl font-bold text-sky-600 my-2">{result.earliestAge}</p>
                <p className="text-sm text-slate-500">This is the earliest you can retire based on your current plan, assuming no major market shocks.</p>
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
            
            <div>
                <h4 className="font-semibold text-slate-700 mb-2 text-center">Corpus Depletion Summary</h4>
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

export default SimpleEarlyRetirementDisplay;
