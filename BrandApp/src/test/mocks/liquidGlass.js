/**
 * Jest stand-in for @callstack/liquid-glass (a native iOS 26 view): plain Views, "not supported",
 * so tests exercise the frosted fallback that Android and older iOS versions use.
 */
const { View } = require('react-native');

module.exports = {
  LiquidGlassView: View,
  LiquidGlassContainerView: View,
  isLiquidGlassSupported: false,
};
