
import { FinancialParams, CalculationResult, LifeEvent, DepletionDetail, MonteCarloResult, OptimizationResult, EarliestRetirementResult, SimpleEarliestRetirementResult, GoalAnalysis } from '../types';

const calculateFV = (pv: number, rate: number, years: number): number => {
  return pv * Math.pow(1 + rate / 100, years);
};

const calculatePVOfGrowingAnnuityDue = (firstWithdrawal: number, growthRate: number, inflationRate: number, years: number): number => {
    const r = growthRate / 100;
    const g = inflationRate / 100;

    if (years <= 0) return 0;

    if (r === g) {
        return firstWithdrawal * years;
    }

    const term = (1 + g) / (1 + r);
    return firstWithdrawal * (1 - Math.pow(term, years)) / (1 - term);
};

const getBlendedReturn = (params: FinancialParams) => {
    const { equityAllocation, equityReturn, debtReturn } = params;
    return (equityAllocation / 100) * equityReturn + ((100 - equityAllocation) / 100) * debtReturn;
};

// Helper to calculate total redirected loan EMI for a given age
const getRedirectedLoanSavings = (params: FinancialParams, age: number): number => {
    let totalRedirected = 0;
    params.loans.forEach(loan => {
        // If the user is older than the loan end age, we assume that EMI is now savings.
        if (age >= loan.endAge) {
            totalRedirected += loan.emi * 12;
        }
    });
    return totalRedirected;
};

export const calculateRetirementPlan = (params: FinancialParams): CalculationResult | null => {
  const {
    currentAge,
    retirementAge,
    lifeExpectancy,
    currentCorpus,
    currentMonthlySavings,
    generalInflationRate,
    expenses,
    lifeEvents
  } = params;

  if (currentAge >= retirementAge || retirementAge > lifeExpectancy) {
    return null;
  }
  const yearsToRetirement = retirementAge - currentAge;
  const corpusGrowthRate = getBlendedReturn(params);

  // --- Step 1: Calculate The Finish Line (Target Corpus) ---
  
  // 1.1 Calculate total annual expenses at retirement age (inflated)
  let annualExpensesAtRetirement = 0;
  expenses.forEach(expense => {
    const annualAmount = expense.type === 'monthly' ? expense.amount * 12 : expense.amount;
    annualExpensesAtRetirement += calculateFV(annualAmount, expense.inflation, yearsToRetirement);
  });
  
  // 1.2 Calculate capital needed for Living Expenses (PV of Annuity)
  const retirementYears = lifeExpectancy - retirementAge;
  const postRetirementLivingCorpus = calculatePVOfGrowingAnnuityDue(
    annualExpensesAtRetirement,
    corpusGrowthRate,
    generalInflationRate,
    retirementYears
  );

  // 1.3 Calculate capital needed for Post-Retirement Goals
  let postRetirementEventsCostAtRetirement = 0;
  lifeEvents.forEach(event => {
    if (event.age >= retirementAge) {
      const yearsToEvent = event.age - currentAge;
      const eventFV = calculateFV(event.amount, event.inflation, yearsToEvent);
      // Discount back to retirement day
      const yearsFromRetirementToEvent = event.age - retirementAge;
      postRetirementEventsCostAtRetirement += eventFV / Math.pow(1 + corpusGrowthRate / 100, yearsFromRetirementToEvent);
    }
  });

  const targetCorpusAtRetirement = postRetirementLivingCorpus + postRetirementEventsCostAtRetirement;

  // --- Step 2: "Bucket A" - Existing Asset Contribution ---
  // How much will the current money grow to if touched? (Passive Growth)
  // Logic: PV * (1+r)^t
  const existingAssetsContribution = calculateFV(currentCorpus, corpusGrowthRate, yearsToRetirement);


  // --- Step 3: "Bucket B" - Solve for Required Savings (Gap Analysis) ---
  
  // Simulation function that grows both Current Corpus and New Savings
  const runSimulationToRetirement = (monthlySaving: number): number => {
    let corpus = currentCorpus; // Start with Bucket A
    const g = corpusGrowthRate / 100;

    for (let age = currentAge; age < retirementAge; age++) {
      // Annual Contribution Calculation
      let annualSaving = monthlySaving * 12;
      
      // LOAN REDIRECT LOGIC (MULTI-LOAN):
      // Sum up EMIs of all loans that have ended by this age
      annualSaving += getRedirectedLoanSavings(params, age);
      
      corpus += annualSaving; // Add Bucket B Contribution for this year
      
      corpus *= (1 + g); // Apply Growth to the whole pot
      
      // Subtract Pre-Retirement Life Events (Leaks in the bucket)
      lifeEvents.forEach(event => {
        // Ensure we don't subtract events that happen ON retirement age, as they are part of the target calculation
        if (event.age === age + 1 && event.age < retirementAge) { 
          const yearsToEvent = event.age - currentAge;
          const eventCost = calculateFV(event.amount, event.inflation, yearsToEvent);
          corpus -= eventCost;
        }
      });
    }
    return corpus;
  };

  // Binary Search (Goal Seek) for Required Monthly Savings
  let lowerBound = 0;
  let upperBound = targetCorpusAtRetirement; // Max reasonable bound (saving the whole target)
  // Optimization: If Existing Assets > Target (and no massive pre-retirement expenses), savings might be 0.
  
  for (let i = 0; i < 100; i++) {
    const mid = (lowerBound + upperBound) / 2;
    if (runSimulationToRetirement(mid) < targetCorpusAtRetirement) {
      lowerBound = mid;
    } else {
      upperBound = mid;
    }
  }
  const requiredMonthlySavings = upperBound;

  // Wealth Breakdown for UI (Gap Analysis)
  const wealthBreakdown = {
      existingAssetsContribution: existingAssetsContribution,
      newSavingsContribution: Math.max(0, targetCorpusAtRetirement - existingAssetsContribution),
      totalTarget: targetCorpusAtRetirement
  };

  // --- Step 4: Longevity Analysis (Current Path) ---
  
  const goalAnalysis: GoalAnalysis[] = [];
  
  // We run a simulation specifically for Goal Analysis using CURRENT SAVINGS
  let analysisCorpus = currentCorpus;
  const g = corpusGrowthRate / 100;
  
  const sortedEvents = [...lifeEvents].sort((a, b) => a.age - b.age);

  for(let age = currentAge; age <= lifeExpectancy; age++) {
     if (age < retirementAge) {
         let annualSaving = currentMonthlySavings * 12;
         annualSaving += getRedirectedLoanSavings(params, age);
         analysisCorpus += annualSaving;
         analysisCorpus *= (1 + g);
     } else {
         analysisCorpus *= (1 + g); 
         const yearsIntoRetirement = age - retirementAge;
         const annualLivingCost = calculateFV(annualExpensesAtRetirement, generalInflationRate, yearsIntoRetirement);
         analysisCorpus -= annualLivingCost;
     }

     sortedEvents.forEach(event => {
         if (event.age === age) {
             const yearsToEvent = event.age - currentAge;
             const eventCost = calculateFV(event.amount, event.inflation, yearsToEvent);
             
             const isFunded = analysisCorpus >= eventCost;
             const shortfall = isFunded ? 0 : eventCost - analysisCorpus;
             
             goalAnalysis.push({
                 eventId: event.id,
                 name: event.name,
                 age: event.age,
                 costAtEvent: eventCost,
                 projectedCorpusAtEvent: analysisCorpus,
                 isFunded,
                 shortfall
             });
             
             analysisCorpus -= eventCost;
         }
     });
  }


  const projectedCorpusWithCurrentSavings = runSimulationToRetirement(currentMonthlySavings);
  
  // Longevity Calculation
  let corpusLongevityYears = 0;
  let remainingCorpus = projectedCorpusWithCurrentSavings;
  for (let age = retirementAge; age < lifeExpectancy; age++) {
    if (remainingCorpus <= 0) break;
    
    const yearsIntoRetirement = age - retirementAge;
    let totalWithdrawalThisYear = calculateFV(annualExpensesAtRetirement, generalInflationRate, yearsIntoRetirement);

    lifeEvents.forEach(event => {
        if(event.age === age) {
            const yearsToEvent = event.age - currentAge;
            totalWithdrawalThisYear += calculateFV(event.amount, event.inflation, yearsToEvent);
        }
    });

    remainingCorpus -= totalWithdrawalThisYear;
    if (remainingCorpus < 0) break;

    remainingCorpus *= (1 + corpusGrowthRate / 100);
    corpusLongevityYears++;
  }

  // --- Step 5: Projections for Charts ---
  
  const savingsToUseForIdeal = Math.max(currentMonthlySavings, requiredMonthlySavings);
  const savingsToUseForCurrent = currentMonthlySavings;

  const corpusGrowthProjection: { year: number; age: number; corpus: number }[] = [];
  const currentPathProjection: { year: number; age: number; corpus: number }[] = [];
  
  const depletionDetails: DepletionDetail[] = [];
  
  let simCorpusIdeal = currentCorpus;
  let simCorpusCurrent = currentCorpus;
  
  const currentYear = new Date().getFullYear();

  for (let age = currentAge; age <= lifeExpectancy; age++) {
    const year = currentYear + (age - currentAge);
    
    corpusGrowthProjection.push({ year, age: age, corpus: simCorpusIdeal > 0 ? simCorpusIdeal : 0 });
    currentPathProjection.push({ year, age: age, corpus: simCorpusCurrent });

    const startBalance = simCorpusIdeal > 0 ? simCorpusIdeal : 0;
    let contribution = 0;
    let withdrawal = 0;
    let growth = 0;
    let endBalance = 0;

    if (age < retirementAge) {
      // Accumulation
      let annualSavingIdeal = savingsToUseForIdeal * 12;
      // Add redirected loans to savings
      annualSavingIdeal += getRedirectedLoanSavings(params, age);
      contribution = annualSavingIdeal;
      
      lifeEvents.forEach(event => {
          if (event.age === age + 1 && event.age < retirementAge) {
              withdrawal += calculateFV(event.amount, event.inflation, event.age - currentAge);
          }
      });
      
      const preGrowth = simCorpusIdeal + contribution;
      const growthAmount = preGrowth * (corpusGrowthRate / 100);
      growth = growthAmount;
      
      simCorpusIdeal = preGrowth + growthAmount - withdrawal;
      endBalance = simCorpusIdeal > 0 ? simCorpusIdeal : 0;

      // Update Current Path
      let annualSavingCurrent = savingsToUseForCurrent * 12;
      annualSavingCurrent += getRedirectedLoanSavings(params, age);
      simCorpusCurrent = (simCorpusCurrent + annualSavingCurrent) * (1 + corpusGrowthRate / 100) - withdrawal;

    } else { 
      // Depletion
      const yearsIntoRetirement = age - retirementAge;
      let totalWithdrawalThisYear = calculateFV(annualExpensesAtRetirement, generalInflationRate, yearsIntoRetirement);
      lifeEvents.forEach(event => {
          if(event.age === age) totalWithdrawalThisYear += calculateFV(event.amount, event.inflation, event.age - currentAge);
      });
      withdrawal = totalWithdrawalThisYear;

      if (simCorpusIdeal > 0) {
        const postWithdrawal = simCorpusIdeal - withdrawal;
        let growthBase = postWithdrawal;
        if (growthBase < 0) growthBase = 0;
        
        growth = growthBase * (corpusGrowthRate / 100);
        simCorpusIdeal = postWithdrawal + growth;
      } else {
        simCorpusIdeal = 0;
        growth = 0;
      }
      
      endBalance = simCorpusIdeal > 0 ? simCorpusIdeal : 0;

      // Update Current Path
      simCorpusCurrent = (simCorpusCurrent - withdrawal) * (1 + corpusGrowthRate / 100);
    }
    
    depletionDetails.push({
        year,
        age,
        startingCorpus: startBalance,
        contribution,
        annualExpense: withdrawal,
        corpusGrowth: growth,
        endCorpus: endBalance
    });
  }

  return {
    targetCorpusAtRetirement,
    requiredMonthlySavings,
    corpusLongevityYears,
    corpusEndAge: retirementAge + corpusLongevityYears,
    corpusGrowthProjection,
    currentPathProjection, 
    depletionDetails,
    goalAnalysis,
    wealthBreakdown
  };
};

export const runVarianceAnalysis = (
  params: FinancialParams,
  newGrowthRate: number,
  newInflationRate: number
): number => {
  const originalBlendedReturn = getBlendedReturn(params);
  const returnDifference = newGrowthRate - originalBlendedReturn;

  const variedParams: FinancialParams = {
    ...params,
    generalInflationRate: newInflationRate,
    equityReturn: params.equityReturn + returnDifference,
    debtReturn: params.debtReturn + returnDifference,
  };

  const result = calculateRetirementPlan(variedParams);
  return result ? result.requiredMonthlySavings : 0;
};

const getNormalRandom = (mean: number, stdDev: number): number => {
    let u1 = 0, u2 = 0;
    while (u1 === 0) u1 = Math.random();
    while (u2 === 0) u2 = Math.random();
    const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    return z * stdDev + mean;
};

export const runMonteCarloSimulation = (
    params: FinancialParams,
    requiredMonthlySavings: number,
    numSimulations: number = 200
): MonteCarloResult => {
    const finalCorpusValues: number[] = [];
    let successfulRuns = 0;

    const savingsToUseForSim = Math.max(params.currentMonthlySavings, requiredMonthlySavings);


    for (let i = 0; i < numSimulations; i++) {
        let simCorpus = params.currentCorpus;
        let isDepleted = false;

        for (let age = params.currentAge; age < params.lifeExpectancy; age++) {
            if (isDepleted) continue;

            let corpusAfterActivity = simCorpus;

            if (age < params.retirementAge) {
                let annualSaving = savingsToUseForSim * 12;
                annualSaving += getRedirectedLoanSavings(params, age);
                corpusAfterActivity += annualSaving;
            }

            let annualExpense = 0;
            if (age >= params.retirementAge) {
                let annualExpensesAtRetirement = 0;
                params.expenses.forEach(expense => {
                    const annualAmount = expense.type === 'monthly' ? expense.amount * 12 : expense.amount;
                    annualExpensesAtRetirement += calculateFV(annualAmount, expense.inflation, params.retirementAge - params.currentAge);
                });
                annualExpense += calculateFV(annualExpensesAtRetirement, params.generalInflationRate, age - params.retirementAge);
            }
            params.lifeEvents.forEach(event => {
                if (event.age === age) {
                    annualExpense += calculateFV(event.amount, event.inflation, event.age - params.currentAge);
                }
            });
            corpusAfterActivity -= annualExpense;

            if (corpusAfterActivity > 0) {
                const randomEquityReturn = getNormalRandom(params.equityReturn, params.equityStdDev) / 100;
                const randomDebtReturn = getNormalRandom(params.debtReturn, params.debtStdDev) / 100;
                const blendedReturn = (params.equityAllocation / 100) * randomEquityReturn + ((100 - params.equityAllocation) / 100) * randomDebtReturn;
                simCorpus = corpusAfterActivity * (1 + blendedReturn);
            } else {
                simCorpus = 0;
                isDepleted = true;
            }
        }

        if (simCorpus > 0) {
            successfulRuns++;
        }
        finalCorpusValues.push(simCorpus);
    }

    finalCorpusValues.sort((a, b) => a - b);
    const percentiles = {
        10: finalCorpusValues[Math.floor(numSimulations * 0.1)],
        50: finalCorpusValues[Math.floor(numSimulations * 0.5)],
        90: finalCorpusValues[Math.floor(numSimulations * 0.9)],
    };

    return {
        successProbability: (successfulRuns / numSimulations) * 100,
        finalCorpusValues,
        percentiles,
    };
};

export const optimizeAssetAllocation = (
    params: FinancialParams,
    requiredMonthlySavings: number
): OptimizationResult => {
    const results: { allocation: number; probability: number }[] = [];
    let optimalAllocation = 0;
    let maxProbability = 0;

    for (let allocation = 0; allocation <= 100; allocation += 10) {
        const currentParams = { ...params, equityAllocation: allocation };
        const simResult = runMonteCarloSimulation(currentParams, requiredMonthlySavings, 100);
        results.push({ allocation, probability: simResult.successProbability });

        if (simResult.successProbability >= maxProbability) {
            maxProbability = simResult.successProbability;
            optimalAllocation = allocation;
        }
    }

    return {
        optimalAllocation,
        maxProbability,
        results
    };
};


const runEarlyRetirementStressSimulation = (params: FinancialParams) => {
    const { currentAge, retirementAge, currentCorpus, currentMonthlySavings, loans, lifeEvents, expenses, lifeExpectancy } = params;
    const blendedReturn = getBlendedReturn(params);

    // Phase 1: Accumulation
    let corpusAtRetirement = currentCorpus;
    for (let age = currentAge; age < retirementAge; age++) {
        let annualSaving = currentMonthlySavings * 12;
        annualSaving += getRedirectedLoanSavings(params, age);
        
        corpusAtRetirement += annualSaving;
        corpusAtRetirement *= (1 + blendedReturn / 100);

        lifeEvents.forEach(event => {
            if (event.age === age + 1 && event.age < retirementAge) {
                corpusAtRetirement -= calculateFV(event.amount, event.inflation, event.age - currentAge);
            }
        });
    }

    // Phase 2: Depletion with Stress
    let simCorpus = corpusAtRetirement;
    const depletionSummary: { age: number, corpus: number }[] = [{ age: retirementAge, corpus: simCorpus }];
    const marketShockYears = [retirementAge + 2, retirementAge + 10];
    const inflationShockYears = [retirementAge + 5, retirementAge + 15];
    let depletionAge = lifeExpectancy;

    for (let age = retirementAge; age < lifeExpectancy; age++) {
        if (simCorpus <= 0) {
            if (depletionAge === lifeExpectancy) depletionAge = age; // Capture the first age it runs out
            simCorpus = 0;
            if (age % 5 === 0 || age === lifeExpectancy -1) depletionSummary.push({ age, corpus: 0 });
            continue;
        }
        
        // Calculate annual expenses for this specific year based on user inputs
        let annualExpense = 0;
        expenses.forEach(expense => {
            const currentAmount = expense.type === 'monthly' ? expense.amount * 12 : expense.amount;
            annualExpense += calculateFV(currentAmount, expense.inflation, age - currentAge);
        });

        lifeEvents.forEach(event => {
            if (event.age === age) {
                annualExpense += calculateFV(event.amount, event.inflation, event.age - currentAge);
            }
        });

        if (inflationShockYears.includes(age)) annualExpense *= 1.5; // 50% inflation shock

        simCorpus -= annualExpense;

        if (simCorpus > 0) {
            let currentYearReturn = blendedReturn / 100;
            if (marketShockYears.includes(age)) currentYearReturn = -0.20; // 20% market drop
            simCorpus *= (1 + currentYearReturn);
        } else {
          simCorpus = 0;
        }

        if ((age + 1) % 5 === 0 && age + 1 < lifeExpectancy) depletionSummary.push({ age: age + 1, corpus: simCorpus });
    }
    depletionSummary.push({ age: lifeExpectancy, corpus: simCorpus });

    const isSustainable = simCorpus > 0 && simCorpus <= (corpusAtRetirement * 0.05);

    return { isSustainable, requiredCorpus: corpusAtRetirement, finalCorpus: simCorpus, depletionSummary, depletionAge };
};

export const findEarliestRetirementAge = async (params: FinancialParams): Promise<EarliestRetirementResult> => {
    let bestFailedAttempt = { retirementAge: 0, depletionAge: 0 };
    
    const stressConditions = [
        "Market Shock: Two years with -20% portfolio returns (Retirement Year +2 and +10).",
        "Inflation Shock: Two years with 50% higher expenses (Retirement Year +5 and +15).",
    ];

    for (let age = params.currentAge + 1; age < params.retirementAge; age++) {
        const result = runEarlyRetirementStressSimulation({ ...params, retirementAge: age });
        
        if (result.isSustainable) {
            return {
                isFeasible: true,
                earliestAge: age,
                requiredCorpus: result.requiredCorpus,
                finalCorpus: result.finalCorpus,
                depletionSummary: result.depletionSummary,
                adjustedExpenses: stressConditions
            };
        } else {
            if (result.depletionAge > bestFailedAttempt.depletionAge) {
                bestFailedAttempt = { retirementAge: age, depletionAge: result.depletionAge };
            }
        }
    }

    if (bestFailedAttempt.retirementAge > 0) {
        return {
            isFeasible: false,
            failureReason: `The stress test is too demanding. Even if you retire at age ${params.retirementAge - 1}, the corpus is depleted by age ${bestFailedAttempt.depletionAge} due to the simulated shocks.`,
            adjustedExpenses: stressConditions
        };
    }

    return { 
        isFeasible: false,
        failureReason: "Under the rigorous stress test conditions, early retirement is not feasible with the current plan.",
        adjustedExpenses: stressConditions
    };
};

const runSimpleRetirementSimulation = (params: FinancialParams, retirementAge: number, startingCorpus: number) => {
    const { currentAge, expenses, lifeEvents, lifeExpectancy } = params;
    const blendedReturn = getBlendedReturn(params);
    let simCorpus = startingCorpus;
    const depletionSummary = [{ age: retirementAge, corpus: simCorpus }];

    for (let age = retirementAge; age < lifeExpectancy; age++) {
        if (simCorpus <= 0) {
            simCorpus = 0;
            if ((age + 1) % 5 === 0 || age === lifeExpectancy - 1) depletionSummary.push({ age: age + 1, corpus: 0 });
            continue;
        }

        let annualExpense = 0;
        expenses.forEach(expense => {
            const currentAmount = expense.type === 'monthly' ? expense.amount * 12 : expense.amount;
            annualExpense += calculateFV(currentAmount, expense.inflation, age - currentAge);
        });

        lifeEvents.forEach(event => {
            if (event.age === age) {
                annualExpense += calculateFV(event.amount, event.inflation, event.age - currentAge);
            }
        });

        simCorpus -= annualExpense;

        if (simCorpus > 0) {
            simCorpus *= (1 + blendedReturn / 100);
        } else {
            simCorpus = 0;
        }
        
        if ((age + 1) % 5 === 0 || age === lifeExpectancy - 1) {
            depletionSummary.push({ age: age + 1, corpus: simCorpus });
        }
    }
    
    return { isSustainable: simCorpus > 0, finalCorpus: simCorpus, depletionSummary };
};


export const findSimpleEarliestRetirementAge = (params: FinancialParams): SimpleEarliestRetirementResult => {
    const { currentAge, currentCorpus, currentMonthlySavings, loans, lifeEvents } = params;
    const blendedReturn = getBlendedReturn(params);

    for (let potentialRetirementAge = currentAge + 1; potentialRetirementAge < params.retirementAge; potentialRetirementAge++) {
        // Phase 1: Accumulate
        let corpusAtRetirement = currentCorpus;
        for (let age = currentAge; age < potentialRetirementAge; age++) {
            let annualSaving = currentMonthlySavings * 12;
            annualSaving += getRedirectedLoanSavings(params, age);
            
            corpusAtRetirement += annualSaving;
            corpusAtRetirement *= (1 + blendedReturn / 100);
            lifeEvents.forEach(event => {
                if (event.age === age + 1 && event.age < potentialRetirementAge) {
                    corpusAtRetirement -= calculateFV(event.amount, event.inflation, event.age - currentAge);
                }
            });
        }

        // Phase 2: Depletion
        const result = runSimpleRetirementSimulation(params, potentialRetirementAge, corpusAtRetirement);
        
        if (result.isSustainable) {
            return {
                isFeasible: true,
                earliestAge: potentialRetirementAge,
                requiredCorpus: corpusAtRetirement,
                finalCorpus: result.finalCorpus,
                depletionSummary: result.depletionSummary,
            };
        }
    }

    return { isFeasible: false };
};
