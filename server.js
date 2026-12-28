const express = require('express');
const compression = require('compression');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const pub = (...p) => path.join(__dirname, 'public', ...p);
const three = path.join(__dirname, 'node_modules', 'three');

app.disable('x-powered-by');
app.use(compression());
app.use('/fonts', express.static(pub('fonts'), { maxAge: '30d' }));
app.use('/vendor/three', express.static(path.join(three, 'build'), { maxAge: '1d' }));
app.use('/vendor/three-addons', express.static(path.join(three, 'examples/jsm'), { maxAge: '1d' }));
// Groundswell, the surfing game at /surf/, loads three from its own folder so it can also be hosted alone
app.use('/surf/vendor/three', express.static(path.join(three, 'build'), { maxAge: '1d' }));
app.use('/surf/vendor/addons', express.static(path.join(three, 'examples/jsm'), { maxAge: '1d' }));
app.use(express.static(pub()));

app.listen(PORT, () => {
  console.log(`Street Empire running on port ${PORT}`);
});
