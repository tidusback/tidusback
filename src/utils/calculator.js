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
 * Full ROI Calculation for a completed or projected flip (PH-corrected rates)
 * - CGT 6% on SELLER side
 * - DST 1.5% on BUYER side (not deducted from seller net)
 * - Local Transfer Tax 0.75% on BUYER side
 * - Agent commission 5% on SELLER side
 */
function calculateROI({
  purchasePrice,
  renovationCost,
  holdingCosts = 0,
  sellingPrice,
  capitalGainsTaxRate = 0.06,   // 6% CGT (PH) — paid by seller
  agentCommissionRate = 0.05,   // 5% broker commission — paid by seller
  contingencyRate = 0.10,       // 10% contingency on reno
  // Legacy param kept for backward compat (was incorrectly 0.5% before)
  transferTaxRate,
  dstRate = 0.015,              // 1.5% DST (PH) — paid by buyer
  localTransferTaxRate = 0.0075, // 0.75% LTT — paid by buyer
}) {
  // Allow legacy callers to override dstRate via old param name
  if (transferTaxRate !== undefined) dstRate = transferTaxRate;

  const contingency = renovationCost * contingencyRate;
  const totalRenovation = renovationCost + contingency;
  const totalInvestment = purchasePrice + totalRenovation + holdingCosts;

  // Seller costs (reduce net proceeds for the flipper/seller)
  const capitalGainsTax = sellingPrice * capitalGainsTaxRate;
  const agentCommission = sellingPrice * agentCommissionRate;
  const totalSellerCosts = capitalGainsTax + agentCommission;

  // Buyer costs (shown for transparency; buyer pays these separately)
  const dst = sellingPrice * dstRate;
  const localTransferTax = sellingPrice * localTransferTaxRate;
  const totalBuyerCosts = dst + localTransferTax;

  const netProceeds = sellingPrice - totalSellerCosts;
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
    sellerCosts: {
      capitalGainsTax: parseFloat(capitalGainsTax.toFixed(2)),
      agentCommission: parseFloat(agentCommission.toFixed(2)),
      total: parseFloat(totalSellerCosts.toFixed(2)),
    },
    buyerCosts: {
      documentaryStampTax: parseFloat(dst.toFixed(2)),
      localTransferTax: parseFloat(localTransferTax.toFixed(2)),
      total: parseFloat(totalBuyerCosts.toFixed(2)),
    },
    // Legacy sellingCosts field kept for backward compat
    sellingCosts: {
      transferTax: parseFloat(dst.toFixed(2)),
      capitalGainsTax: parseFloat(capitalGainsTax.toFixed(2)),
      agentCommission: parseFloat(agentCommission.toFixed(2)),
      total: parseFloat(totalSellerCosts.toFixed(2)),
    },
    netProceeds: parseFloat(netProceeds.toFixed(2)),
    grossProfit: parseFloat(grossProfit.toFixed(2)),
    netProfit: parseFloat(netProfit.toFixed(2)),
    roiPercent: parseFloat(roiPercent.toFixed(2)),
    isProfitable: netProfit > 0,
  };
}

/**
 * PH Closing Costs Breakdown
 * BIR uses the HIGHER of selling price or BIR zonal value for tax base.
 */
function computeClosingCosts({
  sellingPrice,
  zonalValue = null,
  agentCommissionRate = 0.05,
}) {
  const taxBase = Math.max(sellingPrice, zonalValue || 0);
  const zonalHigher = zonalValue && zonalValue > sellingPrice;

  // Seller pays
  const cgt = taxBase * 0.06;
  const agentCommission = sellingPrice * agentCommissionRate;
  const totalSellerCosts = cgt + agentCommission;

  // Buyer pays
  const dst = taxBase * 0.015;
  const localTransferTax = taxBase * 0.0075;

  // Registration fee — simplified LRA schedule (rough estimate)
  let registrationFee = 0;
  if (taxBase <= 20000) registrationFee = 8;
  else if (taxBase <= 100000) registrationFee = 8 + Math.ceil((taxBase - 20000) / 10000) * 10;
  else if (taxBase <= 1000000) registrationFee = 88 + Math.ceil((taxBase - 100000) / 10000) * 15;
  else if (taxBase <= 10000000) registrationFee = 1438 + Math.ceil((taxBase - 1000000) / 10000) * 20;
  else registrationFee = 19438 + Math.ceil((taxBase - 10000000) / 10000) * 25;

  const notarialFee = Math.max(1000, sellingPrice * 0.001);
  const totalBuyerCosts = dst + localTransferTax + registrationFee + notarialFee;

  return {
    taxBase,
    sellingPrice,
    zonalValue: zonalValue || null,
    taxBaseNote: zonalHigher
      ? `BIR zonal value (${zonalValue.toLocaleString()}) is higher — taxes computed on zonal value`
      : 'Taxes computed on selling price',
    sellerPays: {
      capitalGainsTax: parseFloat(cgt.toFixed(2)),
      agentCommission: parseFloat(agentCommission.toFixed(2)),
      total: parseFloat(totalSellerCosts.toFixed(2)),
    },
    buyerPays: {
      documentaryStampTax: parseFloat(dst.toFixed(2)),
      localTransferTax: parseFloat(localTransferTax.toFixed(2)),
      registrationFee: parseFloat(registrationFee.toFixed(2)),
      notarialFee: parseFloat(notarialFee.toFixed(2)),
      total: parseFloat(totalBuyerCosts.toFixed(2)),
    },
    grandTotal: parseFloat((totalSellerCosts + totalBuyerCosts).toFixed(2)),
    netProceedsForSeller: parseFloat((sellingPrice - totalSellerCosts).toFixed(2)),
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
  computeClosingCosts,
  estimateLoanAmortization,
  estimateHoldingCosts,
};
