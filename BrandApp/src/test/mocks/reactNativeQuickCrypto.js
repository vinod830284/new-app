/**
 * Jest stand-in for react-native-quick-crypto: Node's own native crypto (also OpenSSL), so tests
 * exercise a real native scrypt rather than a fake. Plain JS: app TypeScript has no Node types.
 */
const nodeCrypto = require('crypto');

module.exports = {
  scrypt(password, salt, keylen, options, callback) {
    nodeCrypto.scrypt(password, salt, keylen, options, (error, key) => callback(error, key));
  },
};
