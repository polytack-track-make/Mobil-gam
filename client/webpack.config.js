const path    = require('path');
const HtmlPlugin = require('html-webpack-plugin');
const { DefinePlugin } = require('webpack');

const isProd = process.env.NODE_ENV === 'production';

module.exports = {
  mode: isProd ? 'production' : 'development',

  entry: './src/main.js',

  output: {
    path:     path.resolve(__dirname, 'dist'),
    filename: 'bundle.js',
    clean:    true,
  },

  resolve: {
    extensions: ['.js'],
    alias: {
      // Let shared constants be imported without relative paths
      '@shared': path.resolve(__dirname, '../shared'),
    },
  },

  module: {
    rules: [
      {
        test: /\.js$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: [
              ['@babel/preset-env', {
                targets: { browsers: ['last 2 versions', 'iOS >= 12'] },
                modules: false,  // Keep ES modules for tree-shaking
              }],
            ],
          },
        },
      },
    ],
  },

  plugins: [
    new HtmlPlugin({
      template: './index.html',
      filename: 'index.html',
      inject:   false,   // We handle script tag manually in index.html
    }),
    new DefinePlugin({
      'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'development'),
    }),
  ],

  devServer: {
    port:   8080,
    hot:    true,
    open:   true,
    static: {
      directory: path.resolve(__dirname, 'dist'),
    },
    proxy: [
      {
        context: ['/api', '/socket.io'],
        target:  'http://localhost:3000',
        ws:      true,
      },
    ],
  },

  optimization: {
    splitChunks: isProd ? {
      chunks: 'all',
      cacheGroups: {
        phaser: {
          test:     /[\\/]node_modules[\\/]phaser[\\/]/,
          name:     'phaser',
          chunks:   'all',
          priority: 10,
        },
      },
    } : false,
    minimize: isProd,
  },

  performance: {
    // Phaser is large; increase warning threshold
    maxAssetSize:      5_000_000,
    maxEntrypointSize: 5_000_000,
    hints: isProd ? 'warning' : false,
  },

  devtool: isProd ? 'source-map' : 'eval-cheap-module-source-map',
};
