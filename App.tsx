
import React, { useState, useCallback, useEffect } from 'react';
import { FinancialParams, CalculationResult, Expense, LifeEvent, Loan } from './types';
import { calculateRetirementPlan } from './services/financialCalculator';
import InputCard from './components/InputCard';
import ResultsDisplay from './components/ResultsDisplay';
import Chatbot from './components/Chatbot';
import VoiceAgent from './components/VoiceAgent';
import { CURRENCIES, CurrencyCode, getCurrencySymbol, convertMonetaryValue, fetchExchangeRates } from './utils/formatting';

// Prevent Infinity errors by capping inputs (e.g. 100 Billion)
const MAX_INPUT_VALUE = 100000000000; 
const MAX_AGE_VALUE = 200;
const MAX_NAME_LENGTH = 20;

// --- Regional Profiles (Expenses & Rates) ---
// These provide realistic "average" starting points when a user switches regions
const REGIONAL_PROFILES: Record<string, Partial<FinancialParams>> = {
  INR: { 
    generalInflationRate: 6, equityReturn: 12, debtReturn: 7, lifeExpectancy: 85,
    expenses: [
      { id: 'grocery', name: 'Grocery/Food', amount: 20000, inflation: 6, type: 'monthly' },
      { id: 'rent', name: 'Rent/Maintenance', amount: 25000, inflation: 5, type: 'monthly' },
      { id: 'health', name: 'Health Insurance', amount: 15000, inflation: 10, type: 'yearly' },
      { id: 'travel', name: 'Commute/Fuel', amount: 5000, inflation: 6, type: 'monthly' },
    ],
    lifeEvents: [
       { id: 'edu', name: "Child's Higher Ed", amount: 2500000, age: 48, inflation: 10 },
       { id: 'wedding', name: "Child's Wedding", amount: 2000000, age: 55, inflation: 8 }
    ],
    loans: [
        { id: 'l1', name: 'Home Loan', emi: 20000, endAge: 45 }
    ]
  },
  USD: { 
    generalInflationRate: 3, equityReturn: 9, debtReturn: 4, lifeExpectancy: 90,
    expenses: [
      { id: 'grocery', name: 'Groceries/Dining', amount: 1200, inflation: 3, type: 'monthly' },
      { id: 'housing', name: 'Housing/Utilities', amount: 2500, inflation: 3, type: 'monthly' },
      { id: 'health', name: 'Health Insurance/Co-pay', amount: 800, inflation: 6, type: 'monthly' },
      { id: 'car', name: 'Car Payment/Ins', amount: 600, inflation: 2, type: 'monthly' },
    ],
    lifeEvents: [
       { id: 'college', name: "College Fund", amount: 150000, age: 48, inflation: 5 },
       { id: 'wedding', name: "Wedding Gift", amount: 30000, age: 55, inflation: 3 }
    ],
    loans: [
        { id: 'l1', name: 'Mortgage', emi: 1500, endAge: 50 }
    ]
  },
  GBP: { 
    generalInflationRate: 3, equityReturn: 8, debtReturn: 4, lifeExpectancy: 90,
    expenses: [
      { id: 'grocery', name: 'Groceries', amount: 600, inflation: 3, type: 'monthly' },
      { id: 'council', name: 'Council Tax/Utils', amount: 400, inflation: 4, type: 'monthly' },
      { id: 'housing', name: 'Rent/Mortgage', amount: 1500, inflation: 3, type: 'monthly' },
      { id: 'transport', name: 'Transport/Car', amount: 300, inflation: 3, type: 'monthly' },
    ],
    lifeEvents: [
       { id: 'uni', name: "University Fees", amount: 60000, age: 48, inflation: 4 },
       { id: 'deposit', name: "Home Deposit Help", amount: 50000, age: 55, inflation: 3 }
    ],
    loans: [
        { id: 'l1', name: 'Mortgage', emi: 800, endAge: 50 }
    ]
  },
  SGD: { 
    generalInflationRate: 3, equityReturn: 8, debtReturn: 4, lifeExpectancy: 95,
    expenses: [
      { id: 'food', name: 'Food/Hawker', amount: 1500, inflation: 3, type: 'monthly' },
      { id: 'transport', name: 'Public Transport', amount: 200, inflation: 2, type: 'monthly' },
      { id: 'utilities', name: 'Utilities/Telco', amount: 300, inflation: 3, type: 'monthly' },
    ],
    lifeEvents: [
       { id: 'uni', name: "University", amount: 80000, age: 48, inflation: 4 },
    ],
    loans: [
        { id: 'l1', name: 'HDB Loan', emi: 1200, endAge: 55 }
    ]
  },
  AUD: { 
    generalInflationRate: 3.5, equityReturn: 9, debtReturn: 5, lifeExpectancy: 95,
    expenses: [
       { id: 'grocery', name: 'Groceries', amount: 1200, inflation: 4, type: 'monthly' },
       { id: 'health', name: 'Private Health Ins', amount: 300, inflation: 5, type: 'monthly' },
       { id: 'utils', name: 'Energy/Rates', amount: 400, inflation: 4, type: 'monthly' },
    ],
    lifeEvents: [
       { id: 'school', name: "Private Schooling", amount: 100000, age: 40, inflation: 5 },
    ],
    loans: [
        { id: 'l1', name: 'Home Loan', emi: 2500, endAge: 50 }
    ]
  }
};


const INITIAL_PARAMS: FinancialParams = {
  currency: 'INR',
  currentAge: 30,
  retirementAge: 60,
  lifeExpectancy: 85,
  currentCorpus: 1000000,
  currentMonthlySavings: 25000,
  equityAllocation: 60,
  equityReturn: 12,
  equityStdDev: 15,
  debtReturn: 7,
  debtStdDev: 5,
  generalInflationRate: 6,
  expenses: REGIONAL_PROFILES.INR.expenses as Expense[],
  lifeEvents: REGIONAL_PROFILES.INR.lifeEvents as LifeEvent[],
  loans: REGIONAL_PROFILES.INR.loans as Loan[],
};

const LOCAL_STORAGE_KEY = 'retirementPlanParams_v3';

const App: React.FC = () => {

  const loadState = (): FinancialParams => {
    try {
      const savedState = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (savedState) {
        const parsed = JSON.parse(savedState);
        parsed.expenses = parsed.expenses.map((e: Expense, i: number) => ({...e, id: e.id || `exp-${i}`}));
        parsed.lifeEvents = parsed.lifeEvents.map((e: LifeEvent, i: number) => ({...e, id: e.id || `event-${i}`}));
        
        // Backward Compatibility: Migrate single loan object to array
        if (parsed.loan && !parsed.loans) {
            parsed.loans = [{ 
                id: 'legacy-loan', 
                name: 'Existing Loan', 
                emi: parsed.loan.emi, 
                endAge: parsed.loan.endAge 
            }];
            delete parsed.loan;
        } else if (!parsed.loans) {
            parsed.loans = [];
        }

        if (!parsed.currency) parsed.currency = 'INR';
        if (!parsed.lifeExpectancy) parsed.lifeExpectancy = 85;
        return parsed;
      }
    } catch (e) {
      console.error("Could not load state from localStorage", e);
    }
    return INITIAL_PARAMS;
  };

  const [params, setParams] = useState<FinancialParams>(loadState);
  const [result, setResult] = useState<CalculationResult | null>(null);
  const [isVoiceAgentOpen, setIsVoiceAgentOpen] = useState(false);
  const [ratesLoaded, setRatesLoaded] = useState(false);

  // Fetch Live Rates on Mount
  useEffect(() => {
    const initRates = async () => {
        const success = await fetchExchangeRates();
        if (success) {
            setRatesLoaded(true);
            console.log("Live exchange rates updated.");
        }
    };
    initRates();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(params));
    } catch (e) {
      console.error("Could not save state to localStorage", e);
    }
  }, [params]);


  const handleParamChange = <K extends keyof FinancialParams>(key: K, value: FinancialParams[K]) => {
    if (typeof value === 'number') {
        if (value > MAX_INPUT_VALUE) return;
        
        // Validate Age Inputs (0 - 200)
        if (['currentAge', 'retirementAge', 'lifeExpectancy'].includes(key as string)) {
             if (value < 0 || value > MAX_AGE_VALUE) return;
        }
    }
    setParams(prev => ({ ...prev, [key]: value }));
  };
  
  const handleCurrencyChange = (newCurrency: string) => {
    if (newCurrency === params.currency) return;
    
    const oldCurrency = params.currency;
    const profile = REGIONAL_PROFILES[newCurrency] || REGIONAL_PROFILES.USD;

    setParams(prev => ({
        ...prev,
        currency: newCurrency,
        // Convert Corpus & Savings using (Live) Exchange Rate
        currentCorpus: convertMonetaryValue(prev.currentCorpus, oldCurrency, newCurrency),
        currentMonthlySavings: convertMonetaryValue(prev.currentMonthlySavings, oldCurrency, newCurrency),
        
        // Convert Existing Expenses
        expenses: prev.expenses.map(exp => ({
            ...exp,
            amount: convertMonetaryValue(exp.amount, oldCurrency, newCurrency)
        })),
        
        // Convert Existing Life Events
        lifeEvents: prev.lifeEvents.map(evt => ({
            ...evt,
            amount: convertMonetaryValue(evt.amount, oldCurrency, newCurrency)
        })),
        
        // Convert Loans
        loans: prev.loans.map(loan => ({
            ...loan,
            emi: convertMonetaryValue(loan.emi, oldCurrency, newCurrency)
        })),

        // Apply regional defaults for Rates & Life Expectancy
        generalInflationRate: profile.generalInflationRate || prev.generalInflationRate,
        equityReturn: profile.equityReturn || prev.equityReturn,
        debtReturn: profile.debtReturn || prev.debtReturn,
        lifeExpectancy: profile.lifeExpectancy || prev.lifeExpectancy
    }));
  };

  const handleExpenseChange = (id: string, field: keyof Omit<Expense, 'id'>, value: string | number) => {
    if (typeof value === 'number' && value > MAX_INPUT_VALUE) return;

    // Validate Name Length
    if (field === 'name' && typeof value === 'string' && value.length > MAX_NAME_LENGTH) return;

    setParams(prev => ({
      ...prev,
      expenses: prev.expenses.map(exp => {
        if (exp.id === id) {
          let updatedExp = { ...exp, [field]: value };
          
          if (field === 'type') {
             if (value === 'yearly' && exp.type === 'monthly') {
                 updatedExp.amount = Math.round(exp.amount * 12);
             } else if (value === 'monthly' && exp.type === 'yearly') {
                 updatedExp.amount = Math.round(exp.amount / 12); 
             }
          }

          if (field === 'amount' || field === 'inflation') {
            updatedExp[field] = Number(value) || 0;
          }
          return updatedExp;
        }
        return exp;
      }),
    }));
  };

  const handleAddExpense = () => {
    const profile = REGIONAL_PROFILES[params.currency] || REGIONAL_PROFILES.USD;
    const defaultAmount = profile.expenses ? profile.expenses[0].amount : convertMonetaryValue(500, 'USD', params.currency);
    
    const newExpense: Expense = {
        id: crypto.randomUUID(),
        name: 'New Expense',
        amount: defaultAmount, 
        inflation: params.generalInflationRate,
        type: 'monthly',
    };
    setParams(prev => ({...prev, expenses: [...prev.expenses, newExpense]}));
  };

  const handleRemoveExpense = (id: string) => {
      setParams(prev => ({
          ...prev,
          expenses: prev.expenses.filter(exp => exp.id !== id),
      }));
  };
  
  const handleLifeEventChange = (id: string, field: keyof Omit<LifeEvent, 'id'>, value: string | number) => {
      if (typeof value === 'number' && value > MAX_INPUT_VALUE) return;
      
      // Validate Life Event Age (0-200)
      if (field === 'age') {
          const numVal = Number(value);
          if (numVal < 0 || numVal > MAX_AGE_VALUE) return;
      }
      
      // Validate Name Length
      if (field === 'name' && typeof value === 'string' && value.length > MAX_NAME_LENGTH) return;

      setParams(prev => ({
        ...prev,
        lifeEvents: prev.lifeEvents.map(event => {
          if (event.id === id) {
            const updatedEvent = { ...event, [field]: value };
            if (field === 'amount' || field === 'age' || field === 'inflation') {
                updatedEvent[field] = Number(value) || 0;
            }
            return updatedEvent;
          }
          return event;
        }),
      }));
  };

  const handleAddLifeEvent = () => {
    const profile = REGIONAL_PROFILES[params.currency] || REGIONAL_PROFILES.USD;
    const defaultAmount = profile.lifeEvents ? profile.lifeEvents[0].amount : convertMonetaryValue(50000, 'USD', params.currency);

    const newEvent: LifeEvent = {
      id: crypto.randomUUID(),
      name: 'New Goal',
      amount: defaultAmount,
      age: params.currentAge + 10,
      inflation: params.generalInflationRate,
    };
    setParams(prev => ({ ...prev, lifeEvents: [...prev.lifeEvents, newEvent]}));
  };

  const handleRemoveLifeEvent = (id: string) => {
      setParams(prev => ({
          ...prev,
          lifeEvents: prev.lifeEvents.filter(event => event.id !== id),
      }));
  };

  // --- LOAN HANDLERS ---
  const handleLoanChange = (id: string, field: keyof Omit<Loan, 'id'>, value: string | number) => {
      if (typeof value === 'number' && value > MAX_INPUT_VALUE) return;

      // Validate Loan End Age (0-200)
      if (field === 'endAge') {
          const numVal = Number(value);
          if (numVal < 0 || numVal > MAX_AGE_VALUE) return;
      }

      // Validate Name Length
      if (field === 'name' && typeof value === 'string' && value.length > MAX_NAME_LENGTH) return;

      setParams(prev => ({
          ...prev,
          loans: prev.loans.map(loan => {
              if (loan.id === id) {
                  const updatedLoan = { ...loan, [field]: value };
                  if (field === 'emi' || field === 'endAge') {
                      updatedLoan[field] = Number(value) || 0;
                  }
                  return updatedLoan;
              }
              return loan;
          })
      }));
  };

  const handleAddLoan = () => {
      const profile = REGIONAL_PROFILES[params.currency] || REGIONAL_PROFILES.USD;
      const defaultEMI = profile.loans && profile.loans.length > 0 ? profile.loans[0].emi : convertMonetaryValue(500, 'USD', params.currency);
      
      const newLoan: Loan = {
          id: crypto.randomUUID(),
          name: 'New Loan',
          emi: defaultEMI,
          endAge: params.currentAge + 5
      };
      setParams(prev => ({ ...prev, loans: [...prev.loans, newLoan] }));
  };

  const handleRemoveLoan = (id: string) => {
      setParams(prev => ({ ...prev, loans: prev.loans.filter(l => l.id !== id) }));
  };


  const handleCalculate = useCallback(() => {
    const res = calculateRetirementPlan(params);
    setResult(res);
    // Note: Scroll behavior might differ in split view, but we attempt to scroll the result container
    if (res) {
      setTimeout(() => {
        document.getElementById('results-section')?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }
  }, [params]);

  const handleReset = () => {
    if (window.confirm(`Reset to default values for ${params.currency}?`)) {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
      
      const profile = REGIONAL_PROFILES[params.currency] || REGIONAL_PROFILES.USD;
      const base = INITIAL_PARAMS;

      const resetParams: FinancialParams = {
          ...base,
          currency: params.currency,
          generalInflationRate: profile.generalInflationRate || base.generalInflationRate,
          equityReturn: profile.equityReturn || base.equityReturn,
          debtReturn: profile.debtReturn || base.debtReturn,
          lifeExpectancy: profile.lifeExpectancy || base.lifeExpectancy,
          expenses: (profile.expenses as Expense[])?.map(e => ({...e, id: crypto.randomUUID()})) || [],
          lifeEvents: (profile.lifeEvents as LifeEvent[])?.map(e => ({...e, id: crypto.randomUUID()})) || [],
          loans: (profile.loans as Loan[])?.map(l => ({...l, id: crypto.randomUUID()})) || [],
          currentCorpus: convertMonetaryValue(base.currentCorpus, 'INR', params.currency), 
          currentMonthlySavings: convertMonetaryValue(base.currentMonthlySavings, 'INR', params.currency)
      };

      setParams(resetParams);
      setResult(null);
    }
  };

  return (
    <div className="lg:h-screen lg:overflow-hidden min-h-screen bg-slate-50 text-slate-900 font-sans flex flex-col">
      <style>{`
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
      <header className="bg-white shadow-sm flex-none z-20 relative">
        <div className="w-full px-4 md:px-8 py-4 flex justify-between items-center">
          <div className="flex items-center space-x-3">
             <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-blue-600"><line x1="12" y1="1" x2="12" y2="23"></line><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>
             <h1 className="text-2xl font-bold text-slate-800 hidden md:block">Retirement Planner</h1>
             <h1 className="text-xl font-bold text-slate-800 md:hidden">Planner</h1>
             {ratesLoaded && <span className="text-[10px] bg-green-100 text-green-800 px-2 py-0.5 rounded-full hidden sm:inline-block">Live Rates Active</span>}
          </div>
          <div className="flex items-center space-x-2 sm:space-x-3">
             {/* Global Currency Selector */}
             <div className="relative">
                <select 
                    value={params.currency} 
                    onChange={(e) => handleCurrencyChange(e.target.value)}
                    className="appearance-none bg-slate-100 border border-slate-300 text-slate-700 py-2 pl-3 pr-8 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-semibold"
                >
                    {Object.entries(CURRENCIES).map(([code, config]) => (
                        <option key={code} value={code}>{code} ({config.symbol})</option>
                    ))}
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-slate-600">
                    <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z"/></svg>
                </div>
             </div>

             <button
                onClick={() => setIsVoiceAgentOpen(true)}
                className="flex items-center space-x-2 px-3 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors shadow-md animate-pulse hover:animate-none"
             >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>
                <span className="hidden sm:inline font-semibold">Talk</span>
            </button>
            <button
                onClick={handleReset}
                className="px-3 py-2 bg-slate-200 text-slate-700 font-semibold rounded-lg hover:bg-slate-300 transition-colors text-sm hidden lg:block"
                title="Reset to regional averages"
            >
                Reset
            </button>
            <button
              onClick={handleCalculate}
              className="px-4 sm:px-6 py-2 bg-blue-600 text-white font-semibold rounded-lg shadow-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-opacity-50 transition-colors"
            >
              Calculate
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 lg:flex lg:overflow-hidden relative">
        {/* Left Column: Inputs */}
        <div className="w-full lg:w-1/2 lg:h-full lg:overflow-y-auto no-scrollbar p-4 md:p-6 lg:p-8 bg-slate-50 border-r border-slate-200">
           <div className="max-w-4xl mx-auto space-y-6 pb-24">
                <InputCard title="Personal & Financial Details" icon={<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>}>
                  <div className="grid grid-cols-2 gap-4">
                      <NumberInput label="Current Age" value={params.currentAge} onChange={v => handleParamChange('currentAge', v)} />
                      <NumberInput label="Retirement Age" value={params.retirementAge} onChange={v => handleParamChange('retirementAge', v)} />
                      <div className="col-span-2">
                         <NumberInput label="Life Expectancy (End of Plan)" value={params.lifeExpectancy} onChange={v => handleParamChange('lifeExpectancy', v)} />
                      </div>
                      <NumberInput label="Current Corpus" value={params.currentCorpus} onChange={v => handleParamChange('currentCorpus', v)} isCurrency currency={params.currency}/>
                      <NumberInput 
                        label="Monthly Savings" 
                        value={params.currentMonthlySavings} 
                        onChange={v => handleParamChange('currentMonthlySavings', v)} 
                        isCurrency 
                        currency={params.currency}
                      />
                      <div className="col-span-2 bg-amber-50 p-3 rounded-md text-xs text-amber-800 border border-amber-200 mt-1">
                          <p>
                            💡 <strong>Monthly Savings:</strong> Please enter your <strong>Net Surplus</strong> (Total Income minus All Expenses). This is the amount available for investment <em>after</em> your spending.
                          </p>
                      </div>
                  </div>
                </InputCard>
                
                <InputCard title="Active Loans (Liabilities)" icon={<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect><line x1="1" y1="10" x2="23" y2="10"></line></svg>}>
                     <div className="bg-amber-50 p-3 rounded-md text-xs text-amber-800 mb-3 border border-amber-200">
                        💡 <strong>Smart Feature:</strong> When a loan ends, the EMI amount is automatically added to your monthly savings in the simulation, accelerating your wealth growth.
                     </div>
                     <div className="space-y-3">
                        {params.loans.map(loan => (
                          <div key={loan.id} className="grid grid-cols-12 gap-2 items-end p-2 rounded-lg bg-slate-50 border">
                              <div className="col-span-12 md:col-span-5"><TextInput label="Loan Name" value={loan.name} onChange={v => handleLoanChange(loan.id, 'name', v)} compact/></div>
                              <div className="col-span-6 md:col-span-3"><NumberInput label="EMI" value={loan.emi} onChange={v => handleLoanChange(loan.id, 'emi', v)} isCurrency currency={params.currency} compact/></div>
                              <div className="col-span-4 md:col-span-3"><NumberInput label="Ends at Age" value={loan.endAge} onChange={v => handleLoanChange(loan.id, 'endAge', v)} compact/></div>
                              <div className="col-span-2 md:col-span-1 flex justify-end">
                                <button onClick={() => handleRemoveLoan(loan.id)} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-100 rounded-full transition-colors">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2-2h4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
                                </button>
                              </div>
                          </div>
                        ))}
                     </div>
                     <div className="mt-4">
                         <button onClick={handleAddLoan} className="w-full text-sm py-2 px-4 bg-slate-200 text-slate-700 font-semibold rounded-lg hover:bg-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-opacity-50 transition-colors">
                             + Add Loan
                         </button>
                     </div>
                </InputCard>

                <InputCard title="Expenses & Inflation" icon={<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>}>
                  <div className="space-y-3">
                    {params.expenses.map(exp => (
                      <div key={exp.id} className="grid grid-cols-12 gap-2 items-end p-2 rounded-lg bg-slate-50 border">
                          <div className="col-span-12 md:col-span-4"><TextInput label="Name" value={exp.name} onChange={v => handleExpenseChange(exp.id, 'name', v)} compact/></div>
                          <div className="col-span-6 md:col-span-2"><SelectInput label="Type" value={exp.type} onChange={v => handleExpenseChange(exp.id, 'type', v)} compact/></div>
                          <div className="col-span-6 md:col-span-3"><NumberInput label="Amount" value={exp.amount} onChange={v => handleExpenseChange(exp.id, 'amount', v)} isCurrency currency={params.currency} compact/></div>
                          <div className="col-span-10 md:col-span-2"><NumberInput label="Infl (%)" value={exp.inflation} onChange={v => handleExpenseChange(exp.id, 'inflation', v)} compact/></div>
                          <div className="col-span-2 md:col-span-1 flex justify-end">
                            <button onClick={() => handleRemoveExpense(exp.id)} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-100 rounded-full transition-colors">
                                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
                            </button>
                          </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4">
                      <button onClick={handleAddExpense} className="w-full text-sm py-2 px-4 bg-slate-200 text-slate-700 font-semibold rounded-lg hover:bg-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-opacity-50 transition-colors">
                          + Add Expense
                      </button>
                  </div>
                </InputCard>
                
                <InputCard title="Major Goals & Events" icon={<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>}>
                  <div className="space-y-4">
                    {params.lifeEvents.map(event => (
                      <div key={event.id} className="p-2 rounded-lg bg-slate-50 border space-y-2">
                        <div className="flex justify-between items-start">
                          <div className="flex-grow pr-2">
                            <TextInput label="Goal Name" value={event.name} onChange={v => handleLifeEventChange(event.id, 'name', v)} compact/>
                          </div>
                          <button onClick={() => handleRemoveLifeEvent(event.id)} className="mt-4 p-2 text-slate-400 hover:text-red-500 hover:bg-red-100 rounded-full transition-colors">
                               <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <NumberInput label="Amount (Today)" value={event.amount} onChange={v => handleLifeEventChange(event.id, 'amount', v)} isCurrency currency={params.currency} compact/>
                          <NumberInput label="At Age" value={event.age} onChange={v => handleLifeEventChange(event.id, 'age', v)} compact/>
                          <NumberInput label="Inflation (%)" value={event.inflation} onChange={v => handleLifeEventChange(event.id, 'inflation', v)} compact/>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4">
                      <button onClick={handleAddLifeEvent} className="w-full text-sm py-2 px-4 bg-slate-200 text-slate-700 font-semibold rounded-lg hover:bg-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-opacity-50 transition-colors">
                          + Add Goal
                      </button>
                  </div>
                </InputCard>

                <InputCard title="Assumptions & Asset Allocation" icon={<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="m9 12 2 2 4-4"/></svg>}>
                    <NumberInput label="General Inflation Rate (%)" value={params.generalInflationRate} onChange={v => handleParamChange('generalInflationRate', v)} />
                    <div className="mt-4 pt-4 border-t">
                      <label className="block text-sm font-medium text-slate-600 mb-2">
                          Asset Allocation: <span className="font-bold text-blue-600">{params.equityAllocation}% Equity</span> / <span className="font-bold text-slate-500">{100 - params.equityAllocation}% Debt</span>
                      </label>
                      <input
                          type="range"
                          min="0"
                          max="100"
                          step="10"
                          value={params.equityAllocation}
                          onChange={(e) => handleParamChange('equityAllocation', Number(e.target.value))}
                          className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4 mt-2">
                        <NumberInput label="Equity Return (%)" value={params.equityReturn} onChange={v => handleParamChange('equityReturn', v)} />
                        <NumberInput label="Equity Risk (Std Dev %)" value={params.equityStdDev} onChange={v => handleParamChange('equityStdDev', v)} />
                        <NumberInput label="Debt Return (%)" value={params.debtReturn} onChange={v => handleParamChange('debtReturn', v)} />
                        <NumberInput label="Debt Risk (Std Dev %)" value={params.debtStdDev} onChange={v => handleParamChange('debtStdDev', v)} />
                    </div>
                </InputCard>
           </div>
        </div>

        {/* Right Column: Results */}
        <div className="w-full lg:w-1/2 lg:h-full lg:overflow-y-auto no-scrollbar p-4 md:p-6 lg:p-8 bg-slate-50">
           <div className="w-full max-w-none mx-auto pb-24">
              {result ? (
                <div id="results-section">
                    <ResultsDisplay 
                      result={result} 
                      params={params}
                    />
                </div>
              ) : (
                <div className="bg-white rounded-xl shadow-lg p-8 text-center ring-1 ring-blue-200">
                    <div className="flex justify-center items-center mb-4">
                        <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-blue-500"><path d="M12 20V10"/><path d="M18 20V4"/><path d="M6 20V16"/></svg>
                    </div>
                    <h2 className="text-2xl font-bold text-slate-800">Your Financial Future Awaits</h2>
                    <p className="text-slate-500 mt-2">Fill in your details and click 'Calculate' to see your personalized projection. All data is private and stored locally.</p>
                </div>
              )}
           </div>
        </div>
      </main>

      <Chatbot params={params} result={result} />
      <VoiceAgent isOpen={isVoiceAgentOpen} onClose={() => setIsVoiceAgentOpen(false)} currency={params.currency} lifeExpectancy={params.lifeExpectancy} />
    </div>
  );
};

interface NumberInputProps {
    label: string;
    value: number;
    onChange: (value: number) => void;
    isCurrency?: boolean;
    currency?: string;
    compact?: boolean;
    tooltip?: string;
}

const NumberInput: React.FC<NumberInputProps> = ({ label, value, onChange, isCurrency, currency = 'INR', compact, tooltip }) => (
    <div>
        <div className={`flex items-center ${compact ? 'mb-1' : 'mb-1.5'}`}>
             <label className="block text-xs font-medium text-slate-500">{label}</label>
             {tooltip && (
                <div className="group relative ml-1.5 z-10">
                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-slate-400 hover:text-blue-500 cursor-help transition-colors"><circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4"></path><path d="M12 8h.01"></path></svg>
                    <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-52 p-2 bg-slate-800 text-white text-[11px] leading-tight rounded-md shadow-xl opacity-0 group-hover:opacity-100 transition-opacity text-center">
                        {tooltip}
                        <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800"></div>
                    </div>
                </div>
             )}
        </div>
        <div className="relative">
            {isCurrency && <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-500 text-sm font-bold">{getCurrencySymbol(currency)}</span>}
            <input 
                type="number"
                value={value}
                onChange={e => onChange(Number(e.target.value))}
                className={`w-full ${isCurrency ? 'pl-8' : 'pl-3'} pr-3 py-2 text-slate-800 bg-slate-50 border border-slate-300 rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500`}
            />
        </div>
    </div>
);

const TextInput: React.FC<{ label: string; value: string; onChange: (value: string) => void; compact?: boolean; }> = ({ label, value, onChange, compact }) => (
    <div>
        <label className={`block text-xs font-medium text-slate-500 ${compact ? 'mb-1' : 'mb-1.5'}`}>{label}</label>
        <input 
            type="text"
            value={value}
            onChange={e => onChange(e.target.value)}
            className={`w-full pl-3 pr-3 py-2 text-slate-800 bg-slate-50 border border-slate-300 rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500`}
        />
    </div>
);

const SelectInput: React.FC<{ label: string; value: 'monthly' | 'yearly'; onChange: (value: 'monthly' | 'yearly') => void; compact?: boolean; }> = ({ label, value, onChange, compact }) => (
    <div>
        <label className={`block text-xs font-medium text-slate-500 ${compact ? 'mb-1' : 'mb-1.5'}`}>{label}</label>
        <select
            value={value}
            onChange={e => onChange(e.target.value as 'monthly' | 'yearly')}
            className={`w-full pl-3 pr-3 py-2 text-slate-800 bg-slate-50 border border-slate-300 rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500`}
        >
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
        </select>
    </div>
);


export default App;
