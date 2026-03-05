/**
 * Philippines House Flipping Calculator Utilities
 */

/**
 * 70% Rule: Maximum buying price = 70% of ARV - Renovation Cost
 * This protects the flipper's profit margin and covers holding/closing costs
 */
function calculate70PercentRule({ arv, renovationCost }) {
  if (!arv || arv <= 0) throw new Error('ARV must be a positive number');
  if (renovationCost < 0) throw new Error('Renovation cost cannot be negative');

  const maxBuyingPrice = arv * 0.7 - renovationCost;
  const potentialProfit = arv - maxBuyingPrice - renovationCost;
  const roiPercent = (potentialProfit / (maxBuyingPrice + renovationCost)) * 100;

  return {
    arv,
    renovationCost,
    maxBuyingPrice: Math.max(0, maxBuyingPrice),
    potentialProfit: Math.max(0, potentialProfit),
    roiPercent: parseFloat(roiPercent.toFixed(2)),
    rule: '70% Rule: Max Buy Price = (ARV × 0.70) - Renovation Cost',
  };
}

/**
 * Full ROI Calculation for a completed or projected flip
 */
function calculateROI({
  purchasePrice,
  renovationCost,
  holdingCosts = 0,
  sellingPrice,
  transferTaxRate = 0.005,  // 0.5% documentary stamp
  capitalGainsTaxRate = 0.06, // 6% CGT in PH
  agentCommissionRate = 0.05, // typical 5% agent fee
  contingencyRate = 0.10,    // 10% contingency on reno
}) {
  const contingency = renovationCost * contingencyRate;
  const totalRenovation = renovationCost + contingency;
  const totalInvestment = purchasePrice + totalRenovation + holdingCosts;

  const transferTax = sellingPrice * transferTaxRate;
  const capitalGainsTax = sellingPrice * capitalGainsTaxRate;
  const agentCommission = sellingPrice * agentCommissionRate;
  const totalSellingCosts = transferTax + capitalGainsTax + agentCommission;

  const netProceeds = sellingPrice - totalSellingCosts;
  const grossProfit = sellingPrice - totalInvestment;
  const netProfit = netProceeds - totalInvestment;
  const roiPercent = (netProfit / totalInvestment) * 100;

  return {
    purchasePrice,
    renovationCost,
    contingency,
    totalRenovation,
    holdingCosts,
    totalInvestment,
    sellingPrice,
    sellingCosts: {
      transferTax: parseFloat(transferTax.toFixed(2)),
      capitalGainsTax: parseFloat(capitalGainsTax.toFixed(2)),
      agentCommission: parseFloat(agentCommission.toFixed(2)),
      total: parseFloat(totalSellingCosts.toFixed(2)),
    },
    netProceeds: parseFloat(netProceeds.toFixed(2)),
    grossProfit: parseFloat(grossProfit.toFixed(2)),
    netProfit: parseFloat(netProfit.toFixed(2)),
    roiPercent: parseFloat(roiPercent.toFixed(2)),
    isProfitable: netProfit > 0,
  };
}

/**
 * Pag-IBIG / Bank Loan Amortization Estimator for buyer financing
 */
function estimateLoanAmortization({
  loanAmount,
  annualInterestRate,
  termYears,
}) {
  const monthlyRate = annualInterestRate / 100 / 12;
  const numPayments = termYears * 12;

  if (monthlyRate === 0) {
    const monthly = loanAmount / numPayments;
    return {
      loanAmount,
      annualInterestRate,
      termYears,
      monthlyAmortization: parseFloat(monthly.toFixed(2)),
      totalPayment: parseFloat((monthly * numPayments).toFixed(2)),
      totalInterest: 0,
    };
  }

  const monthly =
    (loanAmount * (monthlyRate * Math.pow(1 + monthlyRate, numPayments))) /
    (Math.pow(1 + monthlyRate, numPayments) - 1);

  const totalPayment = monthly * numPayments;
  const totalInterest = totalPayment - loanAmount;

  return {
    loanAmount,
    annualInterestRate,
    termYears,
    monthlyAmortization: parseFloat(monthly.toFixed(2)),
    totalPayment: parseFloat(totalPayment.toFixed(2)),
    totalInterest: parseFloat(totalInterest.toFixed(2)),
  };
}

/**
 * Holding cost estimator (per month × months held)
 */
function estimateHoldingCosts({
  purchasePrice,
  monthsHeld,
  monthlyRPT = null,        // Real Property Tax (monthly)
  monthlyUtilities = 3000,  // estimated PHP
  monthlyInsurance = null,  // optional
  monthlyLoanPayment = 0,   // if financed
}) {
  // Real Property Tax: typically 1-2% of assessed value per year
  const estimatedMonthlyRPT = monthlyRPT ?? (purchasePrice * 0.01) / 12;
  const estimatedMonthlyInsurance = monthlyInsurance ?? (purchasePrice * 0.005) / 12;

  const monthlyCost =
    estimatedMonthlyRPT +
    monthlyUtilities +
    estimatedMonthlyInsurance +
    monthlyLoanPayment;

  return {
    monthsHeld,
    monthlyBreakdown: {
      realPropertyTax: parseFloat(estimatedMonthlyRPT.toFixed(2)),
      utilities: monthlyUtilities,
      insurance: parseFloat(estimatedMonthlyInsurance.toFixed(2)),
      loanPayment: monthlyLoanPayment,
      total: parseFloat(monthlyCost.toFixed(2)),
    },
    totalHoldingCost: parseFloat((monthlyCost * monthsHeld).toFixed(2)),
  };
}

module.exports = {
  calculate70PercentRule,
  calculateROI,
  estimateLoanAmortization,
  estimateHoldingCosts,
};
