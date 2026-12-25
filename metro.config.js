const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config')

/**
 * Metro configuration
 * https://facebook.github.io/metro/docs/configuration
 *
 * @type {import('metro-config').MetroConfig}
 */
const config = {
  resolver: {
    extraNodeModules: {
      // crypto: require.resolve('react-native-quick-crypto'),
      // stream: require.resolve('stream-browserify'),
      buffer: require.resolve('@craftzdog/react-native-buffer'),
    },
    // 忽略 android/gradle 构建产物，避免耗尽 inotify watcher
    blockList: [
      /[\\/]android[\\/]build[\\/]/,
      /[\\/]build[\\/]intermediates[\\/]/,
      /[\\/]node_modules[\\/].*[\\/]build[\\/]/,
    ],
  },
}

module.exports = mergeConfig(getDefaultConfig(__dirname), config)
