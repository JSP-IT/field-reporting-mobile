// Runs once in the main Jest process before the test workers start. The workers inherit this environment, so every
// test runs in the same time zone and local timestamps are predictable (+02:00 in winter, +03:00 in summer). Setting
// TZ inside a test file is not enough: the test sandbox gets its own copy of process.env.
module.exports = async () => {
  process.env.TZ = 'Europe/Helsinki';
};
