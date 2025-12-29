
import React, { useState, useMemo, useEffect } from 'react';
import { FinancialParams } from '../types';
import { runVarianceAnalysis } from '../services/financialCalculator';
import { formatCurrency } from '../utils/formatting';

interface VarianceAnalysisProps {
  params: FinancialParams;
  baseSavings: number;
}

const VarianceAnalysis: React.FC<VarianceAnalysisProps> = ({ params, baseSavings }) => {
  const [inflation, setInflation] = useState(params.generalInflationRate);
  
  const [growth, setGrowth] = useState(
    (params.equityAllocation / 100) * params.equityReturn +
      ((100 - params.equityAllocation) / 100) * params.debtReturn
  );

  useEffect(() => {
    setInflation(params.generalInflationRate);
    setGrowth(
      (params.equityAllocation / 100) * params.equityReturn +
        ((100 - params.equityAllocation) / 100) * params.debtReturn
    );
  }, [params]);

  const variedSavings = useMemo(() => {
    return runVarianceAnalysis(params, growth, inflation);
  }, [params, growth, inflation]);

  const savingsDiff = variedSavings - baseSavings;
  const diffColor = savingsDiff > 0 ? 'text-red-500' : 'text-green-500';

  return (
    <div className="bg-white rounded-xl shadow-md p-6 ring-1 ring-slate-200">
      <h3 className="text-xl font-bold text-slate-800 mb-4">Savings Sensitivity Analysis</h3>
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-600">
            Inflation Rate: <span className="font-bold text-blue-600">{inflation}%</span>
          </label>
          <input
            type="range"
            min="2"
            max="12"
            step="0.5"
            value={inflation}
            onChange={(e) => setInflation(Number(e.target.value))}
            className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-600">
            Corpus Growth Rate: <span className="font-bold text-blue-600">{growth.toFixed(1)}%</span>
          </label>
          <input
            type="range"
            min="4"
            max="15"
            step="0.5"
            value={growth}
            onChange={(e) => setGrowth(Number(e.target.value))}
            className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer"
          />
        </div>
        <div className="mt-6 text-center bg-slate-50 p-4 rounded-lg">
          <p className="text-slate-600">New Required Monthly Savings:</p>
          <p className="text-3xl font-bold text-blue-600 my-1">{formatCurrency(variedSavings, params.currency)}</p>
          <p className={`text-md font-semibold ${diffColor}`}>
            {savingsDiff > 0 ? '+' : ''}
            {formatCurrency(savingsDiff, params.currency)}
            <span className="text-sm font-normal text-slate-500"> vs base</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default VarianceAnalysis;
