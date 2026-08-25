const INDUSTRIES = {
  "Specialty Chemicals": {
    label: "Specialty chemicals",
    revenueGrowth: 0.12,
    netMargin: 0.14,
    opMargin: 0.16,
    currentRatio: 1.55,
    de: 0.80,
    roe: 0.15,
    roa: 0.08,
    ocfMargin: 0.11
  },
  FMCG: {
    label: "FMCG",
    revenueGrowth: 0.09,
    netMargin: 0.12,
    opMargin: 0.18,
    currentRatio: 1.40,
    de: 0.35,
    roe: 0.22,
    roa: 0.12,
    ocfMargin: 0.13
  },
  General: {
    label: "Broad industrials",
    revenueGrowth: 0.10,
    netMargin: 0.10,
    opMargin: 0.13,
    currentRatio: 1.50,
    de: 0.70,
    roe: 0.14,
    roa: 0.07,
    ocfMargin: 0.10
  }
};

const DEMOS = {
  aurelia: {
    name: "Aurelia Industries Ltd",
    ticker: "AURELIA",
    industry: "Specialty Chemicals",
    currency: "INR",
    unit: "crore",
    periods: ["FY22", "FY23", "FY24", "FY25"],
    source: "Demo annual statements (consolidated)",
    income: {
      revenue: [412, 468, 531, 627],
      cogs: [268, 305, 358, 432],
      operatingProfit: [62, 68, 71, 75],
      netProfit: [41, 44, 46, 48],
      interest: [8, 11, 16, 22]
    },
    balance: {
      cash: [48, 41, 32, 24],
      receivables: [62, 78, 102, 138],
      inventory: [54, 61, 79, 112],
      currentAssets: [178, 196, 228, 292],
      totalAssets: [410, 468, 545, 642],
      currentLiabilities: [98, 118, 152, 243],
      totalDebt: [95, 128, 178, 248],
      equity: [248, 272, 296, 318]
    },
    cashflow: {
      operating: [58, 52, 41, 28],
      investing: [-32, -48, -62, -55],
      financing: [-18, 8, 22, 28],
      capex: [30, 45, 58, 52]
    }
  },
  sagar: {
    name: "Sagar Consumer Products Ltd",
    ticker: "SAGAR",
    industry: "FMCG",
    currency: "INR",
    unit: "crore",
    periods: ["FY22", "FY23", "FY24", "FY25"],
    source: "Demo annual statements (standalone)",
    income: {
      revenue: [860, 918, 996, 1084],
      cogs: [498, 528, 572, 618],
      operatingProfit: [168, 182, 196, 214],
      netProfit: [118, 128, 138, 152],
      interest: [12, 11, 10, 9]
    },
    balance: {
      cash: [92, 108, 124, 146],
      receivables: [74, 78, 84, 90],
      inventory: [110, 118, 128, 136],
      currentAssets: [312, 338, 372, 412],
      totalAssets: [720, 768, 824, 890],
      currentLiabilities: [210, 218, 228, 238],
      totalDebt: [140, 128, 118, 108],
      equity: [470, 512, 560, 614]
    },
    cashflow: {
      operating: [132, 148, 162, 178],
      investing: [-48, -52, -58, -62],
      financing: [-54, -58, -62, -66],
      capex: [44, 48, 54, 58]
    }
  }
};
