






const path = require('path');

module.exports = {
    mode: 'production',
    entry: path.join(__dirname, 'src', 'index.ts'),
    output: {
        filename: 'index.js',
        path: path.resolve(__dirname, 'dist')
    },
    module: {
        rules: [
            {
                test: /\.ts$/,
                include: [path.resolve(__dirname, 'src')],
                exclude: [
                    path.resolve(__dirname, 'node_modules')
                ],
                use: ['babel-loader', 'ts-loader'],
            }
        ]
    },
    resolve: {
        extensions: ['.js']
    },
    devtool: 'source-map'
};