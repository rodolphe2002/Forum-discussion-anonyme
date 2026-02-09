'use strict';
const path = require('path');
const fs = require('fs');
const envPath = path.resolve(__dirname, '.env');
console.log('[DEBUG] Looking for .env at:', envPath);
console.log('[DEBUG] .env exists?', fs.existsSync(envPath));
require('dotenv').config({ path: envPath });
console.log('[DEBUG] dotenv loaded from', envPath);
const express     = require('express');
const bodyParser  = require('body-parser');
const cors        = require('cors');
const helmet      = require('helmet');

const apiRoutes         = require('./routes/api.js');
const fccTestingRoutes  = require('./routes/fcctesting.js');
const runner            = require('./test-runner');

const app = express();

app.use(helmet());
app.use(helmet.noSniff());
app.use(helmet.xssFilter());
app.use(helmet.referrerPolicy({ policy: 'same-origin' }));
app.disable('x-powered-by');

app.use('/public', express.static(process.cwd() + '/public'));

app.use(cors({origin: '*'})); //For FCC testing purposes only

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

//Sample front-end
app.route('/b/:board/')
  .get(function (req, res) {
    res.sendFile(process.cwd() + '/views/board.html');
  });
app.route('/b/:board/:threadid')
  .get(function (req, res) {
    res.sendFile(process.cwd() + '/views/thread.html');
  });

//Index page (static HTML)
app.route('/')
  .get(function (req, res) {
    res.sendFile(process.cwd() + '/views/index.html');
  });

//For FCC testing purposes
fccTestingRoutes(app);

//Routing for API 
apiRoutes(app);

// MongoDB connection status helper (optional, for debugging)
console.log('[DEBUG] process.env keys:', Object.keys(process.env));
console.log('[DEBUG] DB value:', process.env.DB);
if (process.env.DB) {
  console.log('[MongoDB] DB env variable found:', process.env.DB);
} else {
  console.warn('[MongoDB] process.env.DB missing! API will return 500.');
}

//404 Not Found Middleware
app.use(function(req, res, next) {
  res.status(404)
    .type('text')
    .send('Not Found');
});

//Start our server and tests!
if (require.main === module) {
  const listener = app.listen(process.env.PORT || 3000, function () {
    console.log('Your app is listening on port ' + listener.address().port);
    if(process.env.NODE_ENV==='test') {
      console.log('Running Tests...');
      setTimeout(function () {
        try {
          runner.run();
        } catch(e) {
          console.log('Tests are not valid:');
          console.error(e);
        }
      }, 1500);
    }
  });
}

module.exports = app; //for testing
