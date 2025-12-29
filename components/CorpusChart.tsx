
import React from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, ReferenceLine } from 'recharts';
import { CalculationResult } from '../types';
import { formatCurrency } from '../utils/formatting';

interface CorpusChartProps {
  idealData: CalculationResult['corpusGrowthProjection'];
  currentData: CalculationResult['currentPathProjection'];
  retirementAge: number;
  currency: string;
  variant?: 'combined' | 'current' | 'ideal'; // New prop to control display mode
}

const CustomTooltip: React.FC<any> = ({ active, payload, label, currency, variant }) => {
  if (active && payload && payload.length) {
    // Helper to safely find data
    const idealVal = payload.find((p: any) => p.dataKey === 'idealCorpus')?.value;
    const currentVal = payload.find((p: any) => p.dataKey === 'currentCorpus')?.value;

    return (
      <div className="bg-white p-4 border rounded-lg shadow-lg">
        <p className="font-bold text-slate-700 mb-2">{`Age: ${label}`}</p>
        <div className="space-y-1">
            {(variant === 'combined' || variant === 'ideal') && idealVal !== undefined && (
                <p className="text-blue-600 text-sm">
                    Ideal Plan: <span className="font-mono font-bold">{formatCurrency(idealVal, currency)}</span>
                </p>
            )}
            {(variant === 'combined' || variant === 'current') && currentVal !== undefined && (
                <p className={`${currentVal < 0 ? 'text-red-600' : 'text-orange-600'} text-sm`}>
                    Current Path: <span className="font-mono font-bold">{formatCurrency(currentVal, currency)}</span>
                </p>
            )}
        </div>
        {(variant === 'combined' || variant === 'current') && currentVal < 0 && (
             <p className="text-xs text-red-500 mt-2 font-semibold">⚠️ Debt Projected</p>
        )}
      </div>
    );
  }
  return null;
};

const CorpusChart: React.FC<CorpusChartProps> = ({ idealData, currentData, currency, variant = 'combined' }) => {
  
  // Merge data for the chart
  const mergedData = idealData.map((item, index) => ({
      age: item.age,
      idealCorpus: item.corpus,
      currentCorpus: currentData[index]?.corpus || 0
  }));

  // Calculate Y-Axis Minimum based on what is visible
  let yAxisMin = 0;
  if (variant === 'current' || variant === 'combined') {
     const minVal = Math.min(...mergedData.map(d => d.currentCorpus));
     yAxisMin = minVal < 0 ? minVal : 0;
  }

  // Define gradients and render logic based on variant
  const showIdeal = variant === 'ideal' || variant === 'combined';
  const showCurrent = variant === 'current' || variant === 'combined';

  return (
    <div className="w-full h-80 bg-white p-4 rounded-xl shadow-md ring-1 ring-slate-200">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={mergedData} margin={{ top: 10, right: 30, left: 10, bottom: 0 }}>
          <defs>
            <linearGradient id="colorIdeal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8} />
              <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.1} />
            </linearGradient>
            <linearGradient id="colorCurrent" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#f97316" stopOpacity={0.8} />
              <stop offset="95%" stopColor="#f97316" stopOpacity={0.1} />
            </linearGradient>
             <linearGradient id="colorDebt" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#ef4444" stopOpacity={0.8} />
              <stop offset="95%" stopColor="#ef4444" stopOpacity={0.1} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
          <XAxis dataKey="age" label={{ value: 'Age', position: 'insideBottom', offset: -5 }} stroke="#64748b" />
          <YAxis 
            tickFormatter={val => {
                // Shorten large numbers for small charts (e.g. 1.2M -> 1.2M or 1.2Cr)
                // Using formatCurrency but maybe compacting string length could happen here if needed.
                return formatCurrency(val, currency).replace('.00', '');
            }} 
            stroke="#64748b" 
            width={85}
            domain={[yAxisMin, 'auto']}
            style={{ fontSize: '10px' }}
          />
          <Tooltip content={<CustomTooltip currency={currency} variant={variant} />} />
          <ReferenceLine y={0} stroke="#94a3b8" />
          
          {showIdeal && (
            <Area 
                type="monotone" 
                dataKey="idealCorpus" 
                stroke="#3b82f6" 
                fillOpacity={1} 
                fill="url(#colorIdeal)" 
                name="Ideal Path (Required)" 
                strokeWidth={2}
            />
          )}

          {showCurrent && (
            <Area 
                type="monotone" 
                dataKey="currentCorpus" 
                stroke={yAxisMin < 0 ? "#ef4444" : "#f97316"} 
                fillOpacity={0.6} 
                fill={yAxisMin < 0 ? "url(#colorDebt)" : "url(#colorCurrent)"} 
                name="Current Path (Actual)" 
                strokeWidth={2}
                strokeDasharray={variant === 'combined' ? "5 5" : ""}
            />
          )}
          
          <Legend wrapperStyle={{ paddingTop: '10px' }}/>
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export default CorpusChart;
