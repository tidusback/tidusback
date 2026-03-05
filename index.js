const app = require('./src/app');

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`\n🏡 PH House Flipping API running on port ${PORT}`);
  console.log(`   Local: http://localhost:${PORT}`);
  console.log(`   API Docs: http://localhost:${PORT}/\n`);
});
