const express = require('express');
const {
  calculate70PercentRule,
  calculateROI,
  estimateLoanAmortization,
  estimateHoldingCosts,
} = require('../utils/calculator');

const router = express.Router();

// POST /calculator/70-rule
// Body: { arv, renovationCost }
router.post('/70-rule', (req, res, next) => {
  try {
    const { arv, renovationCost = 0 } = req.body;

    if (arv === undefined || arv === null) {
      return res.status(400).json({ error: 'arv (After Repair Value) is required' });
    }
    if (typeof arv !== 'number' || arv <= 0) {
      return res.status(400).json({ error: 'arv must be a positive number (in PHP)' });
    }
    if (typeof renovationCost !== 'number' || renovationCost < 0) {
      return res.status(400).json({ error: 'renovationCost must be a non-negative number (in PHP)' });
    }

    const result = calculate70PercentRule({ arv, renovationCost });

    res.json({
      data: result,
      explanation: {
        rule: 'The 70% Rule protects your profit margin and covers all costs',
        formula: 'Max Buying Price = (ARV × 0.70) - Renovation Cost',
        tip: 'If the asking price exceeds this limit, walk away or renegotiate',
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /calculator/roi
// Full deal analysis
router.post('/roi', (req, res, next) => {
  try {
    const {
      purchasePrice,
      renovationCost,
      holdingCosts = 0,
      sellingPrice,
      transferTaxRate,
      capitalGainsTaxRate,
      agentCommissionRate,
      contingencyRate,
    } = req.body;

    if (!purchasePrice || !renovationCost || !sellingPrice) {
      return res.status(400).json({
        error: 'purchasePrice, renovationCost, and sellingPrice are required',
      });
    }

    const params = {
      purchasePrice,
      renovationCost,
      holdingCosts,
      sellingPrice,
    };
    if (transferTaxRate !== undefined) params.transferTaxRate = transferTaxRate;
    if (capitalGainsTaxRate !== undefined) params.capitalGainsTaxRate = capitalGainsTaxRate;
    if (agentCommissionRate !== undefined) params.agentCommissionRate = agentCommissionRate;
    if (contingencyRate !== undefined) params.contingencyRate = contingencyRate;

    const result = calculateROI(params);

    res.json({
      data: result,
      defaults: {
        transferTaxRate: '0.5% (PH Documentary Stamp)',
        capitalGainsTaxRate: '6% (PH CGT for real property)',
        agentCommissionRate: '5% (standard PH agent commission)',
        contingencyRate: '10% of renovation cost',
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /calculator/amortization
// Buyer financing estimate (Pag-IBIG / bank loan)
router.post('/amortization', (req, res, next) => {
  try {
    const { loanAmount, annualInterestRate, termYears } = req.body;

    if (!loanAmount || !annualInterestRate || !termYears) {
      return res.status(400).json({
        error: 'loanAmount, annualInterestRate, and termYears are required',
      });
    }

    const result = estimateLoanAmortization({ loanAmount, annualInterestRate, termYears });

    res.json({
      data: result,
      note: 'Pag-IBIG typical rate: 6.5%-11.5% depending on loan term. Bank rates vary.',
    });
  } catch (err) {
    next(err);
  }
});

// POST /calculator/holding-costs
// Estimate carrying costs while property is held
router.post('/holding-costs', (req, res, next) => {
  try {
    const {
      purchasePrice,
      monthsHeld,
      monthlyRPT,
      monthlyUtilities,
      monthlyInsurance,
      monthlyLoanPayment,
    } = req.body;

    if (!purchasePrice || !monthsHeld) {
      return res.status(400).json({ error: 'purchasePrice and monthsHeld are required' });
    }

    const params = { purchasePrice, monthsHeld };
    if (monthlyRPT !== undefined) params.monthlyRPT = monthlyRPT;
    if (monthlyUtilities !== undefined) params.monthlyUtilities = monthlyUtilities;
    if (monthlyInsurance !== undefined) params.monthlyInsurance = monthlyInsurance;
    if (monthlyLoanPayment !== undefined) params.monthlyLoanPayment = monthlyLoanPayment;

    const result = estimateHoldingCosts(params);

    res.json({
      data: result,
      note: 'RPT defaults to 1% of purchase price annually. Adjust for your municipality.',
    });
  } catch (err) {
    next(err);
  }
});

// POST /calculator/full-deal
// All-in-one: 70% check + ROI + holding cost
router.post('/full-deal', (req, res, next) => {
  try {
    const {
      askingPrice,
      arv,
      renovationCost,
      monthsHeld = 6,
      monthlyLoanPayment = 0,
    } = req.body;

    if (!askingPrice || !arv || !renovationCost) {
      return res.status(400).json({
        error: 'askingPrice, arv, and renovationCost are required',
      });
    }

    const ruleCheck = calculate70PercentRule({ arv, renovationCost });
    const holdingResult = estimateHoldingCosts({
      purchasePrice: askingPrice,
      monthsHeld,
      monthlyLoanPayment,
    });
    const roiResult = calculateROI({
      purchasePrice: askingPrice,
      renovationCost,
      holdingCosts: holdingResult.totalHoldingCost,
      sellingPrice: arv * 0.95, // conservative: sell at 95% of ARV
    });

    const passesRule = askingPrice <= ruleCheck.maxBuyingPrice;

    res.json({
      data: {
        dealAnalysis: {
          askingPrice,
          maxBuyingPrice: ruleCheck.maxBuyingPrice,
          passesRule,
          verdict: passesRule
            ? 'DEAL LOOKS GOOD - Asking price is within 70% rule limit'
            : `OVERPRICED - You\'re paying ₱${(askingPrice - ruleCheck.maxBuyingPrice).toLocaleString()} too much`,
          overpaidAmount: Math.max(0, askingPrice - ruleCheck.maxBuyingPrice),
        },
        calculator70Rule: ruleCheck,
        holdingCosts: holdingResult,
        projectedROI: roiResult,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
