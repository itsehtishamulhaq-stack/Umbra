module.exports = {
  use: {
    launchOptions: process.env.UMBRA_CHROMIUM
      ? { executablePath: process.env.UMBRA_CHROMIUM }
      : {},
  },
  outputDir: "test-results",
};
