const fs = require('fs');
fs.copyFileSync('routes/webhookRoutes.js.save', 'routes/webhookRoutes.js');
console.log('Successfully restored webhookRoutes.js from backup');
