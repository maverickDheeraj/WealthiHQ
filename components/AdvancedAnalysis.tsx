
import React, { useState, useCallback, useMemo } from 'react';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, Cell } from 'recharts';
import { FinancialParams, MonteCarloResult, OptimizationResult, SimulationAnalysis, EarliestRetirementResult, SimpleEarliestRetirementResult } from '../types';
import { runMonteCarloSimulation, optimizeAssetAllocation, findEarliestRetirementAge, findSimpleEarliestRetirementAge } from '../services/financialCalculator';
import { getSimulationAnalysis, getEarlyRetirementAnalysis } from '../services/geminiService';
import { formatCurrency } from '../utils/formatting';
import EarlyRetirementDisplay from './EarlyRetirementDisplay';
import SimpleEarlyRetirementDisplay from './SimpleEarlyRetirementDisplay';

interface AdvancedAnalysisProps {
  params: FinancialParams;
  requiredMonthlySavings: number;
}

const LoadingSpinner: React.FC<{text?: string}> = ({ text }) => (
    <div className="flex items-center justify-center">
        <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="http://www.w3.org/2000/svg">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
        {text || 'Calculating...'}
    </div>
);

const CustomTooltip: React.FC<any> = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white p-2 border rounded-lg shadow-sm text-sm">
        <p className="font-bold">{label}</p>
        <p className="text-blue-600">{`Count: ${payload[0].value}`}</p>
      </div>
    );
  }
  return null;
};

const AdvancedAnalysis: React.FC<AdvancedAnalysisProps> = ({ params, requiredMonthlySavings }) => {
  const [isSimulating, setIsSimulating] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isFindingStressTest, setIsFindingStressTest] = useState(false);
  const [isFindingSimple, setIsFindingSimple] = useState(false);
  
  const [monteCarloResult, setMonteCarloResult] = useState<MonteCarloResult | null>(null);
  const [optimizationResult, setOptimizationResult] = useState<OptimizationResult | null>(null);
  const [analysis, setAnalysis] = useState<SimulationAnalysis | null>(null);
  const [stressTestResult, setStressTestResult] = useState<EarliestRetirementResult | null>(null);
  const [simpleRetirementResult, setSimpleRetirementResult] = useState<SimpleEarliestRetirementResult | null>(null);


  const handleRunSimulation = useCallback(async () => {
    setIsSimulating(true);
    setMonteCarloResult(null);
    setOptimizationResult(null);
    setAnalysis(null);
    await new Promise(res => setTimeout(res, 50)); // allow UI to update
    const result = runMonteCarloSimulation(params, requiredMonthlySavings, 250);
    setMonteCarloResult(result);
    setIsSimulating(false);
  }, [params, requiredMonthlySavings]);

  const handleOptimize = useCallback(async () => {
    setIsOptimizing(true);
    setOptimizationResult(null);
    setAnalysis(null);
    await new Promise(res => setTimeout(res, 50));
    const result = optimizeAssetAllocation(params, requiredMonthlySavings);
    setOptimizationResult(result);
    setIsOptimizing(false);
  }, [params, requiredMonthlySavings]);

  const handleAnalysis = useCallback(async () => {
    if (!monteCarloResult) return;
    setIsAnalyzing(true);
    const result = await getSimulationAnalysis(params, monteCarloResult, optimizationResult);
    setAnalysis(result);
    setIsAnalyzing(false);
  }, [params, monteCarloResult, optimizationResult]);

  const handleFindStressTestRetirement = useCallback(async () => {
      setIsFindingStressTest(true);
      setStressTestResult(null);
      await new Promise(res => setTimeout(res, 50));
      const result = await findEarliestRetirementAge(params);
      if (result.isFeasible) {
        const recommendation = await getEarlyRetirementAnalysis(result, params.currency);
        setStressTestResult({ ...result, recommendation });
      } else {
        setStressTestResult(result);
      }
      setIsFindingStressTest(false);
  }, [params]);

  const handleFindSimpleRetirement = useCallback(() => {
    setIsFindingSimple(true);
    setSimpleRetirementResult(null);
    setTimeout(() => {
        const result = findSimpleEarliestRetirementAge(params);
        setSimpleRetirementResult(result);
        setIsFindingSimple(false);
    }, 50);
  }, [params]);


  const mcChartData = useMemo(() => {
    if (!monteCarloResult) return [];
    const values = monteCarloResult.finalCorpusValues;
    const min = Math.min(...values.filter(v => v > 0));
    const max = Math.max(...values);
    const numBuckets = 20;
    if (max === 0) return [{ name: formatCurrency(0, params.currency), count: values.length }];

    const bucketSize = (max - min) / numBuckets;
    const buckets = Array(numBuckets).fill(0).map(() => ({ count: 0, sum: 0 }));

    values.forEach(v => {
      if (v <= 0) return;
      const bucketIndex = Math.min(numBuckets - 1, Math.floor((v - min) / bucketSize));
      buckets[bucketIndex].count++;
      buckets[bucketIndex].sum += v;
    });

    return buckets.map((b, i) => ({
      name: formatCurrency(min + i * bucketSize, params.currency),
      count: b.count,
    }));
  }, [monteCarloResult, params.currency]);
  
  const successColor = monteCarloResult ? (monteCarloResult.successProbability >= 85 ? 'text-green-600' : monteCarloResult.successProbability >= 70 ? 'text-amber-600' : 'text-red-600') : 'text-slate-800';

  return (
    <div className="text-center space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Advanced Analysis & Simulation</h2>
        <p className="text-slate-500 mt-1 max-w-2xl mx-auto">Go beyond a single projection. Run hundreds of simulations based on historical market volatility to understand the true resilience of your plan.</p>
      </div>

      <button
        onClick={handleRunSimulation}
        disabled={isSimulating}
        className="px-6 py-3 bg-indigo-600 text-white font-semibold rounded-lg shadow-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-opacity-50 transition-all disabled:bg-slate-400 disabled:cursor-not-allowed flex items-center justify-center mx-auto"
      >
        {isSimulating ? <LoadingSpinner text="Running Simulations..." /> : (monteCarloResult ? 'Rerun Monte Carlo Simulation' : 'Run Monte Carlo Simulation (250 Scenarios)')}
      </button>

      {monteCarloResult && (
        <div className="bg-white rounded-xl shadow-md p-6 ring-1 ring-slate-200 text-left space-y-6">
          <h3 className="text-xl font-bold text-slate-800 text-center">Monte Carlo Simulation Results</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-center">
            <div className={`p-4 rounded-lg bg-indigo-50 border border-indigo-200 col-span-1 lg:col-span-4`}>
                <p className="text-sm font-medium text-indigo-500">Probability of Success</p>
                <p className={`text-5xl font-bold ${successColor}`}>{monteCarloResult.successProbability.toFixed(1)}%</p>
                <p className="text-xs text-slate-400">Chance your corpus will not be depleted by age {params.lifeExpectancy}</p>
            </div>
            <div className="p-4 rounded-lg bg-red-50 border border-red-200">
                <p className="text-sm font-medium text-red-500">Pessimistic Case (10%)</p>
                <p className="text-2xl font-bold text-red-600">{formatCurrency(monteCarloResult.percentiles[10], params.currency)}</p>
            </div>
             <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-sm font-medium text-slate-500">Median Case (50%)</p>
                <p className="text-2xl font-bold text-slate-700">{formatCurrency(monteCarloResult.percentiles[50], params.currency)}</p>
            </div>
             <div className="p-4 rounded-lg bg-green-50 border border-green-200">
                <p className="text-sm font-medium text-green-500">Optimistic Case (90%)</p>
                <p className="text-2xl font-bold text-green-600">{formatCurrency(monteCarloResult.percentiles[90], params.currency)}</p>
            </div>
          </div>

          <div>
            <h4 className="font-semibold text-slate-700 mb-2 text-center">Distribution of Final Corpus at Age {params.lifeExpectancy}</h4>
            <div className="w-full h-80">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={mcChartData} margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" angle={-30} textAnchor="end" height={50} interval="preserveStartEnd" />
                        <YAxis allowDecimals={false} label={{ value: 'Number of Scenarios', angle: -90, position: 'insideLeft' }} />
                        <Tooltip content={<CustomTooltip />} />
                        <Bar dataKey="count" fill="#4f46e5" />
                    </BarChart>
                </ResponsiveContainer>
            </div>
          </div>
          
          <div className="flex flex-wrap gap-4 justify-center pt-4 border-t">
              <button onClick={handleOptimize} disabled={isOptimizing} className="px-5 py-2 bg-slate-600 text-white font-semibold rounded-lg shadow-sm hover:bg-slate-700 disabled:bg-slate-400 flex items-center">
                  {isOptimizing ? <LoadingSpinner text="Optimizing..." /> : 'Find Optimal Allocation'}
              </button>
              <button onClick={handleAnalysis} disabled={isAnalyzing || isOptimizing} className="px-5 py-2 bg-green-600 text-white font-semibold rounded-lg shadow-sm hover:bg-green-700 disabled:bg-slate-400 flex items-center">
                  {isAnalyzing ? <LoadingSpinner text="Analyzing..." /> : 'Get AI Insights & Recommendations'}
              </button>
          </div>

          {optimizationResult && (
             <div className="bg-slate-50 p-4 rounded-lg border text-center space-y-2">
                 <h4 className="font-bold text-slate-800">Asset Allocation Optimization</h4>
                 <p className="text-sm text-slate-600">
                     An allocation of <span className="font-bold text-blue-600">{optimizationResult.optimalAllocation}% Equity</span> provides the highest success probability of <span className="font-bold text-blue-600">{optimizationResult.maxProbability.toFixed(1)}%</span>.
                 </p>
                 <div className="w-full h-52">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={optimizationResult.results} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="allocation" unit="%" label={{ value: 'Equity Allocation', position: 'insideBottom', offset: -5 }} />
                            <YAxis unit="%" domain={[0, 100]} label={{ value: 'Success %', angle: -90, position: 'insideLeft' }}/>
                            <Tooltip />
                            <Legend />
                            <Line type="monotone" dataKey="probability" name="Success Probability" stroke="#10b981" strokeWidth={2}>
                                {optimizationResult.results.map(r => <Cell key={r.allocation} fill={r.allocation === params.equityAllocation ? '#ef4444' : '#10b981'} />)}
                            </Line>
                        </LineChart>
                    </ResponsiveContainer>
                 </div>
             </div>
          )}

          {analysis && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
                <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
                    <h4 className="font-bold text-blue-800 mb-2">AI Risk Summary</h4>
                    <p className="text-sm text-blue-700">{analysis.summary}</p>
                </div>
                <div className="bg-green-50 p-4 rounded-lg border border-green-200">
                    <h4 className="font-bold text-green-800 mb-2">AI Recommendations</h4>
                    <ul className="list-disc list-inside space-y-1 text-sm text-green-700">
                        {analysis.recommendations.map((rec, i) => <li key={i}>{rec}</li>)}
                    </ul>
                </div>
            </div>
          )}
        </div>
      )}

      <div className="border-t-2 border-dashed pt-8 space-y-8">
        <div>
          <h3 className="text-2xl font-bold text-slate-800">Simple Early Retirement Projection</h3>
          <p className="text-slate-500 mt-1 max-w-2xl mx-auto">Best-case scenario: Finds the earliest retirement age if your current savings and market assumptions hold true, with no unexpected shocks.</p>
          <div className="mt-6">
              <button
                  onClick={handleFindSimpleRetirement}
                  disabled={isFindingSimple}
                  className="px-6 py-3 bg-sky-600 text-white font-semibold rounded-lg shadow-md hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-opacity-50 transition-all disabled:bg-slate-400 disabled:cursor-not-allowed flex items-center justify-center mx-auto"
              >
                  {isFindingSimple ? <LoadingSpinner text="Calculating..." /> : 'Find My Simple Retirement Age'}
              </button>
          </div>
          {simpleRetirementResult && (
              <div className="mt-8 text-left">
                  <SimpleEarlyRetirementDisplay result={simpleRetirementResult} currency={params.currency} lifeExpectancy={params.lifeExpectancy} />
              </div>
          )}
        </div>
        
        <div>
          <h3 className="text-2xl font-bold text-slate-800">Stress-Tested Early Retirement Analysis</h3>
          <p className="text-slate-500 mt-1 max-w-2xl mx-auto">Worst-case scenario: Finds the earliest age you can retire with high confidence, surviving simulated market crashes and inflation shocks.</p>
          
          <div className="max-w-2xl mx-auto mt-4 bg-amber-50 p-4 rounded-lg border border-amber-200 text-sm text-amber-900 text-left shadow-sm">
             <p className="font-bold mb-2 text-amber-800 flex items-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
                What is the Stress Test Analysis?
             </p>
             <p className="mb-2">
                 Retirement plans often fail due to <strong>Sequence of Returns Risk</strong>—bad market returns early in retirement when your portfolio is largest. This analysis tests if your plan survives severe "bad luck" scenarios:
             </p>
             <ul className="list-disc list-inside space-y-1 ml-1">
                 <li><strong>Market Crash Simulation:</strong> Applies a <span className="font-bold text-red-700">-20% return</span> in Year 2 and Year 10 of retirement (instead of your average growth).</li>
                 <li><strong>Inflation Shock Simulation:</strong> Simulates a <span className="font-bold text-red-700">50% spike</span> in expenses in Year 5 and Year 15 of retirement.</li>
             </ul>
             <p className="mt-2 text-xs text-amber-700 italic">
                 If the analysis finds a feasible age, it means your plan is robust enough to handle these crises without running out of money before age {params.lifeExpectancy}.
             </p>
          </div>

          <div className="mt-6">
              <button
                  onClick={handleFindStressTestRetirement}
                  disabled={isFindingStressTest}
                  className="px-6 py-3 bg-teal-600 text-white font-semibold rounded-lg shadow-md hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-opacity-50 transition-all disabled:bg-slate-400 disabled:cursor-not-allowed flex items-center justify-center mx-auto"
              >
                  {isFindingStressTest ? <LoadingSpinner text="Analyzing All Scenarios..." /> : 'Run Stress Test Analysis'}
              </button>
          </div>
          {stressTestResult && (
              <div className="mt-8 text-left">
                  <EarlyRetirementDisplay result={stressTestResult} currency={params.currency} lifeExpectancy={params.lifeExpectancy} />
              </div>
          )}
        </div>
      </div>

    </div>
  );
};

export default AdvancedAnalysis;
