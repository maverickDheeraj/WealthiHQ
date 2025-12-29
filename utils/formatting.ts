
export const CURRENCIES = {
  INR: { code: 'INR', locale: 'en-IN', symbol: '₹', name: 'Indian Rupee' },
  USD: { code: 'USD', locale: 'en-US', symbol: '$', name: 'US Dollar' },
  GBP: { code: 'GBP', locale: 'en-GB', symbol: '£', name: 'British Pound' },
  EUR: { code: 'EUR', locale: 'en-IE', symbol: '€', name: 'Euro' },
  SGD: { code: 'SGD', locale: 'en-SG', symbol: 'S$', name: 'Singapore Dollar' },
  AUD: { code: 'AUD', locale: 'en-AU', symbol: 'A$', name: 'Australian Dollar' },
  CAD: { code: 'CAD', locale: 'en-CA', symbol: 'C$', name: 'Canadian Dollar' },
  JPY: { code: 'JPY', locale: 'ja-JP', symbol: '¥', name: 'Japanese Yen' },
  AED: { code: 'AED', locale: 'en-AE', symbol: 'dh', name: 'UAE Dirham' },
};

export type CurrencyCode = keyof typeof CURRENCIES;

// Fallback Rates (Hardcoded)
let CURRENT_RATES: Record<string, number> = {
    USD: 1,
    INR: 84.5,
    GBP: 0.79,
    EUR: 0.92,
    SGD: 1.34,
    AUD: 1.53,
    CAD: 1.36,
    JPY: 151.5,
    AED: 3.67,
};

// Function to fetch live rates (updates the local cache)
export const fetchExchangeRates = async () => {
    try {
        const response = await fetch('https://open.er-api.com/v6/latest/USD');
        if (!response.ok) throw new Error('Failed to fetch rates');
        const data = await response.json();
        
        if (data && data.rates) {
            // Update our local cache with live rates
            // We only map the ones we support to keep it clean
            Object.keys(CURRENCIES).forEach(code => {
                if (data.rates[code]) {
                    CURRENT_RATES[code] = data.rates[code];
                }
            });
            return true;
        }
    } catch (error) {
        console.warn("Using offline fallback rates:", error);
    }
    return false;
};

export const getExchangeRate = (currency: string) => {
    return CURRENT_RATES[currency] || 1;
};

export const formatCurrency = (value: number, currency: string = 'INR') => {
  const config = CURRENCIES[currency as CurrencyCode] || CURRENCIES.INR;
  return new Intl.NumberFormat(config.locale, {
    style: 'currency',
    currency: config.code,
    maximumFractionDigits: 0,
  }).format(value);
};

export const getCurrencySymbol = (currency: string) => {
    return CURRENCIES[currency as CurrencyCode]?.symbol || '₹';
}

export const convertMonetaryValue = (amount: number, fromCurrency: string, toCurrency: string): number => {
    if (fromCurrency === toCurrency) return amount;
    
    const fromRate = getExchangeRate(fromCurrency);
    const toRate = getExchangeRate(toCurrency);
    
    // Calculate raw conversion: (Amount / FromRate) * ToRate
    const converted = (amount / fromRate) * toRate;

    // Smart Rounding for cleanliness
    if (converted === 0) return 0;
    
    // For very small numbers, keep precision
    if (converted < 100) return Math.round(converted);

    // For larger numbers, round to nearest nice number
    const magnitude = Math.pow(10, Math.floor(Math.log10(converted)));
    
    if (magnitude >= 100000) { // e.g. > 100k -> Round to nearest 1000
        return Math.round(converted / 1000) * 1000;
    }
    if (magnitude >= 1000) { // e.g. > 1000 -> Round to nearest 100
        return Math.round(converted / 100) * 100;
    }
    
    return Math.round(converted / 10) * 10;
};
