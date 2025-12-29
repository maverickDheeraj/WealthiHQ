
import React from 'react';
import { DepletionDetail } from '../types';
import { formatCurrency } from '../utils/formatting';

interface DepletionTableProps {
  data: DepletionDetail[];
  currency: string;
}

const DepletionTable: React.FC<DepletionTableProps> = ({ data, currency }) => {
  if (!data || data.length === 0) {
    return null;
  }

  const firstYearRanOut = data.find(d => d.endCorpus <= 0)?.year;

  return (
    <div className="bg-white rounded-xl shadow-md p-6 ring-1 ring-slate-200">
      <h3 className="text-xl font-bold text-slate-800 mb-4">Complete Corpus Timeline (Recommended Plan)</h3>
      <div className="max-h-[500px] overflow-y-auto pr-2 border rounded-lg border-slate-100">
        <table className="w-full text-sm text-left text-slate-500">
          <thead className="text-xs text-slate-700 uppercase bg-slate-100 sticky top-0 z-10 shadow-sm">
            <tr>
              <th scope="col" className="px-4 py-3 bg-slate-100">Year</th>
              <th scope="col" className="px-4 py-3 bg-slate-100">Age</th>
              <th scope="col" className="px-4 py-3 text-right bg-slate-100">Start Corpus</th>
              <th scope="col" className="px-4 py-3 text-right bg-slate-100">Yearly Savings*</th>
              <th scope="col" className="px-4 py-3 text-right bg-slate-100">Withdrawals**</th>
              <th scope="col" className="px-4 py-3 text-right bg-slate-100">Growth</th>
              <th scope="col" className="px-4 py-3 text-right bg-slate-100">End Corpus</th>
            </tr>
          </thead>
          <tbody>
            {data.map((row, index) => {
                const isDepleted = firstYearRanOut && row.year >= firstYearRanOut;
                
                const isAccumulation = row.contribution > 0;
                const prevRow = data[index - 1];
                const isRetirementStart = prevRow && prevRow.contribution > 0 && row.contribution === 0;

                return (
                  <React.Fragment key={index}>
                      {isRetirementStart && (
                          <tr className="bg-blue-50 border-y-2 border-blue-100">
                              <td colSpan={7} className="px-4 py-2 text-center text-blue-800 font-bold text-xs uppercase tracking-wider">
                                  🎉 Retirement Phase Begins 🎉
                              </td>
                          </tr>
                      )}
                      <tr className={`border-b border-slate-200 ${isDepleted ? 'bg-red-50 text-red-700' : 'bg-white hover:bg-slate-50'}`}>
                        <td className="px-4 py-2 font-medium">{row.year}</td>
                        <td className="px-4 py-2">{row.age}</td>
                        <td className="px-4 py-2 text-right font-mono text-slate-600">{formatCurrency(row.startingCorpus, currency)}</td>
                        <td className={`px-4 py-2 text-right font-mono ${isAccumulation ? 'text-teal-600 font-semibold' : 'text-slate-300'}`}>
                            {isAccumulation ? `+${formatCurrency(row.contribution, currency)}` : '-'}
                        </td>
                        <td className={`px-4 py-2 text-right font-mono ${row.annualExpense > 0 ? 'text-red-600' : 'text-slate-300'}`}>
                            {row.annualExpense > 0 ? `-${formatCurrency(row.annualExpense, currency)}` : '-'}
                        </td>
                        <td className="px-4 py-2 text-right font-mono text-green-600">+{formatCurrency(row.corpusGrowth, currency)}</td>
                        <td className={`px-4 py-2 text-right font-mono font-bold ${isDepleted ? 'text-red-800' : 'text-slate-800'}`}>{formatCurrency(row.endCorpus, currency)}</td>
                      </tr>
                  </React.Fragment>
                );
            })}
          </tbody>
        </table>
      </div>
      
      {/* Table Legend / Key */}
      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-lg border border-slate-200">
        <div>
            <p className="font-bold text-slate-700 mb-1 flex items-center">
                <span className="text-teal-600 mr-1">*</span> Yearly Savings Logic:
            </p>
            <p className="text-slate-600 leading-relaxed">
                This table shows the <strong>Recommended/Ideal Plan</strong>.
                <br/>
                Values are calculated as: <strong>(Required Monthly Savings × 12)</strong>.
                <br/>
                <span className="block mt-1 bg-amber-50 text-amber-800 p-2 rounded border border-amber-100">
                    <strong>Why is this higher than my input?</strong><br/>
                    If your current savings are insufficient, this column shows the <em>required</em> amount needed to achieve your goals, not just what you are currently saving.
                </span>
                <span className="italic block mt-1 text-slate-500">Also includes extra savings from redirected Loan EMIs after loan closure.</span>
            </p>
        </div>
        <div>
            <p className="font-bold text-slate-700 mb-1 flex items-center">
                <span className="text-red-600 mr-1">**</span> Withdrawals:
            </p>
            <p className="text-slate-600">
                Includes your <strong>Annual Living Expenses</strong> (adjusted for inflation) plus any specific <strong>Life Goals</strong> (e.g., Wedding, Education) scheduled for that year.
            </p>
        </div>
      </div>
    </div>
  );
};

export default DepletionTable;
