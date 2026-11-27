/**
 * @format
 */
// MUST be the first import: installs the platform CSPRNG as crypto.getRandomValues before any
// other module could install a weaker polyfill.
import 'react-native-get-random-values';
import { AppRegistry } from 'react-native';

// bootstrap MUST be imported first: it initialises crash reporting and global
// error handlers before any application module executes.
import { bootstrap } from './src/app/bootstrap';
import { name as appName } from './app.json';

bootstrap();

// Required after bootstrap so that module-evaluation errors are captured.
const { App } = require('./src/app/App');

AppRegistry.registerComponent(appName, () => App);
